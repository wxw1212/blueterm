use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::sync::{oneshot, RwLock};

use crate::models::{HostConfig, SshKeyEntry, TunnelConfig, TunnelStatus};
use crate::ssh::establish_ssh_handle;

struct TunnelRuntime {
    cancel_tx: oneshot::Sender<()>,
    active_connections: Arc<AtomicUsize>,
    error: Arc<RwLock<Option<String>>>,
}

pub struct TunnelManager {
    running: Arc<RwLock<HashMap<String, TunnelRuntime>>>,
}

impl TunnelManager {
    pub fn new() -> Self {
        Self {
            running: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn start_tunnel(
        &self,
        tunnel: TunnelConfig,
        host: HostConfig,
        key_entry: Option<SshKeyEntry>,
        keepalive_secs: u64,
    ) -> Result<TunnelStatus, String> {
        if self.running.read().await.contains_key(&tunnel.id) {
            return Ok(self.status_of(&tunnel.id).await);
        }

        let handle = Arc::new(
            establish_ssh_handle(&host, key_entry.as_ref(), keepalive_secs).await?,
        );

        let bind_addr = format!("{}:{}", tunnel.local_host, tunnel.local_port);
        let listener = TcpListener::bind(&bind_addr)
            .await
            .map_err(|e| format!("绑定本地端口 {bind_addr} 失败: {e}"))?;

        let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();
        let active_connections = Arc::new(AtomicUsize::new(0));
        let error = Arc::new(RwLock::new(None));

        let active_clone = active_connections.clone();
        let error_clone = error.clone();
        let remote_host = tunnel.remote_host.clone();
        let remote_port = tunnel.remote_port as u32;
        let tid = tunnel.id.clone();
        let running_map = self.running.clone();

        tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = &mut cancel_rx => {
                        break;
                    }
                    accepted = listener.accept() => {
                        match accepted {
                            Ok((mut tcp, peer)) => {
                                let h = handle.clone();
                                let rh = remote_host.clone();
                                let ac = active_clone.clone();
                                let err_ref = error_clone.clone();
                                tokio::spawn(async move {
                                    ac.fetch_add(1, Ordering::Relaxed);
                                    match h.channel_open_direct_tcpip(&rh, remote_port, peer.ip().to_string(), peer.port() as u32).await {
                                        Ok(channel) => {
                                            let mut stream = channel.into_stream();
                                            let _ = tokio::io::copy_bidirectional(&mut tcp, &mut stream).await;
                                        }
                                        Err(e) => {
                                            *err_ref.write().await = Some(format!("转发连接失败: {e}"));
                                        }
                                    }
                                    ac.fetch_sub(1, Ordering::Relaxed);
                                });
                            }
                            Err(e) => {
                                *error_clone.write().await = Some(format!("监听异常: {e}"));
                                break;
                            }
                        }
                    }
                }
            }
            let _ = handle
                .disconnect(russh::Disconnect::ByApplication, "", "en")
                .await;
            running_map.write().await.remove(&tid);
        });

        self.running.write().await.insert(
            tunnel.id.clone(),
            TunnelRuntime {
                cancel_tx,
                active_connections: active_connections.clone(),
                error: error.clone(),
            },
        );

        Ok(TunnelStatus {
            tunnel_id: tunnel.id,
            running: true,
            active_connections: 0,
            error: None,
        })
    }

    pub async fn stop_tunnel(&self, tunnel_id: &str) -> Result<(), String> {
        if let Some(rt) = self.running.write().await.remove(tunnel_id) {
            let _ = rt.cancel_tx.send(());
        }
        Ok(())
    }

    pub async fn status_of(&self, tunnel_id: &str) -> TunnelStatus {
        if let Some(rt) = self.running.read().await.get(tunnel_id) {
            TunnelStatus {
                tunnel_id: tunnel_id.to_string(),
                running: true,
                active_connections: rt.active_connections.load(Ordering::Relaxed),
                error: rt.error.read().await.clone(),
            }
        } else {
            TunnelStatus {
                tunnel_id: tunnel_id.to_string(),
                running: false,
                active_connections: 0,
                error: None,
            }
        }
    }

    pub async fn list_statuses(&self, ids: &[String]) -> Vec<TunnelStatus> {
        let mut out = Vec::with_capacity(ids.len());
        for id in ids {
            out.push(self.status_of(id).await);
        }
        out
    }
}

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use russh::client::{self, AuthResult, KeyboardInteractiveAuthResponse};
use russh::keys::{decode_secret_key, load_secret_key, PrivateKeyWithHashAlg, PublicKeyOrCertificate};
use russh::ChannelMsg;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::net::TcpStream;
use tokio::sync::{mpsc, RwLock};
use uuid::Uuid;

use crate::models::{
    AuthType, HostConfig, ServerMetrics, SshKeyEntry, TerminalClosedEvent, TerminalDataEvent,
};

pub struct SshClientHandler;

impl client::Handler for SshClientHandler {
    type Error = russh::Error;

    async fn check_server_key(
        &mut self,
        _server_public_key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        Ok(true)
    }
}

pub enum TerminalCmd {
    Write(Vec<u8>),
    Resize { cols: u32, rows: u32 },
    Close,
}

pub struct SshSessionEntry {
    pub handle: Arc<client::Handle<SshClientHandler>>,
    pub startup_command: Option<String>,
    pub startup_sent: std::sync::atomic::AtomicBool,
}

pub struct SshManager {
    sessions: Arc<RwLock<HashMap<String, Arc<SshSessionEntry>>>>,
    terminals: Arc<RwLock<HashMap<String, mpsc::Sender<TerminalCmd>>>>,
}

impl SshManager {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(RwLock::new(HashMap::new())),
            terminals: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn connect_host(
        &self,
        host: &HostConfig,
        key_entry: Option<&SshKeyEntry>,
        keepalive_secs: u64,
    ) -> Result<String, String> {
        let handle = establish_ssh_handle(host, key_entry, keepalive_secs).await?;
        let session_id = Uuid::new_v4().to_string();
        let entry = Arc::new(SshSessionEntry {
            handle: Arc::new(handle),
            startup_command: host.startup_command.clone(),
            startup_sent: std::sync::atomic::AtomicBool::new(false),
        });
        self.sessions
            .write()
            .await
            .insert(session_id.clone(), entry);
        Ok(session_id)
    }

    pub async fn get_handle(
        &self,
        session_id: &str,
    ) -> Result<Arc<client::Handle<SshClientHandler>>, String> {
        self.sessions
            .read()
            .await
            .get(session_id)
            .map(|e| e.handle.clone())
            .ok_or_else(|| "SSH 会话不存在或已断开".to_string())
    }

    pub async fn open_shell(
        &self,
        app: AppHandle,
        session_id: &str,
        cols: u32,
        rows: u32,
    ) -> Result<String, String> {
        let entry = self
            .sessions
            .read()
            .await
            .get(session_id)
            .cloned()
            .ok_or_else(|| "SSH 会话不存在或已断开".to_string())?;

        let mut channel = entry
            .handle
            .channel_open_session()
            .await
            .map_err(|e| format!("打开 SSH 通道失败: {e}"))?;

        channel
            .request_pty(true, "xterm-256color", cols.max(20), rows.max(5), 0, 0, &[])
            .await
            .map_err(|e| format!("请求 PTY 失败: {e}"))?;

        channel
            .request_shell(true)
            .await
            .map_err(|e| format!("启动远程 Shell 失败: {e}"))?;

        // Send startup command once on the first opened shell
        if let Some(cmd) = &entry.startup_command {
            let trimmed = cmd.trim();
            if !trimmed.is_empty()
                && !entry
                    .startup_sent
                    .swap(true, std::sync::atomic::Ordering::SeqCst)
            {
                let mut payload = trimmed.as_bytes().to_vec();
                payload.push(b'\n');
                let _ = channel.data(&payload[..]).await;
            }
        }

        let terminal_id = Uuid::new_v4().to_string();
        let (tx, mut rx) = mpsc::channel::<TerminalCmd>(256);
        self.terminals
            .write()
            .await
            .insert(terminal_id.clone(), tx);

        let tid_clone = terminal_id.clone();
        let terminals_map = self.terminals.clone();

        tokio::spawn(async move {
            let mut close_reason = "连接已关闭".to_string();
            loop {
                tokio::select! {
                    msg = channel.wait() => {
                        match msg {
                            Some(ChannelMsg::Data { data }) => {
                                let _ = app.emit("terminal-data", TerminalDataEvent {
                                    terminal_id: tid_clone.clone(),
                                    data_b64: B64.encode(&data),
                                });
                            }
                            Some(ChannelMsg::ExtendedData { data, .. }) => {
                                let _ = app.emit("terminal-data", TerminalDataEvent {
                                    terminal_id: tid_clone.clone(),
                                    data_b64: B64.encode(&data),
                                });
                            }
                            Some(ChannelMsg::ExitStatus { exit_status }) => {
                                close_reason = format!("进程退出 (状态码: {exit_status})");
                            }
                            Some(ChannelMsg::Eof) | Some(ChannelMsg::Close) | None => {
                                break;
                            }
                            _ => {}
                        }
                    }
                    cmd = rx.recv() => {
                        match cmd {
                            Some(TerminalCmd::Write(bytes)) => {
                                if channel.data(&bytes[..]).await.is_err() {
                                    close_reason = "写入终端失败".to_string();
                                    break;
                                }
                            }
                            Some(TerminalCmd::Resize { cols, rows }) => {
                                let _ = channel.window_change(cols.max(10), rows.max(4), 0, 0).await;
                            }
                            Some(TerminalCmd::Close) | None => {
                                let _ = channel.close().await;
                                close_reason = "已手动关闭".to_string();
                                break;
                            }
                        }
                    }
                }
            }
            terminals_map.write().await.remove(&tid_clone);
            let _ = app.emit(
                "terminal-closed",
                TerminalClosedEvent {
                    terminal_id: tid_clone,
                    reason: close_reason,
                },
            );
        });

        Ok(terminal_id)
    }

    pub async fn write_terminal(&self, terminal_id: &str, data: Vec<u8>) -> Result<(), String> {
        let tx = self.terminals.read().await.get(terminal_id).cloned();
        if let Some(tx) = tx {
            tx.send(TerminalCmd::Write(data))
                .await
                .map_err(|_| "终端通道已关闭".to_string())
        } else {
            Err("NOT_FOUND".to_string())
        }
    }

    pub async fn resize_terminal(
        &self,
        terminal_id: &str,
        cols: u32,
        rows: u32,
    ) -> Result<(), String> {
        let tx = self.terminals.read().await.get(terminal_id).cloned();
        if let Some(tx) = tx {
            let _ = tx.send(TerminalCmd::Resize { cols, rows }).await;
            Ok(())
        } else {
            Err("NOT_FOUND".to_string())
        }
    }

    pub async fn close_terminal(&self, terminal_id: &str) -> Result<(), String> {
        let tx = self.terminals.write().await.remove(terminal_id);
        if let Some(tx) = tx {
            let _ = tx.send(TerminalCmd::Close).await;
            Ok(())
        } else {
            Err("NOT_FOUND".to_string())
        }
    }

    pub async fn disconnect_session(&self, session_id: &str) {
        if let Some(entry) = self.sessions.write().await.remove(session_id) {
            let _ = entry
                .handle
                .disconnect(russh::Disconnect::ByApplication, "", "en")
                .await;
        }
    }

    pub async fn fetch_metrics(&self, session_id: &str) -> Result<ServerMetrics, String> {
        let handle = self.get_handle(session_id).await?;
        let mut channel = handle
            .channel_open_session()
            .await
            .map_err(|e| format!("打开监控通道失败: {e}"))?;

        let script = r#"
echo "HOST:$(hostname 2>/dev/null || echo unknown)"
echo "OS:$(grep -m1 '^PRETTY_NAME=' /etc/os-release 2>/dev/null | cut -d= -f2- | tr -d '"' || uname -s)"
echo "KERN:$(uname -r 2>/dev/null)"
echo "UP:$(uptime -p 2>/dev/null || uptime 2>/dev/null)"
echo "LOAD:$(cut -d' ' -f1-3 /proc/loadavg 2>/dev/null)"
echo "MEM:$(free -m 2>/dev/null | awk '/^Mem:/{print $3, $2}')"
echo "DISK:$(df -BG / 2>/dev/null | awk 'NR==2{gsub("G","",$3); gsub("G","",$2); print $3, $2}')"
read cpu a b c idle rest < /proc/stat 2>/dev/null
t1=$((a+b+c+idle))
i1=$idle
sleep 0.2
read cpu a2 b2 c2 idle2 rest2 < /proc/stat 2>/dev/null
t2=$((a2+b2+c2+idle2))
i2=$idle2
dt=$((t2-t1))
di=$((i2-i1))
if [ "$dt" -gt 0 ]; then
  awk -v dt="$dt" -v di="$di" 'BEGIN{printf "CPU:%.1f\n", (dt-di)*100/dt}'
else
  echo "CPU:0.0"
fi
echo "NET:$(awk 'NR>2 && $1 !~ /^lo:/{rx+=$2; tx+=$10} END{printf "%.1f %.1f\n", rx/1024, tx/1024}' /proc/net/dev 2>/dev/null)"
"#;

        channel
            .exec(true, script)
            .await
            .map_err(|e| format!("执行监控命令失败: {e}"))?;

        let mut output = Vec::new();
        while let Some(msg) = channel.wait().await {
            match msg {
                ChannelMsg::Data { data } => output.extend_from_slice(&data),
                ChannelMsg::Eof | ChannelMsg::Close => break,
                _ => {}
            }
        }

        let text = String::from_utf8_lossy(&output);
        let mut metrics = ServerMetrics {
            hostname: "unknown".into(),
            os_name: "Linux".into(),
            kernel: "-".into(),
            uptime: "-".into(),
            cpu_percent: 0.0,
            mem_used_mb: 0,
            mem_total_mb: 0,
            disk_used_gb: 0.0,
            disk_total_gb: 0.0,
            load_avg: "-".into(),
            net_rx_kb: 0.0,
            net_tx_kb: 0.0,
        };

        for line in text.lines() {
            if let Some(v) = line.strip_prefix("HOST:") {
                metrics.hostname = v.trim().to_string();
            } else if let Some(v) = line.strip_prefix("OS:") {
                if !v.trim().is_empty() {
                    metrics.os_name = v.trim().to_string();
                }
            } else if let Some(v) = line.strip_prefix("KERN:") {
                metrics.kernel = v.trim().to_string();
            } else if let Some(v) = line.strip_prefix("UP:") {
                metrics.uptime = v.trim().to_string();
            } else if let Some(v) = line.strip_prefix("LOAD:") {
                metrics.load_avg = v.trim().to_string();
            } else if let Some(v) = line.strip_prefix("CPU:") {
                metrics.cpu_percent = v.trim().parse::<f64>().unwrap_or(0.0).clamp(0.0, 100.0);
            } else if let Some(v) = line.strip_prefix("MEM:") {
                let mut parts = v.split_whitespace();
                metrics.mem_used_mb = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
                metrics.mem_total_mb = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
            } else if let Some(v) = line.strip_prefix("DISK:") {
                let mut parts = v.split_whitespace();
                metrics.disk_used_gb = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                metrics.disk_total_gb = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0.0);
            } else if let Some(v) = line.strip_prefix("NET:") {
                let mut parts = v.split_whitespace();
                metrics.net_rx_kb = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0.0);
                metrics.net_tx_kb = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0.0);
            }
        }

        Ok(metrics)
    }
}

pub async fn establish_ssh_handle(
    host: &HostConfig,
    key_entry: Option<&SshKeyEntry>,
    keepalive_secs: u64,
) -> Result<client::Handle<SshClientHandler>, String> {
    let config = Arc::new(client::Config {
        keepalive_interval: if keepalive_secs > 0 {
            Some(Duration::from_secs(keepalive_secs))
        } else {
            None
        },
        keepalive_max: 3,
        ..Default::default()
    });

    let addr = (host.host.as_str(), host.port);
    let mut session = tokio::time::timeout(
        Duration::from_secs(12),
        client::connect(config, addr, SshClientHandler),
    )
    .await
    .map_err(|_| format!("连接 {}:{} 超时 (12s)", host.host, host.port))?
    .map_err(|e| format!("SSH 连接失败 ({}:{}): {e}", host.host, host.port))?;

    let user = if host.username.is_empty() {
        "root"
    } else {
        host.username.as_str()
    };

    match host.auth_type {
        AuthType::Password => {
            let password = host.password.clone().unwrap_or_default();
            let auth = session
                .authenticate_password(user, &password)
                .await
                .map_err(|e| format!("密码认证出错: {e}"))?;

            if !auth.success() {
                // Fallback to keyboard-interactive for PAM-enabled servers
                let mut ki = session
                    .authenticate_keyboard_interactive_start(user, None::<String>)
                    .await
                    .map_err(|e| format!("交互式认证出错: {e}"))?;
                loop {
                    match ki {
                        KeyboardInteractiveAuthResponse::Success => break,
                        KeyboardInteractiveAuthResponse::Failure { .. } => {
                            return Err("SSH 认证失败：用户名或密码错误".to_string());
                        }
                        KeyboardInteractiveAuthResponse::InfoRequest { prompts, .. } => {
                            let responses = prompts.iter().map(|_| password.clone()).collect();
                            ki = session
                                .authenticate_keyboard_interactive_respond(responses)
                                .await
                                .map_err(|e| format!("交互式认证响应失败: {e}"))?;
                        }
                    }
                }
            }
        }
        AuthType::PrivateKey => {
            let path = host
                .private_key_path
                .as_deref()
                .ok_or_else(|| "未指定私钥文件路径".to_string())?;
            let passphrase = host.passphrase.as_deref().filter(|s| !s.is_empty());
            let key = load_secret_key(path, passphrase)
                .map_err(|e| format!("加载私钥文件失败 ({path}): {e}"))?;
            authenticate_with_key(&mut session, user, key).await?;
        }
        AuthType::KeyRef => {
            let entry = key_entry.ok_or_else(|| "引用的密钥不存在".to_string())?;
            let passphrase = entry
                .passphrase
                .as_deref()
                .or(host.passphrase.as_deref())
                .filter(|s| !s.is_empty());
            let key = decode_secret_key(&entry.private_key, passphrase)
                .map_err(|e| format!("解析密钥库私钥失败: {e}"))?;
            authenticate_with_key(&mut session, user, key).await?;
        }
    }

    Ok(session)
}

async fn authenticate_with_key(
    session: &mut client::Handle<SshClientHandler>,
    user: &str,
    key: russh::keys::PrivateKey,
) -> Result<(), String> {
    let hash_alg = session
        .best_supported_rsa_hash()
        .await
        .map_err(|e| format!("协商密钥哈希算法失败: {e}"))?
        .flatten();

    let key_with_alg = PrivateKeyWithHashAlg::new(Arc::new(key), hash_alg);
    let res: AuthResult = session
        .authenticate_publickey(user, key_with_alg)
        .await
        .map_err(|e| format!("公钥认证出错: {e}"))?;

    if !res.success() {
        return Err("SSH 公钥认证被服务器拒绝".to_string());
    }
    Ok(())
}

pub async fn ping_tcp_host(host: &str, port: u16) -> Result<u64, String> {
    let start = Instant::now();
    let res = tokio::time::timeout(
        Duration::from_secs(3),
        TcpStream::connect((host, port)),
    )
    .await;

    match res {
        Ok(Ok(_stream)) => Ok(start.elapsed().as_millis().max(1) as u64),
        Ok(Err(e)) => Err(format!("不可达: {e}")),
        Err(_) => Err("连接超时".to_string()),
    }
}

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::{mpsc, RwLock};
use uuid::Uuid;

use crate::models::{TerminalClosedEvent, TerminalDataEvent};

enum TelnetCmd {
    Write(Vec<u8>),
    Close,
}

pub struct TelnetManager {
    terminals: Arc<RwLock<HashMap<String, mpsc::Sender<TelnetCmd>>>>,
}

impl TelnetManager {
    pub fn new() -> Self {
        Self {
            terminals: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn connect(
        &self,
        app: AppHandle,
        host: &str,
        port: u16,
    ) -> Result<String, String> {
        let stream = tokio::time::timeout(
            Duration::from_secs(10),
            TcpStream::connect((host, port)),
        )
        .await
        .map_err(|_| format!("Telnet 连接 {host}:{port} 超时"))?
        .map_err(|e| format!("Telnet 连接 {host}:{port} 失败: {e}"))?;

        let (mut reader, mut writer) = stream.into_split();
        let terminal_id = Uuid::new_v4().to_string();
        let (tx, mut rx) = mpsc::channel::<TelnetCmd>(128);
        self.terminals
            .write()
            .await
            .insert(terminal_id.clone(), tx);

        let tid_clone = terminal_id.clone();
        let map_ref = self.terminals.clone();

        tokio::spawn(async move {
            let mut buf = [0u8; 4096];
            let mut close_reason = "Telnet 连接已断开".to_string();

            loop {
                tokio::select! {
                    read_res = reader.read(&mut buf) => {
                        match read_res {
                            Ok(0) | Err(_) => break,
                            Ok(n) => {
                                let (clean, replies) = filter_telnet_iac(&buf[..n]);
                                if !replies.is_empty() {
                                    let _ = writer.write_all(&replies).await;
                                }
                                if !clean.is_empty() {
                                    let _ = app.emit("terminal-data", TerminalDataEvent {
                                        terminal_id: tid_clone.clone(),
                                        data_b64: B64.encode(&clean),
                                    });
                                }
                            }
                        }
                    }
                    cmd = rx.recv() => {
                        match cmd {
                            Some(TelnetCmd::Write(bytes)) => {
                                if writer.write_all(&bytes).await.is_err() {
                                    close_reason = "写入 Telnet 失败".to_string();
                                    break;
                                }
                            }
                            Some(TelnetCmd::Close) | None => {
                                close_reason = "已手动关闭".to_string();
                                break;
                            }
                        }
                    }
                }
            }

            map_ref.write().await.remove(&tid_clone);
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

    pub async fn write(&self, terminal_id: &str, data: Vec<u8>) -> Result<(), String> {
        let tx = self.terminals.read().await.get(terminal_id).cloned();
        if let Some(tx) = tx {
            tx.send(TelnetCmd::Write(data))
                .await
                .map_err(|_| "Telnet 通道已关闭".to_string())
        } else {
            Err("NOT_FOUND".to_string())
        }
    }

    pub async fn close(&self, terminal_id: &str) -> Result<(), String> {
        let tx = self.terminals.write().await.remove(terminal_id);
        if let Some(tx) = tx {
            let _ = tx.send(TelnetCmd::Close).await;
            Ok(())
        } else {
            Err("NOT_FOUND".to_string())
        }
    }
}

/// Strip Telnet IAC negotiation bytes and refuse option requests cleanly.
fn filter_telnet_iac(input: &[u8]) -> (Vec<u8>, Vec<u8>) {
    let mut clean = Vec::with_capacity(input.len());
    let mut replies = Vec::new();
    let mut i = 0;
    while i < input.len() {
        if input[i] == 0xFF && i + 1 < input.len() {
            let cmd = input[i + 1];
            match cmd {
                0xFF => {
                    clean.push(0xFF);
                    i += 2;
                }
                251 | 252 => {
                    // WILL / WONT -> DONT
                    if i + 2 < input.len() {
                        replies.extend_from_slice(&[0xFF, 254, input[i + 2]]);
                        i += 3;
                    } else {
                        i += 2;
                    }
                }
                253 | 254 => {
                    // DO / DONT -> WONT
                    if i + 2 < input.len() {
                        replies.extend_from_slice(&[0xFF, 252, input[i + 2]]);
                        i += 3;
                    } else {
                        i += 2;
                    }
                }
                250 => {
                    // Subnegotiation IAC SB ... IAC SE
                    i += 2;
                    while i + 1 < input.len() {
                        if input[i] == 0xFF && input[i + 1] == 0xF0 {
                            i += 2;
                            break;
                        }
                        i += 1;
                    }
                }
                _ => {
                    i += 2;
                }
            }
        } else {
            clean.push(input[i]);
            i += 1;
        }
    }
    (clean, replies)
}

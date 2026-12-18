use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

use crate::models::{TerminalClosedEvent, TerminalDataEvent};

struct LocalPtyInstance {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
}

pub struct LocalPtyManager {
    instances: Arc<Mutex<HashMap<String, LocalPtyInstance>>>,
}

impl LocalPtyManager {
    pub fn new() -> Self {
        Self {
            instances: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn open_local_terminal(
        &self,
        app: AppHandle,
        shell: &str,
        cols: u16,
        rows: u16,
    ) -> Result<String, String> {
        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: rows.max(4),
                cols: cols.max(20),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("创建本地 PTY 失败: {e}"))?;

        let shell_bin = if shell.trim().is_empty() {
            "powershell.exe"
        } else {
            shell.trim()
        };
        let mut cmd = CommandBuilder::new(shell_bin);
        if let Some(home) = dirs::home_dir() {
            cmd.cwd(home);
        }

        let mut child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| format!("启动本地 Shell ({shell_bin}) 失败: {e}"))?;
        drop(pair.slave);

        let mut reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| format!("获取本地 PTY 输出流失败: {e}"))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| format!("获取本地 PTY 输入流失败: {e}"))?;

        let terminal_id = Uuid::new_v4().to_string();
        self.instances.lock().unwrap().insert(
            terminal_id.clone(),
            LocalPtyInstance {
                master: pair.master,
                writer,
            },
        );

        let tid_clone = terminal_id.clone();
        let instances_ref = self.instances.clone();

        std::thread::spawn(move || {
            let mut buf = [0u8; 4096];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let _ = app.emit(
                            "terminal-data",
                            TerminalDataEvent {
                                terminal_id: tid_clone.clone(),
                                data_b64: B64.encode(&buf[..n]),
                            },
                        );
                    }
                }
            }
            let _ = child.wait();
            instances_ref.lock().unwrap().remove(&tid_clone);
            let _ = app.emit(
                "terminal-closed",
                TerminalClosedEvent {
                    terminal_id: tid_clone,
                    reason: "本地终端已退出".to_string(),
                },
            );
        });

        Ok(terminal_id)
    }

    pub fn write(&self, terminal_id: &str, data: &[u8]) -> Result<(), String> {
        let mut guard = self.instances.lock().unwrap();
        if let Some(inst) = guard.get_mut(terminal_id) {
            inst.writer
                .write_all(data)
                .and_then(|_| inst.writer.flush())
                .map_err(|e| format!("写入本地终端失败: {e}"))
        } else {
            Err("NOT_FOUND".to_string())
        }
    }

    pub fn resize(&self, terminal_id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let guard = self.instances.lock().unwrap();
        if let Some(inst) = guard.get(terminal_id) {
            inst.master
                .resize(PtySize {
                    rows: rows.max(4),
                    cols: cols.max(10),
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(|e| format!("调整本地终端尺寸失败: {e}"))
        } else {
            Err("NOT_FOUND".to_string())
        }
    }

    pub fn close(&self, terminal_id: &str) -> Result<(), String> {
        let removed = self.instances.lock().unwrap().remove(terminal_id);
        if removed.is_some() {
            Ok(())
        } else {
            Err("NOT_FOUND".to_string())
        }
    }
}

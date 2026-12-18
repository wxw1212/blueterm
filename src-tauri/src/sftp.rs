use russh_sftp::client::SftpSession;
use russh_sftp::protocol::OpenFlags;
use std::collections::HashMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::RwLock;

use crate::models::{SftpEntry, SftpListResult, SftpProgressEvent};
use crate::ssh::SshManager;

pub struct SftpManager {
    sessions: Arc<RwLock<HashMap<String, Arc<SftpSession>>>>,
}

impl SftpManager {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn get_or_open(
        &self,
        ssh: &SshManager,
        session_id: &str,
    ) -> Result<Arc<SftpSession>, String> {
        if let Some(existing) = self.sessions.read().await.get(session_id) {
            return Ok(existing.clone());
        }

        let handle = ssh.get_handle(session_id).await?;
        let channel = handle
            .channel_open_session()
            .await
            .map_err(|e| format!("打开 SFTP 通道失败: {e}"))?;
        channel
            .request_subsystem(true, "sftp")
            .await
            .map_err(|e| format!("请求 SFTP 子系统失败: {e}"))?;

        let sftp = SftpSession::new(channel.into_stream())
            .await
            .map_err(|e| format!("初始化 SFTP 会话失败: {e}"))?;
        let arc = Arc::new(sftp);
        self.sessions
            .write()
            .await
            .insert(session_id.to_string(), arc.clone());
        Ok(arc)
    }

    pub async fn remove_session(&self, session_id: &str) {
        self.sessions.write().await.remove(session_id);
    }

    pub async fn list_dir(
        &self,
        ssh: &SshManager,
        session_id: &str,
        path: &str,
    ) -> Result<SftpListResult, String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        let target = if path.trim().is_empty() || path.trim() == "~" || path.trim() == "." {
            sftp.canonicalize(".")
                .await
                .map_err(|e| format!("获取当前目录失败: {e}"))?
        } else {
            path.trim().to_string()
        };

        let entries_raw = sftp
            .read_dir(&target)
            .await
            .map_err(|e| format!("读取目录失败 ({target}): {e}"))?;

        let mut entries = Vec::new();
        for entry in entries_raw {
            let name = entry.file_name();
            if name == "." || name == ".." {
                continue;
            }
            let meta = entry.metadata();
            let is_dir = meta.is_dir();
            let is_symlink = meta.is_symlink();
            let size = meta.size.unwrap_or(0);
            let perms_num = meta.permissions.unwrap_or(0);
            let permissions_octal = format!("{:03o}", perms_num & 0o777);
            let permissions = format_unix_perms(perms_num, is_dir, is_symlink);
            let full_path = if target == "/" {
                format!("/{name}")
            } else {
                format!("{}/{name}", target.trim_end_matches('/'))
            };
            entries.push(SftpEntry {
                name,
                path: full_path,
                is_dir,
                is_symlink,
                size,
                permissions,
                permissions_octal,
                modified: meta.mtime.map(|m| m as i64),
            });
        }

        entries.sort_by(|a, b| {
            b.is_dir
                .cmp(&a.is_dir)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        Ok(SftpListResult {
            path: target,
            entries,
        })
    }

    pub async fn read_text(
        &self,
        ssh: &SshManager,
        session_id: &str,
        path: &str,
    ) -> Result<String, String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        let meta = sftp
            .metadata(path)
            .await
            .map_err(|e| format!("读取文件信息失败: {e}"))?;
        if meta.size.unwrap_or(0) > 2 * 1024 * 1024 {
            return Err("文件超过 2MB，请下载到本地编辑".to_string());
        }

        let mut file = sftp
            .open_with_flags(path, OpenFlags::READ)
            .await
            .map_err(|e| format!("打开远程文件失败: {e}"))?;
        let mut buf = Vec::new();
        file.read_to_end(&mut buf)
            .await
            .map_err(|e| format!("读取远程文件失败: {e}"))?;

        String::from_utf8(buf).map_err(|_| "该文件包含二进制内容，暂不支持在线文本编辑".to_string())
    }

    pub async fn write_text(
        &self,
        ssh: &SshManager,
        session_id: &str,
        path: &str,
        content: &str,
    ) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        let mut file = sftp
            .open_with_flags(
                path,
                OpenFlags::CREATE | OpenFlags::TRUNCATE | OpenFlags::WRITE,
            )
            .await
            .map_err(|e| format!("打开远程文件写入失败: {e}"))?;
        file.write_all(content.as_bytes())
            .await
            .map_err(|e| format!("写入远程文件失败: {e}"))?;
        file.flush()
            .await
            .map_err(|e| format!("刷新远程文件失败: {e}"))?;
        Ok(())
    }

    pub async fn mkdir(&self, ssh: &SshManager, session_id: &str, path: &str) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        sftp.create_dir(path)
            .await
            .map_err(|e| format!("创建目录失败: {e}"))
    }

    pub async fn create_file(
        &self,
        ssh: &SshManager,
        session_id: &str,
        path: &str,
    ) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        let mut file = sftp
            .open_with_flags(path, OpenFlags::CREATE | OpenFlags::WRITE)
            .await
            .map_err(|e| format!("创建文件失败: {e}"))?;
        file.shutdown()
            .await
            .map_err(|e| format!("关闭文件句柄失败: {e}"))
    }

    pub async fn rename(
        &self,
        ssh: &SshManager,
        session_id: &str,
        old_path: &str,
        new_path: &str,
    ) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        sftp.rename(old_path, new_path)
            .await
            .map_err(|e| format!("重命名失败: {e}"))
    }

    pub async fn delete(
        &self,
        ssh: &SshManager,
        session_id: &str,
        path: &str,
        is_dir: bool,
    ) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        if is_dir {
            sftp.remove_dir(path)
                .await
                .map_err(|e| format!("删除目录失败（请确保目录为空）: {e}"))
        } else {
            sftp.remove_file(path)
                .await
                .map_err(|e| format!("删除文件失败: {e}"))
        }
    }

    pub async fn chmod(
        &self,
        ssh: &SshManager,
        session_id: &str,
        path: &str,
        mode_octal: &str,
    ) -> Result<(), String> {
        let mode = u32::from_str_radix(mode_octal.trim(), 8)
            .map_err(|_| "无效的八进制权限值，例如 755 或 644".to_string())?;
        let sftp = self.get_or_open(ssh, session_id).await?;
        let mut meta = sftp
            .metadata(path)
            .await
            .map_err(|e| format!("获取文件属性失败: {e}"))?;
        meta.permissions = Some(mode);
        sftp.set_metadata(path, meta)
            .await
            .map_err(|e| format!("修改权限失败: {e}"))
    }

    pub async fn upload(
        &self,
        app: AppHandle,
        ssh: &SshManager,
        session_id: &str,
        local_path: &str,
        remote_path: &str,
        transfer_id: &str,
    ) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        let mut local_file = tokio::fs::File::open(local_path)
            .await
            .map_err(|e| format!("打开本地文件失败: {e}"))?;
        let total_bytes = local_file
            .metadata()
            .await
            .map(|m| m.len())
            .unwrap_or(0);

        let mut remote_file = sftp
            .open_with_flags(
                remote_path,
                OpenFlags::CREATE | OpenFlags::TRUNCATE | OpenFlags::WRITE,
            )
            .await
            .map_err(|e| format!("创建远程文件失败: {e}"))?;

        let file_name = std::path::Path::new(local_path)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file")
            .to_string();

        let mut buf = vec![0u8; 64 * 1024];
        let mut bytes_done = 0u64;
        loop {
            let n = local_file
                .read(&mut buf)
                .await
                .map_err(|e| format!("读取本地文件失败: {e}"))?;
            if n == 0 {
                break;
            }
            remote_file
                .write_all(&buf[..n])
                .await
                .map_err(|e| format!("上传写入失败: {e}"))?;
            bytes_done += n as u64;
            let _ = app.emit(
                "sftp-progress",
                SftpProgressEvent {
                    transfer_id: transfer_id.to_string(),
                    file_name: file_name.clone(),
                    direction: "upload".to_string(),
                    bytes_done,
                    total_bytes,
                    done: false,
                    error: None,
                },
            );
        }

        remote_file
            .flush()
            .await
            .map_err(|e| format!("刷新远程文件失败: {e}"))?;

        let _ = app.emit(
            "sftp-progress",
            SftpProgressEvent {
                transfer_id: transfer_id.to_string(),
                file_name,
                direction: "upload".to_string(),
                bytes_done,
                total_bytes,
                done: true,
                error: None,
            },
        );
        Ok(())
    }

    pub async fn download(
        &self,
        app: AppHandle,
        ssh: &SshManager,
        session_id: &str,
        remote_path: &str,
        local_path: &str,
        transfer_id: &str,
    ) -> Result<(), String> {
        let sftp = self.get_or_open(ssh, session_id).await?;
        let total_bytes = sftp
            .metadata(remote_path)
            .await
            .ok()
            .and_then(|m| m.size)
            .unwrap_or(0);

        let mut remote_file = sftp
            .open_with_flags(remote_path, OpenFlags::READ)
            .await
            .map_err(|e| format!("打开远程文件失败: {e}"))?;
        let mut local_file = tokio::fs::File::create(local_path)
            .await
            .map_err(|e| format!("创建本地文件失败: {e}"))?;

        let file_name = remote_path
            .rsplit('/')
            .next()
            .unwrap_or("file")
            .to_string();

        let mut buf = vec![0u8; 64 * 1024];
        let mut bytes_done = 0u64;
        loop {
            let n = remote_file
                .read(&mut buf)
                .await
                .map_err(|e| format!("读取远程文件失败: {e}"))?;
            if n == 0 {
                break;
            }
            local_file
                .write_all(&buf[..n])
                .await
                .map_err(|e| format!("写入本地文件失败: {e}"))?;
            bytes_done += n as u64;
            let _ = app.emit(
                "sftp-progress",
                SftpProgressEvent {
                    transfer_id: transfer_id.to_string(),
                    file_name: file_name.clone(),
                    direction: "download".to_string(),
                    bytes_done,
                    total_bytes,
                    done: false,
                    error: None,
                },
            );
        }

        local_file
            .flush()
            .await
            .map_err(|e| format!("保存本地文件失败: {e}"))?;

        let _ = app.emit(
            "sftp-progress",
            SftpProgressEvent {
                transfer_id: transfer_id.to_string(),
                file_name,
                direction: "download".to_string(),
                bytes_done,
                total_bytes,
                done: true,
                error: None,
            },
        );
        Ok(())
    }
}

fn format_unix_perms(mode: u32, is_dir: bool, is_symlink: bool) -> String {
    let kind = if is_symlink {
        'l'
    } else if is_dir {
        'd'
    } else {
        '-'
    };
    let flags = [
        (0o400, 'r'),
        (0o200, 'w'),
        (0o100, 'x'),
        (0o040, 'r'),
        (0o020, 'w'),
        (0o010, 'x'),
        (0o004, 'r'),
        (0o002, 'w'),
        (0o001, 'x'),
    ];
    let mut s = String::with_capacity(10);
    s.push(kind);
    for (bit, ch) in flags {
        if mode & bit != 0 {
            s.push(ch);
        } else {
            s.push('-');
        }
    }
    s
}

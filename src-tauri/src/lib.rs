mod keygen;
mod local_pty;
mod models;
mod rdp;
mod sftp;
mod ssh;
mod storage;
mod telnet;
mod tunnel;

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use std::sync::Arc;
use tauri::{AppHandle, State};

use keygen::generate_ed25519_keypair;
use local_pty::LocalPtyManager;
use models::{
    AppSettings, AuthType, CommandSnippet, HostConfig, HostGroup, Protocol, ServerMetrics,
    SftpListResult, SshKeyEntry, StoreData, TunnelConfig, TunnelStatus,
};
use rdp::launch_rdp_client;
use sftp::SftpManager;
use ssh::{ping_tcp_host, SshManager};
use storage::StorageManager;
use telnet::TelnetManager;
use tunnel::TunnelManager;

pub struct AppState {
    storage: Arc<StorageManager>,
    ssh: Arc<SshManager>,
    sftp: Arc<SftpManager>,
    local_pty: Arc<LocalPtyManager>,
    telnet: Arc<TelnetManager>,
    tunnel: Arc<TunnelManager>,
}

#[tauri::command]
async fn get_store(state: State<'_, AppState>) -> Result<StoreData, String> {
    Ok(state.storage.get_store().await)
}

#[tauri::command]
async fn upsert_host(state: State<'_, AppState>, host: HostConfig) -> Result<HostConfig, String> {
    state.storage.upsert_host(host).await
}

#[tauri::command]
async fn delete_hosts(state: State<'_, AppState>, ids: Vec<String>) -> Result<(), String> {
    state.storage.delete_hosts(&ids).await
}

#[tauri::command]
async fn upsert_group(
    state: State<'_, AppState>,
    group: HostGroup,
) -> Result<HostGroup, String> {
    state.storage.upsert_group(group).await
}

#[tauri::command]
async fn delete_group(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.storage.delete_group(&id).await
}

#[tauri::command]
async fn upsert_key(state: State<'_, AppState>, key: SshKeyEntry) -> Result<SshKeyEntry, String> {
    state.storage.upsert_key(key).await
}

#[tauri::command]
async fn delete_key(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.storage.delete_key(&id).await
}

#[tauri::command]
async fn generate_key(
    state: State<'_, AppState>,
    name: String,
    comment: Option<String>,
) -> Result<SshKeyEntry, String> {
    let entry = generate_ed25519_keypair(&name, comment.as_deref())?;
    state.storage.upsert_key(entry).await
}

#[tauri::command]
async fn upsert_snippet(
    state: State<'_, AppState>,
    snippet: CommandSnippet,
) -> Result<CommandSnippet, String> {
    state.storage.upsert_snippet(snippet).await
}

#[tauri::command]
async fn delete_snippet(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.storage.delete_snippet(&id).await
}

#[tauri::command]
async fn upsert_tunnel(
    state: State<'_, AppState>,
    tunnel: TunnelConfig,
) -> Result<TunnelConfig, String> {
    state.storage.upsert_tunnel(tunnel).await
}

#[tauri::command]
async fn delete_tunnel(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let _ = state.tunnel.stop_tunnel(&id).await;
    state.storage.delete_tunnel(&id).await
}

#[tauri::command]
async fn save_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    state.storage.save_settings(settings).await
}

#[tauri::command]
async fn import_ssh_config(state: State<'_, AppState>) -> Result<Vec<HostConfig>, String> {
    state.storage.import_ssh_config().await
}

#[tauri::command]
async fn export_store_json(state: State<'_, AppState>) -> Result<String, String> {
    state.storage.export_json().await
}

#[tauri::command]
async fn import_store_json(state: State<'_, AppState>, json: String) -> Result<StoreData, String> {
    state.storage.import_json(&json).await
}

#[tauri::command]
async fn ping_host(host: String, port: u16) -> Result<u64, String> {
    ping_tcp_host(&host, port).await
}

#[tauri::command]
async fn connect_ssh_host(
    app: AppHandle,
    state: State<'_, AppState>,
    host_id: String,
    cols: u32,
    rows: u32,
) -> Result<(String, String), String> {
    let host = state
        .storage
        .get_host(&host_id)
        .await
        .ok_or_else(|| "主机配置不存在".to_string())?;

    let key_entry = if host.auth_type == AuthType::KeyRef {
        if let Some(kid) = &host.private_key_id {
            state.storage.get_key(kid).await
        } else {
            None
        }
    } else {
        None
    };

    let settings = state.storage.get_settings().await;
    let session_id = state
        .ssh
        .connect_host(&host, key_entry.as_ref(), settings.keepalive_secs)
        .await?;

    let terminal_id = state
        .ssh
        .open_shell(app, &session_id, cols, rows)
        .await?;

    state.storage.mark_host_connected(&host_id).await;
    Ok((session_id, terminal_id))
}

#[tauri::command]
async fn quick_connect_ssh(
    app: AppHandle,
    state: State<'_, AppState>,
    host: String,
    port: u16,
    username: String,
    password: Option<String>,
    cols: u32,
    rows: u32,
) -> Result<(String, String), String> {
    let temp_host = HostConfig {
        id: String::new(),
        name: format!("{username}@{host}"),
        protocol: Protocol::Ssh,
        group_id: None,
        os_type: "linux".to_string(),
        host,
        port,
        username,
        auth_type: AuthType::Password,
        password,
        private_key_path: None,
        private_key_id: None,
        passphrase: None,
        startup_command: None,
        remarks: None,
        last_connected_at: None,
        created_at: String::new(),
    };
    let settings = state.storage.get_settings().await;
    let session_id = state
        .ssh
        .connect_host(&temp_host, None, settings.keepalive_secs)
        .await?;
    let terminal_id = state
        .ssh
        .open_shell(app, &session_id, cols, rows)
        .await?;
    Ok((session_id, terminal_id))
}

#[tauri::command]
async fn open_ssh_shell(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    cols: u32,
    rows: u32,
) -> Result<String, String> {
    state.ssh.open_shell(app, &session_id, cols, rows).await
}

#[tauri::command]
async fn disconnect_ssh_session(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<(), String> {
    state.sftp.remove_session(&session_id).await;
    state.ssh.disconnect_session(&session_id).await;
    Ok(())
}

#[tauri::command]
async fn open_local_terminal(
    app: AppHandle,
    state: State<'_, AppState>,
    cols: u16,
    rows: u16,
) -> Result<String, String> {
    let settings = state.storage.get_settings().await;
    state
        .local_pty
        .open_local_terminal(app, &settings.local_shell, cols, rows)
}

#[tauri::command]
async fn connect_telnet(
    app: AppHandle,
    state: State<'_, AppState>,
    host: String,
    port: u16,
) -> Result<String, String> {
    state.telnet.connect(app, &host, port).await
}

#[tauri::command]
async fn launch_rdp(host: String, port: u16, username: String) -> Result<(), String> {
    launch_rdp_client(&host, port, &username)
}

#[tauri::command]
async fn write_terminal(
    state: State<'_, AppState>,
    terminal_id: String,
    data_b64: String,
) -> Result<(), String> {
    let bytes = B64
        .decode(data_b64)
        .map_err(|e| format!("Base64 解码失败: {e}"))?;

    match state.ssh.write_terminal(&terminal_id, bytes.clone()).await {
        Ok(()) => return Ok(()),
        Err(e) if e == "NOT_FOUND" => {}
        Err(e) => return Err(e),
    }

    match state.local_pty.write(&terminal_id, &bytes) {
        Ok(()) => return Ok(()),
        Err(e) if e == "NOT_FOUND" => {}
        Err(e) => return Err(e),
    }

    match state.telnet.write(&terminal_id, bytes).await {
        Ok(()) => Ok(()),
        Err(e) if e == "NOT_FOUND" => Err("终端会话不存在".to_string()),
        Err(e) => Err(e),
    }
}

#[tauri::command]
async fn resize_terminal(
    state: State<'_, AppState>,
    terminal_id: String,
    cols: u32,
    rows: u32,
) -> Result<(), String> {
    match state.ssh.resize_terminal(&terminal_id, cols, rows).await {
        Ok(()) => return Ok(()),
        Err(e) if e == "NOT_FOUND" => {}
        Err(e) => return Err(e),
    }

    let _ = state.local_pty.resize(&terminal_id, cols as u16, rows as u16);
    Ok(())
}

#[tauri::command]
async fn close_terminal(state: State<'_, AppState>, terminal_id: String) -> Result<(), String> {
    let _ = state.ssh.close_terminal(&terminal_id).await;
    let _ = state.local_pty.close(&terminal_id);
    let _ = state.telnet.close(&terminal_id).await;
    Ok(())
}

#[tauri::command]
async fn get_server_metrics(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<ServerMetrics, String> {
    state.ssh.fetch_metrics(&session_id).await
}

#[tauri::command]
async fn sftp_list_dir(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<SftpListResult, String> {
    state.sftp.list_dir(&state.ssh, &session_id, &path).await
}

#[tauri::command]
async fn sftp_read_text(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<String, String> {
    state.sftp.read_text(&state.ssh, &session_id, &path).await
}

#[tauri::command]
async fn sftp_write_text(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
    content: String,
) -> Result<(), String> {
    state
        .sftp
        .write_text(&state.ssh, &session_id, &path, &content)
        .await
}

#[tauri::command]
async fn sftp_mkdir(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<(), String> {
    state.sftp.mkdir(&state.ssh, &session_id, &path).await
}

#[tauri::command]
async fn sftp_create_file(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<(), String> {
    state.sftp.create_file(&state.ssh, &session_id, &path).await
}

#[tauri::command]
async fn sftp_rename(
    state: State<'_, AppState>,
    session_id: String,
    old_path: String,
    new_path: String,
) -> Result<(), String> {
    state
        .sftp
        .rename(&state.ssh, &session_id, &old_path, &new_path)
        .await
}

#[tauri::command]
async fn sftp_delete(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
    is_dir: bool,
) -> Result<(), String> {
    state
        .sftp
        .delete(&state.ssh, &session_id, &path, is_dir)
        .await
}

#[tauri::command]
async fn sftp_chmod(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
    mode_octal: String,
) -> Result<(), String> {
    state
        .sftp
        .chmod(&state.ssh, &session_id, &path, &mode_octal)
        .await
}

#[tauri::command]
async fn sftp_upload(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    local_path: String,
    remote_path: String,
    transfer_id: String,
) -> Result<(), String> {
    state
        .sftp
        .upload(app, &state.ssh, &session_id, &local_path, &remote_path, &transfer_id)
        .await
}

#[tauri::command]
async fn sftp_download(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    remote_path: String,
    local_path: String,
    transfer_id: String,
) -> Result<(), String> {
    state
        .sftp
        .download(app, &state.ssh, &session_id, &remote_path, &local_path, &transfer_id)
        .await
}

#[tauri::command]
async fn start_tunnel(
    state: State<'_, AppState>,
    tunnel_id: String,
) -> Result<TunnelStatus, String> {
    let tunnel = state
        .storage
        .get_tunnel(&tunnel_id)
        .await
        .ok_or_else(|| "隧道配置不存在".to_string())?;
    let host = state
        .storage
        .get_host(&tunnel.host_id)
        .await
        .ok_or_else(|| "关联的 SSH 主机不存在".to_string())?;
    let key_entry = if host.auth_type == AuthType::KeyRef {
        if let Some(kid) = &host.private_key_id {
            state.storage.get_key(kid).await
        } else {
            None
        }
    } else {
        None
    };
    let settings = state.storage.get_settings().await;
    state
        .tunnel
        .start_tunnel(tunnel, host, key_entry, settings.keepalive_secs)
        .await
}

#[tauri::command]
async fn stop_tunnel(state: State<'_, AppState>, tunnel_id: String) -> Result<(), String> {
    state.tunnel.stop_tunnel(&tunnel_id).await
}

#[tauri::command]
async fn list_tunnel_statuses(
    state: State<'_, AppState>,
) -> Result<Vec<TunnelStatus>, String> {
    let store = state.storage.get_store().await;
    let ids: Vec<String> = store.tunnels.iter().map(|t| t.id.clone()).collect();
    Ok(state.tunnel.list_statuses(&ids).await)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let storage = Arc::new(StorageManager::init().expect("Failed to initialize BlueTerm storage"));
    let state = AppState {
        storage,
        ssh: Arc::new(SshManager::new()),
        sftp: Arc::new(SftpManager::new()),
        local_pty: Arc::new(LocalPtyManager::new()),
        telnet: Arc::new(TelnetManager::new()),
        tunnel: Arc::new(TunnelManager::new()),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_store,
            upsert_host,
            delete_hosts,
            upsert_group,
            delete_group,
            upsert_key,
            delete_key,
            generate_key,
            upsert_snippet,
            delete_snippet,
            upsert_tunnel,
            delete_tunnel,
            save_settings,
            import_ssh_config,
            export_store_json,
            import_store_json,
            ping_host,
            connect_ssh_host,
            quick_connect_ssh,
            open_ssh_shell,
            disconnect_ssh_session,
            open_local_terminal,
            connect_telnet,
            launch_rdp,
            write_terminal,
            resize_terminal,
            close_terminal,
            get_server_metrics,
            sftp_list_dir,
            sftp_read_text,
            sftp_write_text,
            sftp_mkdir,
            sftp_create_file,
            sftp_rename,
            sftp_delete,
            sftp_chmod,
            sftp_upload,
            sftp_download,
            start_tunnel,
            stop_tunnel,
            list_tunnel_statuses,
        ])
        .run(tauri::generate_context!())
        .expect("error while running BlueTerm");
}

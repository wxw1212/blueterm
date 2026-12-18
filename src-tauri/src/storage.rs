use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono::Utc;
use rand::RngCore;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;
use uuid::Uuid;

use crate::models::{
    AppSettings, AuthType, CommandSnippet, HostConfig, HostGroup, Protocol, SshKeyEntry, StoreData,
    TunnelConfig,
};

const ENC_PREFIX: &str = "enc:v1:";

pub struct StorageManager {
    data_path: PathBuf,
    key_bytes: [u8; 32],
    state: Arc<RwLock<StoreData>>,
}

impl StorageManager {
    pub fn init() -> Result<Self, String> {
        let base_dir = dirs::config_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("BlueTerm");
        std::fs::create_dir_all(&base_dir)
            .map_err(|e| format!("Failed to create config dir: {e}"))?;

        let key_path = base_dir.join(".key");
        let key_bytes = Self::load_or_create_key(&key_path)?;

        let data_path = base_dir.join("store.json");
        let mut store = if data_path.exists() {
            let raw = std::fs::read_to_string(&data_path)
                .map_err(|e| format!("Failed to read store.json: {e}"))?;
            let mut parsed: StoreData = serde_json::from_str(&raw).unwrap_or_default();
            Self::decrypt_store(&key_bytes, &mut parsed);
            parsed
        } else {
            let mut initial = StoreData::default();
            initial.snippets = default_snippets();
            initial
        };

        if store.snippets.is_empty() && !data_path.exists() {
            store.snippets = default_snippets();
        }

        let mgr = Self {
            data_path,
            key_bytes,
            state: Arc::new(RwLock::new(store)),
        };

        if !mgr.data_path.exists() {
            let snapshot = mgr.state.blocking_read().clone();
            mgr.write_disk(&snapshot)?;
        }

        Ok(mgr)
    }

    fn load_or_create_key(path: &PathBuf) -> Result<[u8; 32], String> {
        if path.exists() {
            let raw =
                std::fs::read(path).map_err(|e| format!("Failed to read key file: {e}"))?;
            if raw.len() == 32 {
                let mut key = [0u8; 32];
                key.copy_from_slice(&raw);
                return Ok(key);
            }
        }
        let mut key = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut key);
        std::fs::write(path, &key).map_err(|e| format!("Failed to write key file: {e}"))?;
        Ok(key)
    }

    fn encrypt_str(key_bytes: &[u8; 32], plain: &str) -> String {
        if plain.is_empty() || plain.starts_with(ENC_PREFIX) {
            return plain.to_string();
        }
        let cipher = Aes256Gcm::new_from_slice(key_bytes).expect("32-byte key");
        let mut nonce_bytes = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);
        match cipher.encrypt(nonce, plain.as_bytes()) {
            Ok(ct) => {
                let mut combined = Vec::with_capacity(12 + ct.len());
                combined.extend_from_slice(&nonce_bytes);
                combined.extend_from_slice(&ct);
                format!("{ENC_PREFIX}{}", B64.encode(combined))
            }
            Err(_) => plain.to_string(),
        }
    }

    fn decrypt_str(key_bytes: &[u8; 32], value: &str) -> String {
        if !value.starts_with(ENC_PREFIX) {
            return value.to_string();
        }
        let encoded = &value[ENC_PREFIX.len()..];
        let Ok(raw) = B64.decode(encoded) else {
            return value.to_string();
        };
        if raw.len() <= 12 {
            return value.to_string();
        }
        let (nonce_bytes, ct) = raw.split_at(12);
        let cipher = Aes256Gcm::new_from_slice(key_bytes).expect("32-byte key");
        let nonce = Nonce::from_slice(nonce_bytes);
        match cipher.decrypt(nonce, ct) {
            Ok(pt) => String::from_utf8(pt).unwrap_or_else(|_| value.to_string()),
            Err(_) => value.to_string(),
        }
    }

    fn encrypt_store(key_bytes: &[u8; 32], store: &mut StoreData) {
        for h in &mut store.hosts {
            if let Some(pw) = &h.password {
                h.password = Some(Self::encrypt_str(key_bytes, pw));
            }
            if let Some(pp) = &h.passphrase {
                h.passphrase = Some(Self::encrypt_str(key_bytes, pp));
            }
        }
        for k in &mut store.keys {
            k.private_key = Self::encrypt_str(key_bytes, &k.private_key);
            if let Some(pp) = &k.passphrase {
                k.passphrase = Some(Self::encrypt_str(key_bytes, pp));
            }
        }
    }

    fn decrypt_store(key_bytes: &[u8; 32], store: &mut StoreData) {
        for h in &mut store.hosts {
            if let Some(pw) = &h.password {
                h.password = Some(Self::decrypt_str(key_bytes, pw));
            }
            if let Some(pp) = &h.passphrase {
                h.passphrase = Some(Self::decrypt_str(key_bytes, pp));
            }
        }
        for k in &mut store.keys {
            k.private_key = Self::decrypt_str(key_bytes, &k.private_key);
            if let Some(pp) = &k.passphrase {
                k.passphrase = Some(Self::decrypt_str(key_bytes, pp));
            }
        }
    }

    fn write_disk(&self, store: &StoreData) -> Result<(), String> {
        let mut copy = store.clone();
        Self::encrypt_store(&self.key_bytes, &mut copy);
        let json = serde_json::to_string_pretty(&copy)
            .map_err(|e| format!("Failed to serialize store: {e}"))?;
        std::fs::write(&self.data_path, json)
            .map_err(|e| format!("Failed to write store.json: {e}"))?;
        Ok(())
    }

    pub async fn get_store(&self) -> StoreData {
        self.state.read().await.clone()
    }

    pub async fn get_host(&self, id: &str) -> Option<HostConfig> {
        self.state
            .read()
            .await
            .hosts
            .iter()
            .find(|h| h.id == id)
            .cloned()
    }

    pub async fn get_key(&self, id: &str) -> Option<SshKeyEntry> {
        self.state
            .read()
            .await
            .keys
            .iter()
            .find(|k| k.id == id)
            .cloned()
    }

    pub async fn get_tunnel(&self, id: &str) -> Option<TunnelConfig> {
        self.state
            .read()
            .await
            .tunnels
            .iter()
            .find(|t| t.id == id)
            .cloned()
    }

    pub async fn get_settings(&self) -> AppSettings {
        self.state.read().await.settings.clone()
    }

    pub async fn upsert_host(&self, mut host: HostConfig) -> Result<HostConfig, String> {
        let mut guard = self.state.write().await;
        if host.id.is_empty() {
            host.id = Uuid::new_v4().to_string();
        }
        if host.created_at.is_empty() {
            host.created_at = Utc::now().to_rfc3339();
        }
        if let Some(pos) = guard.hosts.iter().position(|h| h.id == host.id) {
            guard.hosts[pos] = host.clone();
        } else {
            guard.hosts.push(host.clone());
        }
        self.write_disk(&guard)?;
        Ok(host)
    }

    pub async fn mark_host_connected(&self, host_id: &str) {
        let mut guard = self.state.write().await;
        if let Some(h) = guard.hosts.iter_mut().find(|h| h.id == host_id) {
            h.last_connected_at = Some(Utc::now().to_rfc3339());
            let _ = self.write_disk(&guard);
        }
    }

    pub async fn delete_hosts(&self, ids: &[String]) -> Result<(), String> {
        let mut guard = self.state.write().await;
        guard.hosts.retain(|h| !ids.contains(&h.id));
        self.write_disk(&guard)
    }

    pub async fn upsert_group(&self, mut group: HostGroup) -> Result<HostGroup, String> {
        let mut guard = self.state.write().await;
        if group.id.is_empty() {
            group.id = Uuid::new_v4().to_string();
        }
        if let Some(pos) = guard.groups.iter().position(|g| g.id == group.id) {
            guard.groups[pos] = group.clone();
        } else {
            guard.groups.push(group.clone());
        }
        self.write_disk(&guard)?;
        Ok(group)
    }

    pub async fn delete_group(&self, id: &str) -> Result<(), String> {
        let mut guard = self.state.write().await;
        guard.groups.retain(|g| g.id != id);
        for h in &mut guard.hosts {
            if h.group_id.as_deref() == Some(id) {
                h.group_id = None;
            }
        }
        self.write_disk(&guard)
    }

    pub async fn upsert_key(&self, mut key: SshKeyEntry) -> Result<SshKeyEntry, String> {
        let mut guard = self.state.write().await;
        if key.id.is_empty() {
            key.id = Uuid::new_v4().to_string();
        }
        if key.created_at.is_empty() {
            key.created_at = Utc::now().to_rfc3339();
        }
        if let Some(pos) = guard.keys.iter().position(|k| k.id == key.id) {
            guard.keys[pos] = key.clone();
        } else {
            guard.keys.push(key.clone());
        }
        self.write_disk(&guard)?;
        Ok(key)
    }

    pub async fn delete_key(&self, id: &str) -> Result<(), String> {
        let mut guard = self.state.write().await;
        guard.keys.retain(|k| k.id != id);
        self.write_disk(&guard)
    }

    pub async fn upsert_snippet(
        &self,
        mut snippet: CommandSnippet,
    ) -> Result<CommandSnippet, String> {
        let mut guard = self.state.write().await;
        if snippet.id.is_empty() {
            snippet.id = Uuid::new_v4().to_string();
        }
        if let Some(pos) = guard.snippets.iter().position(|s| s.id == snippet.id) {
            guard.snippets[pos] = snippet.clone();
        } else {
            guard.snippets.push(snippet.clone());
        }
        self.write_disk(&guard)?;
        Ok(snippet)
    }

    pub async fn delete_snippet(&self, id: &str) -> Result<(), String> {
        let mut guard = self.state.write().await;
        guard.snippets.retain(|s| s.id != id);
        self.write_disk(&guard)
    }

    pub async fn upsert_tunnel(&self, mut tunnel: TunnelConfig) -> Result<TunnelConfig, String> {
        let mut guard = self.state.write().await;
        if tunnel.id.is_empty() {
            tunnel.id = Uuid::new_v4().to_string();
        }
        if let Some(pos) = guard.tunnels.iter().position(|t| t.id == tunnel.id) {
            guard.tunnels[pos] = tunnel.clone();
        } else {
            guard.tunnels.push(tunnel.clone());
        }
        self.write_disk(&guard)?;
        Ok(tunnel)
    }

    pub async fn delete_tunnel(&self, id: &str) -> Result<(), String> {
        let mut guard = self.state.write().await;
        guard.tunnels.retain(|t| t.id != id);
        self.write_disk(&guard)
    }

    pub async fn save_settings(&self, settings: AppSettings) -> Result<AppSettings, String> {
        let mut guard = self.state.write().await;
        guard.settings = settings.clone();
        self.write_disk(&guard)?;
        Ok(settings)
    }

    pub async fn import_ssh_config(&self) -> Result<Vec<HostConfig>, String> {
        let ssh_cfg = dirs::home_dir()
            .ok_or_else(|| "Cannot locate home directory".to_string())?
            .join(".ssh")
            .join("config");

        if !ssh_cfg.exists() {
            return Err(format!("未找到 SSH 配置文件: {}", ssh_cfg.display()));
        }

        let content = std::fs::read_to_string(&ssh_cfg)
            .map_err(|e| format!("读取 SSH 配置失败: {e}"))?;

        let parsed = parse_ssh_config(&content);
        if parsed.is_empty() {
            return Ok(Vec::new());
        }

        let mut guard = self.state.write().await;
        let mut added = Vec::new();
        for host in parsed {
            let exists = guard.hosts.iter().any(|h| {
                h.host == host.host && h.port == host.port && h.username == host.username
            });
            if !exists {
                guard.hosts.push(host.clone());
                added.push(host);
            }
        }
        self.write_disk(&guard)?;
        Ok(added)
    }

    pub async fn export_json(&self) -> Result<String, String> {
        let guard = self.state.read().await;
        serde_json::to_string_pretty(&*guard).map_err(|e| format!("导出失败: {e}"))
    }

    pub async fn import_json(&self, json_str: &str) -> Result<StoreData, String> {
        let imported: StoreData =
            serde_json::from_str(json_str).map_err(|e| format!("JSON 格式无效: {e}"))?;
        let mut guard = self.state.write().await;
        for g in imported.groups {
            if !guard.groups.iter().any(|x| x.id == g.id) {
                guard.groups.push(g);
            }
        }
        for h in imported.hosts {
            if !guard.hosts.iter().any(|x| x.id == h.id) {
                guard.hosts.push(h);
            }
        }
        for k in imported.keys {
            if !guard.keys.iter().any(|x| x.id == k.id) {
                guard.keys.push(k);
            }
        }
        for s in imported.snippets {
            if !guard.snippets.iter().any(|x| x.id == s.id) {
                guard.snippets.push(s);
            }
        }
        for t in imported.tunnels {
            if !guard.tunnels.iter().any(|x| x.id == t.id) {
                guard.tunnels.push(t);
            }
        }
        self.write_disk(&guard)?;
        Ok(guard.clone())
    }
}

fn parse_ssh_config(content: &str) -> Vec<HostConfig> {
    let mut results = Vec::new();
    let mut current_alias: Option<String> = None;
    let mut hostname: Option<String> = None;
    let mut port: u16 = 22;
    let mut user: String = "root".to_string();
    let mut identity: Option<String> = None;

    let flush = |alias: Option<String>,
                 hostname: Option<String>,
                 port: u16,
                 user: String,
                 identity: Option<String>,
                 out: &mut Vec<HostConfig>| {
        if let Some(name) = alias {
            if !name.contains('*') && !name.contains('?') {
                let target_host = hostname.unwrap_or_else(|| name.clone());
                let auth_type = if identity.is_some() {
                    AuthType::PrivateKey
                } else {
                    AuthType::Password
                };
                out.push(HostConfig {
                    id: Uuid::new_v4().to_string(),
                    name,
                    protocol: Protocol::Ssh,
                    group_id: None,
                    os_type: "linux".to_string(),
                    host: target_host,
                    port,
                    username: user,
                    auth_type,
                    password: None,
                    private_key_path: identity,
                    private_key_id: None,
                    passphrase: None,
                    startup_command: None,
                    remarks: Some("从 ~/.ssh/config 导入".to_string()),
                    last_connected_at: None,
                    created_at: Utc::now().to_rfc3339(),
                });
            }
        }
    };

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let mut parts = line.splitn(2, |c: char| c.is_whitespace() || c == '=');
        let key = parts.next().unwrap_or("").trim().to_lowercase();
        let val = parts.next().unwrap_or("").trim().trim_matches('"').to_string();
        if val.is_empty() {
            continue;
        }

        match key.as_str() {
            "host" => {
                flush(
                    current_alias.take(),
                    hostname.take(),
                    port,
                    user.clone(),
                    identity.take(),
                    &mut results,
                );
                current_alias = val.split_whitespace().next().map(|s| s.to_string());
                port = 22;
                user = "root".to_string();
            }
            "hostname" => hostname = Some(val),
            "port" => {
                if let Ok(p) = val.parse::<u16>() {
                    port = p;
                }
            }
            "user" => user = val,
            "identityfile" => {
                let expanded = if let Some(rest) = val.strip_prefix("~/") {
                    dirs::home_dir()
                        .map(|h| h.join(rest).to_string_lossy().to_string())
                        .unwrap_or(val)
                } else {
                    val
                };
                identity = Some(expanded);
            }
            _ => {}
        }
    }

    flush(
        current_alias,
        hostname,
        port,
        user,
        identity,
        &mut results,
    );

    results
}

fn default_snippets() -> Vec<CommandSnippet> {
    vec![
        CommandSnippet {
            id: Uuid::new_v4().to_string(),
            name: "查看磁盘空间".to_string(),
            category: "系统监控".to_string(),
            command: "df -h".to_string(),
            description: Some("显示各挂载点磁盘使用率".to_string()),
            auto_enter: true,
        },
        CommandSnippet {
            id: Uuid::new_v4().to_string(),
            name: "查看内存占用".to_string(),
            category: "系统监控".to_string(),
            command: "free -h".to_string(),
            description: Some("以人类可读格式显示内存和 Swap".to_string()),
            auto_enter: true,
        },
        CommandSnippet {
            id: Uuid::new_v4().to_string(),
            name: "查看监听端口".to_string(),
            category: "网络排查".to_string(),
            command: "ss -tulpn".to_string(),
            description: Some("列出当前所有 TCP/UDP 监听端口及进程".to_string()),
            auto_enter: true,
        },
        CommandSnippet {
            id: Uuid::new_v4().to_string(),
            name: "查看系统日志".to_string(),
            category: "日志排查".to_string(),
            command: "journalctl -n 50 --no-pager".to_string(),
            description: Some("查看最近 50 条 systemd 日志".to_string()),
            auto_enter: true,
        },
        CommandSnippet {
            id: Uuid::new_v4().to_string(),
            name: "Docker 容器状态".to_string(),
            category: "容器运维".to_string(),
            command: "docker ps -a".to_string(),
            description: Some("查看所有容器运行状态".to_string()),
            auto_enter: true,
        },
    ]
}

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Protocol {
    Ssh,
    Rdp,
    Telnet,
}

impl Default for Protocol {
    fn default() -> Self {
        Self::Ssh
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AuthType {
    Password,
    PrivateKey,
    KeyRef,
}

impl Default for AuthType {
    fn default() -> Self {
        Self::Password
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HostGroup {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    #[serde(default)]
    pub sort_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HostConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub protocol: Protocol,
    pub group_id: Option<String>,
    #[serde(default = "default_os_type")]
    pub os_type: String,
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    #[serde(default = "default_username")]
    pub username: String,
    #[serde(default)]
    pub auth_type: AuthType,
    pub password: Option<String>,
    pub private_key_path: Option<String>,
    pub private_key_id: Option<String>,
    pub passphrase: Option<String>,
    pub startup_command: Option<String>,
    pub remarks: Option<String>,
    pub last_connected_at: Option<String>,
    #[serde(default)]
    pub created_at: String,
}

fn default_os_type() -> String {
    "linux".to_string()
}

fn default_ssh_port() -> u16 {
    22
}

fn default_username() -> String {
    "root".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SshKeyEntry {
    pub id: String,
    pub name: String,
    #[serde(default = "default_key_type")]
    pub key_type: String,
    pub private_key: String,
    pub public_key: String,
    pub passphrase: Option<String>,
    pub fingerprint: String,
    #[serde(default)]
    pub created_at: String,
}

fn default_key_type() -> String {
    "ed25519".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandSnippet {
    pub id: String,
    pub name: String,
    #[serde(default = "default_snippet_category")]
    pub category: String,
    pub command: String,
    pub description: Option<String>,
    #[serde(default = "default_true")]
    pub auto_enter: bool,
}

fn default_snippet_category() -> String {
    "常用".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TunnelConfig {
    pub id: String,
    pub name: String,
    pub host_id: String,
    #[serde(default = "default_local_host")]
    pub local_host: String,
    pub local_port: u16,
    #[serde(default = "default_local_host")]
    pub remote_host: String,
    pub remote_port: u16,
    #[serde(default)]
    pub auto_start: bool,
    pub remarks: Option<String>,
}

fn default_local_host() -> String {
    "127.0.0.1".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TunnelStatus {
    pub tunnel_id: String,
    pub running: bool,
    pub active_connections: usize,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_font_family")]
    pub font_family: String,
    #[serde(default = "default_font_size")]
    pub font_size: u16,
    #[serde(default = "default_scrollback")]
    pub scrollback: u32,
    #[serde(default = "default_local_shell")]
    pub local_shell: String,
    #[serde(default = "default_keepalive")]
    pub keepalive_secs: u64,
    #[serde(default = "default_cursor_style")]
    pub cursor_style: String,
}

fn default_theme() -> String {
    "light-blue".to_string()
}

fn default_font_family() -> String {
    "'JetBrains Mono', 'Cascadia Mono', 'Consolas', monospace".to_string()
}

fn default_font_size() -> u16 {
    14
}

fn default_scrollback() -> u32 {
    5000
}

fn default_local_shell() -> String {
    "powershell.exe".to_string()
}

fn default_keepalive() -> u64 {
    30
}

fn default_cursor_style() -> String {
    "block".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            font_family: default_font_family(),
            font_size: default_font_size(),
            scrollback: default_scrollback(),
            local_shell: default_local_shell(),
            keepalive_secs: default_keepalive(),
            cursor_style: default_cursor_style(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct StoreData {
    #[serde(default)]
    pub groups: Vec<HostGroup>,
    #[serde(default)]
    pub hosts: Vec<HostConfig>,
    #[serde(default)]
    pub keys: Vec<SshKeyEntry>,
    #[serde(default)]
    pub snippets: Vec<CommandSnippet>,
    #[serde(default)]
    pub tunnels: Vec<TunnelConfig>,
    #[serde(default)]
    pub settings: AppSettings,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SftpEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_symlink: bool,
    pub size: u64,
    pub permissions: String,
    pub permissions_octal: String,
    pub modified: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SftpListResult {
    pub path: String,
    pub entries: Vec<SftpEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerMetrics {
    pub hostname: String,
    pub os_name: String,
    pub kernel: String,
    pub uptime: String,
    pub cpu_percent: f64,
    pub mem_used_mb: u64,
    pub mem_total_mb: u64,
    pub disk_used_gb: f64,
    pub disk_total_gb: f64,
    pub load_avg: String,
    pub net_rx_kb: f64,
    pub net_tx_kb: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct TerminalDataEvent {
    pub terminal_id: String,
    pub data_b64: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TerminalClosedEvent {
    pub terminal_id: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SftpProgressEvent {
    pub transfer_id: String,
    pub file_name: String,
    pub direction: String,
    pub bytes_done: u64,
    pub total_bytes: u64,
    pub done: bool,
    pub error: Option<String>,
}

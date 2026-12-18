export type Protocol = 'ssh' | 'rdp' | 'telnet';
export type AuthType = 'password' | 'private_key' | 'key_ref';

export interface HostGroup {
  id: string;
  name: string;
  parent_id: string | null;
  sort_order: number;
}

export interface HostConfig {
  id: string;
  name: string;
  protocol: Protocol;
  group_id: string | null;
  os_type: string;
  host: string;
  port: number;
  username: string;
  auth_type: AuthType;
  password: string | null;
  private_key_path: string | null;
  private_key_id: string | null;
  passphrase: string | null;
  startup_command: string | null;
  remarks: string | null;
  last_connected_at: string | null;
  created_at: string;
}

export interface SshKeyEntry {
  id: string;
  name: string;
  key_type: string;
  private_key: string;
  public_key: string;
  passphrase: string | null;
  fingerprint: string;
  created_at: string;
}

export interface CommandSnippet {
  id: string;
  name: string;
  category: string;
  command: string;
  description: string | null;
  auto_enter: boolean;
}

export interface TunnelConfig {
  id: string;
  name: string;
  host_id: string;
  local_host: string;
  local_port: number;
  remote_host: string;
  remote_port: number;
  auto_start: boolean;
  remarks: string | null;
}

export interface TunnelStatus {
  tunnel_id: string;
  running: boolean;
  active_connections: number;
  error: string | null;
}

export interface AppSettings {
  theme: 'deep-ocean' | 'cobalt-midnight' | 'arctic-slate' | string;
  font_family: string;
  font_size: number;
  scrollback: number;
  local_shell: string;
  keepalive_secs: number;
  cursor_style: 'block' | 'underline' | 'bar' | string;
}

export interface StoreData {
  groups: HostGroup[];
  hosts: HostConfig[];
  keys: SshKeyEntry[];
  snippets: CommandSnippet[];
  tunnels: TunnelConfig[];
  settings: AppSettings;
}

export interface SftpEntry {
  name: string;
  path: string;
  is_dir: boolean;
  is_symlink: boolean;
  size: number;
  permissions: string;
  permissions_octal: string;
  modified: number | null;
}

export interface SftpListResult {
  path: string;
  entries: SftpEntry[];
}

export interface ServerMetrics {
  hostname: string;
  os_name: string;
  kernel: string;
  uptime: string;
  cpu_percent: number;
  mem_used_mb: number;
  mem_total_mb: number;
  disk_used_gb: number;
  disk_total_gb: number;
  load_avg: string;
  net_rx_kb: number;
  net_tx_kb: number;
}

export interface TerminalDataEvent {
  terminal_id: string;
  data_b64: string;
}

export interface TerminalClosedEvent {
  terminal_id: string;
  reason: string;
}

export interface SftpProgressEvent {
  transfer_id: string;
  file_name: string;
  direction: 'upload' | 'download';
  bytes_done: number;
  total_bytes: number;
  done: boolean;
  error: string | null;
}

export interface SubTerminal {
  id: string;
  title: string;
  closed: boolean;
  closeReason?: string;
}

export interface SessionTab {
  id: string;
  kind: 'ssh' | 'local' | 'telnet';
  title: string;
  hostId?: string;
  hostLabel?: string;
  sessionId?: string; // SSH session id
  terminals: SubTerminal[];
  activeTerminalId: string;
  sftpOpen: boolean;
  rightPanel: 'none' | 'monitor' | 'snippets';
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  errorMsg?: string;
}

export type MainView = 'hosts' | 'monitor' | 'snippets' | 'keys' | 'session';
export type ProtocolTab = 'ssh' | 'rdp' | 'telnet' | 'tunnel';
export type LatencyState = number | 'loading' | 'error';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
}

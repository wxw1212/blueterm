import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  AppSettings,
  CommandSnippet,
  HostConfig,
  HostGroup,
  ServerMetrics,
  SftpListResult,
  SftpProgressEvent,
  SshKeyEntry,
  StoreData,
  TerminalClosedEvent,
  TerminalDataEvent,
  TunnelConfig,
  TunnelStatus,
} from '../types';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const DEMO_STORE: StoreData = {
  groups: [
    { id: 'g1', name: '生产环境', parent_id: null, sort_order: 0 },
    { id: 'g2', name: '测试环境', parent_id: null, sort_order: 1 },
  ],
  hosts: [
    {
      id: 'h1',
      name: '192.168.50.101-呼市热线',
      protocol: 'ssh',
      group_id: 'g1',
      os_type: 'ubuntu',
      host: '192.168.50.101',
      port: 22,
      username: 'root',
      auth_type: 'password',
      password: null,
      private_key_path: null,
      private_key_id: null,
      passphrase: null,
      startup_command: null,
      remarks: 'K8s 主节点',
      last_connected_at: null,
      created_at: '2026-12-18T00:00:00Z',
    },
    {
      id: 'h2',
      name: '172.61.166.135-阿克苏热线',
      protocol: 'ssh',
      group_id: 'g1',
      os_type: 'linux',
      host: '172.61.166.135',
      port: 22,
      username: 'cloudadmin',
      auth_type: 'password',
      password: null,
      private_key_path: null,
      private_key_id: null,
      passphrase: null,
      startup_command: null,
      remarks: '应用服务器',
      last_connected_at: null,
      created_at: '2026-12-18T00:00:00Z',
    },
    {
      id: 'h3',
      name: '172.41.109.189-营收测试',
      protocol: 'ssh',
      group_id: 'g2',
      os_type: 'centos',
      host: '172.41.109.189',
      port: 22,
      username: 'root',
      auth_type: 'password',
      password: null,
      private_key_path: null,
      private_key_id: null,
      passphrase: null,
      startup_command: null,
      remarks: '测试环境',
      last_connected_at: null,
      created_at: '2026-12-18T00:00:00Z',
    },
  ],
  keys: [],
  snippets: [
    {
      id: 's1',
      name: '查看磁盘空间',
      category: '系统监控',
      command: 'df -h',
      description: '显示各挂载点磁盘使用率',
      auto_enter: true,
    },
    {
      id: 's2',
      name: '查看内存占用',
      category: '系统监控',
      command: 'free -h',
      description: '显示内存与 Swap',
      auto_enter: true,
    },
  ],
  tunnels: [],
  settings: {
    theme: 'light-blue',
    font_family: "'Cascadia Mono', 'Consolas', monospace",
    font_size: 14,
    scrollback: 5000,
    local_shell: 'powershell.exe',
    keepalive_secs: 30,
    cursor_style: 'block',
  },
};

export const api = {
  getStore: () => (isTauri ? invoke<StoreData>('get_store') : Promise.resolve(DEMO_STORE)),
  upsertHost: (host: HostConfig) => invoke<HostConfig>('upsert_host', { host }),
  deleteHosts: (ids: string[]) => invoke<void>('delete_hosts', { ids }),
  upsertGroup: (group: HostGroup) => invoke<HostGroup>('upsert_group', { group }),
  deleteGroup: (id: string) => invoke<void>('delete_group', { id }),
  upsertKey: (key: SshKeyEntry) => invoke<SshKeyEntry>('upsert_key', { key }),
  deleteKey: (id: string) => invoke<void>('delete_key', { id }),
  generateKey: (name: string, comment?: string) =>
    invoke<SshKeyEntry>('generate_key', { name, comment: comment || null }),
  upsertSnippet: (snippet: CommandSnippet) => invoke<CommandSnippet>('upsert_snippet', { snippet }),
  deleteSnippet: (id: string) => invoke<void>('delete_snippet', { id }),
  upsertTunnel: (tunnel: TunnelConfig) => invoke<TunnelConfig>('upsert_tunnel', { tunnel }),
  deleteTunnel: (id: string) => invoke<void>('delete_tunnel', { id }),
  saveSettings: (settings: AppSettings) => invoke<AppSettings>('save_settings', { settings }),

  importSshConfig: () => invoke<HostConfig[]>('import_ssh_config'),
  exportStoreJson: () => invoke<string>('export_store_json'),
  importStoreJson: (json: string) => invoke<StoreData>('import_store_json', { json }),

  pingHost: (host: string, port: number) => invoke<number>('ping_host', { host, port }),

  connectSshHost: (hostId: string, cols: number, rows: number) =>
    invoke<[string, string]>('connect_ssh_host', { hostId, cols, rows }),
  quickConnectSsh: (
    host: string,
    port: number,
    username: string,
    password: string | null,
    cols: number,
    rows: number,
  ) =>
    invoke<[string, string]>('quick_connect_ssh', {
      host,
      port,
      username,
      password,
      cols,
      rows,
    }),
  openSshShell: (sessionId: string, cols: number, rows: number) =>
    invoke<string>('open_ssh_shell', { sessionId, cols, rows }),
  disconnectSshSession: (sessionId: string) =>
    invoke<void>('disconnect_ssh_session', { sessionId }),

  openLocalTerminal: (cols: number, rows: number) =>
    invoke<string>('open_local_terminal', { cols, rows }),
  connectTelnet: (host: string, port: number) =>
    invoke<string>('connect_telnet', { host, port }),
  launchRdp: (host: string, port: number, username: string) =>
    invoke<void>('launch_rdp', { host, port, username }),

  writeTerminal: (terminalId: string, dataB64: string) =>
    invoke<void>('write_terminal', { terminalId, dataB64 }),
  resizeTerminal: (terminalId: string, cols: number, rows: number) =>
    invoke<void>('resize_terminal', { terminalId, cols, rows }),
  closeTerminal: (terminalId: string) => invoke<void>('close_terminal', { terminalId }),

  getServerMetrics: (sessionId: string) =>
    invoke<ServerMetrics>('get_server_metrics', { sessionId }),

  sftpListDir: (sessionId: string, path: string) =>
    invoke<SftpListResult>('sftp_list_dir', { sessionId, path }),
  sftpReadText: (sessionId: string, path: string) =>
    invoke<string>('sftp_read_text', { sessionId, path }),
  sftpWriteText: (sessionId: string, path: string, content: string) =>
    invoke<void>('sftp_write_text', { sessionId, path, content }),
  sftpMkdir: (sessionId: string, path: string) =>
    invoke<void>('sftp_mkdir', { sessionId, path }),
  sftpCreateFile: (sessionId: string, path: string) =>
    invoke<void>('sftp_create_file', { sessionId, path }),
  sftpRename: (sessionId: string, oldPath: string, newPath: string) =>
    invoke<void>('sftp_rename', { sessionId, oldPath, newPath }),
  sftpDelete: (sessionId: string, path: string, isDir: boolean) =>
    invoke<void>('sftp_delete', { sessionId, path, isDir }),
  sftpChmod: (sessionId: string, path: string, modeOctal: string) =>
    invoke<void>('sftp_chmod', { sessionId, path, modeOctal }),
  sftpUpload: (sessionId: string, localPath: string, remotePath: string, transferId: string) =>
    invoke<void>('sftp_upload', { sessionId, localPath, remotePath, transferId }),
  sftpDownload: (sessionId: string, remotePath: string, localPath: string, transferId: string) =>
    invoke<void>('sftp_download', { sessionId, remotePath, localPath, transferId }),

  startTunnel: (tunnelId: string) => invoke<TunnelStatus>('start_tunnel', { tunnelId }),
  stopTunnel: (tunnelId: string) => invoke<void>('stop_tunnel', { tunnelId }),
  listTunnelStatuses: () => invoke<TunnelStatus[]>('list_tunnel_statuses'),

  onTerminalData: (cb: (ev: TerminalDataEvent) => void): Promise<UnlistenFn> =>
    listen<TerminalDataEvent>('terminal-data', (e) => cb(e.payload)),
  onTerminalClosed: (cb: (ev: TerminalClosedEvent) => void): Promise<UnlistenFn> =>
    listen<TerminalClosedEvent>('terminal-closed', (e) => cb(e.payload)),
  onSftpProgress: (cb: (ev: SftpProgressEvent) => void): Promise<UnlistenFn> =>
    listen<SftpProgressEvent>('sftp-progress', (e) => cb(e.payload)),
};

export function encodeTextToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

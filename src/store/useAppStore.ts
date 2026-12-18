import { create } from 'zustand';
import { api, encodeTextToBase64 } from '../api/tauri';
import type {
  AppSettings,
  CommandSnippet,
  HostConfig,
  HostGroup,
  LatencyState,
  MainView,
  ProtocolTab,
  SessionTab,
  SftpProgressEvent,
  SshKeyEntry,
  ToastItem,
  TunnelConfig,
  TunnelStatus,
} from '../types';

interface AppState {
  loading: boolean;
  groups: HostGroup[];
  hosts: HostConfig[];
  keys: SshKeyEntry[];
  snippets: CommandSnippet[];
  tunnels: TunnelConfig[];
  tunnelStatuses: Record<string, TunnelStatus>;
  settings: AppSettings;

  activeMainView: MainView;
  activeProtocolTab: ProtocolTab;
  selectedGroupId: string | 'all' | 'ungrouped';
  searchQuery: string;
  showHostInfo: boolean;
  sidebarCollapsed: boolean;
  selectedHostIds: string[];
  latencies: Record<string, LatencyState>;
  monitoredHostIds: string[];

  tabs: SessionTab[];
  activeTabId: string | null;
  transfers: Record<string, SftpProgressEvent>;
  toasts: ToastItem[];

  // Modals
  hostModal: { open: boolean; editing: HostConfig | null; defaultProtocol?: 'ssh' | 'rdp' | 'telnet' };
  groupModal: { open: boolean; editing: HostGroup | null };
  settingsOpen: boolean;
  paletteOpen: boolean;

  // Actions
  initStore: () => Promise<void>;
  addToast: (type: ToastItem['type'], message: string) => void;
  removeToast: (id: string) => void;

  setMainView: (view: MainView) => void;
  setProtocolTab: (tab: ProtocolTab) => void;
  setSelectedGroupId: (id: string | 'all' | 'ungrouped') => void;
  setSearchQuery: (q: string) => void;
  toggleShowHostInfo: () => void;
  toggleSidebar: () => void;
  toggleSelectHost: (id: string) => void;
  setSelectedHostIds: (ids: string[]) => void;
  addMonitorHost: (id: string) => void;
  removeMonitorHost: (id: string) => void;

  openHostModal: (editing: HostConfig | null, defaultProtocol?: 'ssh' | 'rdp' | 'telnet') => void;
  closeHostModal: () => void;
  openGroupModal: (editing: HostGroup | null) => void;
  closeGroupModal: () => void;
  setSettingsOpen: (open: boolean) => void;
  setPaletteOpen: (open: boolean) => void;

  saveHost: (host: HostConfig) => Promise<void>;
  deleteHosts: (ids: string[]) => Promise<void>;
  saveGroup: (group: HostGroup) => Promise<void>;
  deleteGroup: (id: string) => Promise<void>;
  saveKey: (key: SshKeyEntry) => Promise<void>;
  generateKey: (name: string, comment?: string) => Promise<void>;
  deleteKey: (id: string) => Promise<void>;
  saveSnippet: (snippet: CommandSnippet) => Promise<void>;
  deleteSnippet: (id: string) => Promise<void>;
  saveTunnel: (tunnel: TunnelConfig) => Promise<void>;
  deleteTunnel: (id: string) => Promise<void>;
  toggleTunnel: (tunnelId: string) => Promise<void>;
  refreshTunnelStatuses: () => Promise<void>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  toggleDarkMode: () => Promise<void>;

  pingHost: (host: HostConfig) => Promise<void>;
  pingVisibleHosts: (hosts: HostConfig[]) => Promise<void>;
  importSshConfig: () => Promise<void>;

  // Session actions
  connectHost: (host: HostConfig) => Promise<void>;
  quickConnect: (rawInput: string) => Promise<void>;
  openLocalTerminal: () => Promise<void>;
  addSubTerminal: (tabId: string) => Promise<void>;
  closeSubTerminal: (tabId: string, terminalId: string) => Promise<void>;
  setActiveSubTerminal: (tabId: string, terminalId: string) => void;
  markTerminalClosed: (terminalId: string, reason: string) => void;
  setActiveTab: (tabId: string) => void;
  closeTab: (tabId: string) => Promise<void>;
  toggleTabSftp: (tabId: string) => void;
  setTabRightPanel: (tabId: string, panel: SessionTab['rightPanel']) => void;
  sendCommandToActiveTerminal: (cmd: string, autoEnter: boolean) => Promise<void>;

  updateTransfer: (ev: SftpProgressEvent) => void;
}

const defaultSettings: AppSettings = {
  theme: 'light-blue',
  font_family: "'JetBrains Mono', 'Cascadia Mono', 'Consolas', monospace",
  font_size: 14,
  scrollback: 5000,
  local_shell: 'powershell.exe',
  keepalive_secs: 30,
  cursor_style: 'block',
};

export const useAppStore = create<AppState>((set, get) => ({
  loading: true,
  groups: [],
  hosts: [],
  keys: [],
  snippets: [],
  tunnels: [],
  tunnelStatuses: {},
  settings: defaultSettings,

  activeMainView: 'hosts',
  activeProtocolTab: 'ssh',
  selectedGroupId: 'all',
  searchQuery: '',
  showHostInfo: false,
  sidebarCollapsed: false,
  selectedHostIds: [],
  latencies: {},
  monitoredHostIds: (() => {
    try {
      const raw = localStorage.getItem('blueterm_monitored_hosts');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  })(),

  tabs: [],
  activeTabId: null,
  transfers: {},
  toasts: [],

  hostModal: { open: false, editing: null },
  groupModal: { open: false, editing: null },
  settingsOpen: false,
  paletteOpen: false,

  initStore: async () => {
    try {
      const data = await api.getStore();
      document.documentElement.setAttribute('data-theme', data.settings.theme || 'light-blue');
      const statuses = await api.listTunnelStatuses().catch(() => []);
      const statusMap: Record<string, TunnelStatus> = {};
      statuses.forEach((s) => {
        statusMap[s.tunnel_id] = s;
      });
      set({
        loading: false,
        groups: data.groups,
        hosts: data.hosts,
        keys: data.keys,
        snippets: data.snippets,
        tunnels: data.tunnels,
        tunnelStatuses: statusMap,
        settings: data.settings,
      });
    } catch (e) {
      set({ loading: false });
      get().addToast('error', `初始化数据失败: ${String(e)}`);
    }
  },

  addToast: (type, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 3800);
  },

  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setMainView: (view) => set({ activeMainView: view }),
  setProtocolTab: (tab) => set({ activeProtocolTab: tab }),
  setSelectedGroupId: (id) => set({ selectedGroupId: id }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  toggleShowHostInfo: () => set((s) => ({ showHostInfo: !s.showHostInfo })),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  toggleSelectHost: (id) =>
    set((s) => ({
      selectedHostIds: s.selectedHostIds.includes(id)
        ? s.selectedHostIds.filter((x) => x !== id)
        : [...s.selectedHostIds, id],
    })),
  setSelectedHostIds: (ids) => set({ selectedHostIds: ids }),
  addMonitorHost: (id) =>
    set((s) => {
      if (s.monitoredHostIds.includes(id)) return s;
      const next = [...s.monitoredHostIds, id];
      localStorage.setItem('blueterm_monitored_hosts', JSON.stringify(next));
      return { monitoredHostIds: next };
    }),
  removeMonitorHost: (id) =>
    set((s) => {
      const next = s.monitoredHostIds.filter((x) => x !== id);
      localStorage.setItem('blueterm_monitored_hosts', JSON.stringify(next));
      return { monitoredHostIds: next };
    }),

  openHostModal: (editing, defaultProtocol) =>
    set({ hostModal: { open: true, editing, defaultProtocol } }),
  closeHostModal: () => set({ hostModal: { open: false, editing: null } }),
  openGroupModal: (editing) => set({ groupModal: { open: true, editing } }),
  closeGroupModal: () => set({ groupModal: { open: false, editing: null } }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setPaletteOpen: (open) => set({ paletteOpen: open }),

  saveHost: async (host) => {
    const saved = await api.upsertHost(host);
    set((s) => {
      const idx = s.hosts.findIndex((h) => h.id === saved.id);
      const next = [...s.hosts];
      if (idx >= 0) next[idx] = saved;
      else next.push(saved);
      return { hosts: next };
    });
    get().addToast('success', `已保存主机 ${saved.name}`);
  },

  deleteHosts: async (ids) => {
    await api.deleteHosts(ids);
    set((s) => ({
      hosts: s.hosts.filter((h) => !ids.includes(h.id)),
      selectedHostIds: s.selectedHostIds.filter((id) => !ids.includes(id)),
    }));
    get().addToast('info', `已删除 ${ids.length} 个主机`);
  },

  saveGroup: async (group) => {
    const saved = await api.upsertGroup(group);
    set((s) => {
      const idx = s.groups.findIndex((g) => g.id === saved.id);
      const next = [...s.groups];
      if (idx >= 0) next[idx] = saved;
      else next.push(saved);
      return { groups: next };
    });
    get().addToast('success', `已保存分组 ${saved.name}`);
  },

  deleteGroup: async (id) => {
    await api.deleteGroup(id);
    set((s) => ({
      groups: s.groups.filter((g) => g.id !== id),
      hosts: s.hosts.map((h) => (h.group_id === id ? { ...h, group_id: null } : h)),
      selectedGroupId: s.selectedGroupId === id ? 'all' : s.selectedGroupId,
    }));
    get().addToast('info', '已删除分组');
  },

  saveKey: async (key) => {
    const saved = await api.upsertKey(key);
    set((s) => {
      const idx = s.keys.findIndex((k) => k.id === saved.id);
      const next = [...s.keys];
      if (idx >= 0) next[idx] = saved;
      else next.push(saved);
      return { keys: next };
    });
    get().addToast('success', `已保存密钥 ${saved.name}`);
  },

  generateKey: async (name, comment) => {
    const created = await api.generateKey(name, comment);
    set((s) => ({ keys: [...s.keys, created] }));
    get().addToast('success', `已生成 Ed25519 密钥 ${created.name}`);
  },

  deleteKey: async (id) => {
    await api.deleteKey(id);
    set((s) => ({ keys: s.keys.filter((k) => k.id !== id) }));
    get().addToast('info', '已删除密钥');
  },

  saveSnippet: async (snippet) => {
    const saved = await api.upsertSnippet(snippet);
    set((s) => {
      const idx = s.snippets.findIndex((x) => x.id === saved.id);
      const next = [...s.snippets];
      if (idx >= 0) next[idx] = saved;
      else next.push(saved);
      return { snippets: next };
    });
    get().addToast('success', `已保存快捷命令 ${saved.name}`);
  },

  deleteSnippet: async (id) => {
    await api.deleteSnippet(id);
    set((s) => ({ snippets: s.snippets.filter((x) => x.id !== id) }));
    get().addToast('info', '已删除快捷命令');
  },

  saveTunnel: async (tunnel) => {
    const saved = await api.upsertTunnel(tunnel);
    set((s) => {
      const idx = s.tunnels.findIndex((x) => x.id === saved.id);
      const next = [...s.tunnels];
      if (idx >= 0) next[idx] = saved;
      else next.push(saved);
      return { tunnels: next };
    });
    get().addToast('success', `已保存隧道 ${saved.name}`);
  },

  deleteTunnel: async (id) => {
    await api.deleteTunnel(id);
    set((s) => ({ tunnels: s.tunnels.filter((x) => x.id !== id) }));
    get().addToast('info', '已删除隧道');
  },

  toggleTunnel: async (tunnelId) => {
    const current = get().tunnelStatuses[tunnelId];
    try {
      if (current?.running) {
        await api.stopTunnel(tunnelId);
        set((s) => ({
          tunnelStatuses: {
            ...s.tunnelStatuses,
            [tunnelId]: { tunnel_id: tunnelId, running: false, active_connections: 0, error: null },
          },
        }));
        get().addToast('info', '隧道已停止');
      } else {
        const status = await api.startTunnel(tunnelId);
        set((s) => ({
          tunnelStatuses: { ...s.tunnelStatuses, [tunnelId]: status },
        }));
        get().addToast('success', '隧道转发已启动');
      }
    } catch (e) {
      get().addToast('error', `隧道操作失败: ${String(e)}`);
    }
  },

  refreshTunnelStatuses: async () => {
    try {
      const list = await api.listTunnelStatuses();
      const map: Record<string, TunnelStatus> = {};
      list.forEach((st) => {
        map[st.tunnel_id] = st;
      });
      set({ tunnelStatuses: map });
    } catch {
      // ignore
    }
  },

  saveSettings: async (settings) => {
    const saved = await api.saveSettings(settings);
    document.documentElement.setAttribute('data-theme', saved.theme || 'light-blue');
    set({ settings: saved });
    get().addToast('success', '设置已保存');
  },

  toggleDarkMode: async () => {
    const cur = get().settings;
    const next = cur.theme === 'light-blue' ? 'deep-ocean' : 'light-blue';
    document.documentElement.setAttribute('data-theme', next);
    const settings = { ...cur, theme: next };
    set({ settings });
    await api.saveSettings(settings).catch(() => {});
  },

  pingHost: async (host) => {
    set((s) => ({ latencies: { ...s.latencies, [host.id]: 'loading' } }));
    try {
      const ms = await api.pingHost(host.host, host.port);
      set((s) => ({ latencies: { ...s.latencies, [host.id]: ms } }));
    } catch {
      set((s) => ({ latencies: { ...s.latencies, [host.id]: 'error' } }));
    }
  },

  pingVisibleHosts: async (hosts) => {
    await Promise.all(hosts.map((h) => get().pingHost(h)));
  },

  importSshConfig: async () => {
    try {
      const added = await api.importSshConfig();
      const store = await api.getStore();
      set({ hosts: store.hosts });
      get().addToast('success', `成功导入 ${added.length} 条 SSH 配置`);
    } catch (e) {
      get().addToast('error', String(e));
    }
  },

  connectHost: async (host) => {
    if (host.protocol === 'rdp') {
      try {
        await api.launchRdp(host.host, host.port, host.username);
        get().addToast('success', `已唤起 RDP 客户端连接 ${host.host}`);
      } catch (e) {
        get().addToast('error', String(e));
      }
      return;
    }

    const tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTab: SessionTab = {
      id: tabId,
      kind: host.protocol === 'telnet' ? 'telnet' : 'ssh',
      title: host.name || `${host.host}`,
      hostId: host.id,
      hostLabel: `${host.username}@${host.host}:${host.port}`,
      terminals: [],
      activeTerminalId: '',
      sftpOpen: host.protocol === 'ssh',
      rightPanel: 'none',
      status: 'connecting',
    };

    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: tabId,
      activeMainView: 'session',
    }));

    try {
      if (host.protocol === 'telnet') {
        const terminalId = await api.connectTelnet(host.host, host.port);
        set((s) => ({
          tabs: s.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  status: 'connected',
                  terminals: [{ id: terminalId, title: 'Telnet', closed: false }],
                  activeTerminalId: terminalId,
                }
              : t,
          ),
        }));
      } else {
        const [sessionId, terminalId] = await api.connectSshHost(host.id, 120, 32);
        set((s) => ({
          tabs: s.tabs.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  sessionId,
                  status: 'connected',
                  terminals: [{ id: terminalId, title: '终端 1', closed: false }],
                  activeTerminalId: terminalId,
                }
              : t,
          ),
        }));
      }
    } catch (e) {
      const msg = String(e);
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId ? { ...t, status: 'error', errorMsg: msg } : t,
        ),
      }));
      get().addToast('error', `连接失败: ${msg}`);
    }
  },

  quickConnect: async (rawInput) => {
    const cleaned = rawInput.trim().replace(/^ssh\s+/i, '');
    if (!cleaned) return;
    let username = 'root';
    let hostPart = cleaned;
    if (cleaned.includes('@')) {
      const parts = cleaned.split('@');
      username = parts[0] || 'root';
      hostPart = parts[1] || '';
    }
    let host = hostPart;
    let port = 22;
    if (hostPart.includes(':')) {
      const [h, p] = hostPart.split(':');
      host = h;
      port = parseInt(p, 10) || 22;
    } else if (hostPart.includes(' -p ')) {
      const m = hostPart.match(/(\S+)\s+-p\s+(\d+)/);
      if (m) {
        host = m[1];
        port = parseInt(m[2], 10) || 22;
      }
    }

    const tabId = `tab-${Date.now()}`;
    const newTab: SessionTab = {
      id: tabId,
      kind: 'ssh',
      title: `${username}@${host}`,
      hostLabel: `${username}@${host}:${port}`,
      terminals: [],
      activeTerminalId: '',
      sftpOpen: true,
      rightPanel: 'none',
      status: 'connecting',
    };
    set((s) => ({
      tabs: [...s.tabs, newTab],
      activeTabId: tabId,
      activeMainView: 'session',
    }));

    try {
      const [sessionId, terminalId] = await api.quickConnectSsh(
        host,
        port,
        username,
        null,
        120,
        32,
      );
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId
            ? {
                ...t,
                sessionId,
                status: 'connected',
                terminals: [{ id: terminalId, title: '终端 1', closed: false }],
                activeTerminalId: terminalId,
              }
            : t,
        ),
      }));
    } catch (e) {
      const msg = String(e);
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId ? { ...t, status: 'error', errorMsg: msg } : t,
        ),
      }));
      get().addToast('error', `快速连接失败: ${msg}`);
    }
  },

  openLocalTerminal: async () => {
    const tabId = `local-${Date.now()}`;
    const shellName = get().settings.local_shell.replace('.exe', '');
    try {
      const terminalId = await api.openLocalTerminal(120, 32);
      const newTab: SessionTab = {
        id: tabId,
        kind: 'local',
        title: `本地 (${shellName})`,
        terminals: [{ id: terminalId, title: shellName, closed: false }],
        activeTerminalId: terminalId,
        sftpOpen: false,
        rightPanel: 'none',
        status: 'connected',
      };
      set((s) => ({
        tabs: [...s.tabs, newTab],
        activeTabId: tabId,
        activeMainView: 'session',
      }));
    } catch (e) {
      get().addToast('error', `启动本地终端失败: ${String(e)}`);
    }
  },

  addSubTerminal: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab || !tab.sessionId) return;
    try {
      const terminalId = await api.openSshShell(tab.sessionId, 120, 32);
      const nextNum = tab.terminals.length + 1;
      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === tabId
            ? {
                ...t,
                terminals: [...t.terminals, { id: terminalId, title: `终端 ${nextNum}`, closed: false }],
                activeTerminalId: terminalId,
              }
            : t,
        ),
      }));
    } catch (e) {
      get().addToast('error', `新建终端失败: ${String(e)}`);
    }
  },

  closeSubTerminal: async (tabId, terminalId) => {
    await api.closeTerminal(terminalId).catch(() => {});
    const tab = get().tabs.find((t) => t.id === tabId);
    if (!tab) return;
    const remaining = tab.terminals.filter((x) => x.id !== terminalId);
    if (remaining.length === 0) {
      await get().closeTab(tabId);
      return;
    }
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              terminals: remaining,
              activeTerminalId:
                t.activeTerminalId === terminalId ? remaining[0].id : t.activeTerminalId,
            }
          : t,
      ),
    }));
  },

  setActiveSubTerminal: (tabId, terminalId) =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === tabId ? { ...t, activeTerminalId: terminalId } : t,
      ),
    })),

  markTerminalClosed: (terminalId, reason) =>
    set((s) => ({
      tabs: s.tabs.map((t) => ({
        ...t,
        terminals: t.terminals.map((term) =>
          term.id === terminalId ? { ...term, closed: true, closeReason: reason } : term,
        ),
      })),
    })),

  setActiveTab: (tabId) => set({ activeTabId: tabId, activeMainView: 'session' }),

  closeTab: async (tabId) => {
    const tab = get().tabs.find((t) => t.id === tabId);
    if (tab) {
      for (const term of tab.terminals) {
        await api.closeTerminal(term.id).catch(() => {});
      }
      if (tab.sessionId) {
        await api.disconnectSshSession(tab.sessionId).catch(() => {});
      }
    }
    set((s) => {
      const nextTabs = s.tabs.filter((t) => t.id !== tabId);
      let nextActive = s.activeTabId;
      let nextView = s.activeMainView;
      if (s.activeTabId === tabId) {
        nextActive = nextTabs.length > 0 ? nextTabs[nextTabs.length - 1].id : null;
        if (!nextActive && s.activeMainView === 'session') {
          nextView = 'hosts';
        }
      }
      return { tabs: nextTabs, activeTabId: nextActive, activeMainView: nextView };
    });
  },

  toggleTabSftp: (tabId) =>
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, sftpOpen: !t.sftpOpen } : t)),
    })),

  setTabRightPanel: (tabId, panel) =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === tabId
          ? { ...t, rightPanel: t.rightPanel === panel ? 'none' : panel }
          : t,
      ),
    })),

  sendCommandToActiveTerminal: async (cmd, autoEnter) => {
    const { tabs, activeTabId } = get();
    const tab = tabs.find((t) => t.id === activeTabId);
    if (!tab || !tab.activeTerminalId) {
      get().addToast('info', '请先打开一个终端会话');
      return;
    }
    const payload = autoEnter ? `${cmd}\r` : cmd;
    await api.writeTerminal(tab.activeTerminalId, encodeTextToBase64(payload));
  },

  updateTransfer: (ev) =>
    set((s) => {
      const next = { ...s.transfers, [ev.transfer_id]: ev };
      return { transfers: next };
    }),
}));

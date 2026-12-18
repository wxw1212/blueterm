import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  Activity,
  Code2,
  KeyRound,
  Maximize2,
  Minus,
  Moon,
  Search,
  Server,
  Settings,
  Sun,
  TerminalSquare,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function TitleBar() {
  const {
    activeMainView,
    setMainView,
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    openLocalTerminal,
    setSettingsOpen,
    setPaletteOpen,
    toggleDarkMode,
    settings,
  } = useAppStore();
  const isLight = settings.theme === 'light-blue';

  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const appWindow = isTauri ? getCurrentWindow() : null;

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-left">
        <div className="brand-pill" data-tauri-drag-region>
          <TerminalSquare size={16} />
          <span>BlueTerm</span>
        </div>

        <button
          className={`nav-icon-btn ${activeMainView === 'hosts' ? 'active' : ''}`}
          onClick={() => setMainView('hosts')}
          title="主机管理"
        >
          <Server size={14} />
          <span>主机</span>
        </button>

        <button
          className={`nav-icon-btn ${activeMainView === 'monitor' ? 'active' : ''}`}
          onClick={() => setMainView('monitor')}
          title="服务器监控面板"
        >
          <Activity size={14} />
          <span>监控</span>
        </button>

        <button
          className="nav-icon-btn"
          onClick={() => openLocalTerminal()}
          title="新建本地终端 (PowerShell / CMD)"
        >
          <TerminalSquare size={14} />
          <span>本地终端</span>
        </button>

        <button
          className={`nav-icon-btn ${activeMainView === 'snippets' ? 'active' : ''}`}
          onClick={() => setMainView('snippets')}
          title="快捷命令库"
        >
          <Code2 size={14} />
          <span>命令</span>
        </button>

        <button
          className={`nav-icon-btn ${activeMainView === 'keys' ? 'active' : ''}`}
          onClick={() => setMainView('keys')}
          title="SSH 密钥管理"
        >
          <KeyRound size={14} />
          <span>密钥</span>
        </button>
      </div>

      <div className="titlebar-tabs" data-tauri-drag-region>
        {tabs.map((tab) => {
          const isActive = activeMainView === 'session' && activeTabId === tab.id;
          return (
            <div
              key={tab.id}
              className={`session-tab ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              title={tab.hostLabel || tab.title}
            >
              <span className={`tab-dot ${tab.status}`} />
              <span className="session-tab-title">{tab.title}</span>
              <button
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                title="关闭会话"
              >
                <X size={11} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="titlebar-right">
        <button
          className="nav-icon-btn"
          onClick={() => setPaletteOpen(true)}
          title="快速跳转 / 搜索 (Ctrl+K)"
        >
          <Search size={14} />
        </button>
        <button
          className="nav-icon-btn"
          onClick={() => toggleDarkMode()}
          title={isLight ? '切换到深色' : '切换到浅色'}
        >
          {isLight ? <Moon size={14} /> : <Sun size={14} />}
        </button>
        <button
          className="nav-icon-btn"
          onClick={() => setSettingsOpen(true)}
          title="系统设置"
        >
          <Settings size={14} />
        </button>

        <button
          className="win-btn"
          onClick={() => appWindow?.minimize()}
          title="最小化"
        >
          <Minus size={14} />
        </button>
        <button
          className="win-btn"
          onClick={() => appWindow?.toggleMaximize()}
          title="最大化 / 还原"
        >
          <Maximize2 size={12} />
        </button>
        <button
          className="win-btn close"
          onClick={() => appWindow?.close()}
          title="关闭"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
}

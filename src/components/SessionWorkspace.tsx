import {
  Activity,
  Code2,
  FolderTree,
  Plus,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { SessionTab } from '../types';
import { ServerMonitorPanel } from './ServerMonitorPanel';
import { SessionSnippetsPanel } from './SessionSnippetsPanel';
import { SftpPanel } from './SftpPanel';
import { TerminalPane } from './TerminalPane';

interface Props {
  tab: SessionTab;
  visible: boolean;
}

export function SessionWorkspace({ tab, visible }: Props) {
  const {
    toggleTabSftp,
    setTabRightPanel,
    addSubTerminal,
    closeSubTerminal,
    setActiveSubTerminal,
    settings,
    saveSettings,
  } = useAppStore();

  const adjustFont = (delta: number) => {
    const next = Math.min(24, Math.max(10, (settings.font_size || 14) + delta));
    saveSettings({ ...settings, font_size: next });
  };

  return (
    <div
      className="session-workspace"
      style={{ display: visible ? 'flex' : 'none' }}
    >
      {/* Far-left Activity Rail */}
      <div className="activity-rail">
        {tab.kind === 'ssh' && tab.sessionId && (
          <>
            <button
              className={`rail-btn ${tab.sftpOpen ? 'active' : ''}`}
              onClick={() => toggleTabSftp(tab.id)}
              title="SFTP 文件管理"
            >
              <FolderTree size={16} />
            </button>
            <button
              className={`rail-btn ${tab.rightPanel === 'monitor' ? 'active' : ''}`}
              onClick={() => setTabRightPanel(tab.id, 'monitor')}
              title="服务器资源监控"
            >
              <Activity size={16} />
            </button>
          </>
        )}
        <button
          className={`rail-btn ${tab.rightPanel === 'snippets' ? 'active' : ''}`}
          onClick={() => setTabRightPanel(tab.id, 'snippets')}
          title="快捷命令"
        >
          <Code2 size={16} />
        </button>
      </div>

      {/* Left SFTP Browser */}
      {tab.kind === 'ssh' && tab.sessionId && tab.sftpOpen && (
        <SftpPanel sessionId={tab.sessionId} />
      )}

      {/* Center Terminal Area */}
      <div className="terminal-area">
        <div className="subterm-bar">
          <div className="subterm-tabs">
            {tab.terminals.map((term) => (
              <div
                key={term.id}
                className={`subterm-tab ${tab.activeTerminalId === term.id ? 'active' : ''}`}
                onClick={() => setActiveSubTerminal(tab.id, term.id)}
              >
                <span>{term.title}</span>
                <button
                  className="tab-close"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeSubTerminal(tab.id, term.id);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            ))}

            {tab.kind === 'ssh' && tab.sessionId && (
              <button
                className="btn btn-ghost btn-icon"
                style={{ width: 24, height: 24 }}
                onClick={() => addSubTerminal(tab.id)}
                title="在同一 SSH 会话中新建终端"
              >
                <Plus size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 6 }}>
              {tab.hostLabel || tab.title}
            </span>
            <button
              className="btn btn-ghost btn-icon"
              style={{ width: 24, height: 24 }}
              onClick={() => adjustFont(-1)}
              title="缩小字体"
            >
              <ZoomOut size={13} />
            </button>
            <button
              className="btn btn-ghost btn-icon"
              style={{ width: 24, height: 24 }}
              onClick={() => adjustFont(1)}
              title="放大字体"
            >
              <ZoomIn size={13} />
            </button>
          </div>
        </div>

        {tab.status === 'connecting' && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-cyan)',
              fontSize: 14,
            }}
          >
            正在建立加密连接至 {tab.hostLabel || tab.title} ...
          </div>
        )}

        {tab.status === 'error' && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fca5a5',
              gap: 10,
              padding: 24,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 600 }}>连接失败</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 500, textAlign: 'center' }}>
              {tab.errorMsg}
            </div>
          </div>
        )}

        {tab.terminals.map((term) => (
          <TerminalPane
            key={term.id}
            terminalId={term.id}
            active={visible && tab.activeTerminalId === term.id}
            closed={term.closed}
            closeReason={term.closeReason}
          />
        ))}
      </div>

      {/* Right Inspector Drawer */}
      {tab.rightPanel === 'monitor' && tab.sessionId && (
        <ServerMonitorPanel
          sessionId={tab.sessionId}
          onClose={() => setTabRightPanel(tab.id, 'none')}
        />
      )}
      {tab.rightPanel === 'snippets' && (
        <SessionSnippetsPanel onClose={() => setTabRightPanel(tab.id, 'none')} />
      )}
    </div>
  );
}

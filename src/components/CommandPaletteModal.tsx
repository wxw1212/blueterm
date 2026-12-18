import { useMemo, useState } from 'react';
import { Code2, Search, Server, TerminalSquare, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function CommandPaletteModal() {
  const {
    paletteOpen,
    setPaletteOpen,
    hosts,
    snippets,
    tabs,
    connectHost,
    setActiveTab,
    sendCommandToActiveTerminal,
  } = useAppStore();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const matchedHosts = useMemo(
    () =>
      hosts
        .filter(
          (h) =>
            h.name.toLowerCase().includes(q) || h.host.toLowerCase().includes(q),
        )
        .slice(0, 6),
    [hosts, q],
  );

  const matchedSnippets = useMemo(
    () =>
      snippets
        .filter(
          (s) =>
            s.name.toLowerCase().includes(q) || s.command.toLowerCase().includes(q),
        )
        .slice(0, 5),
    [snippets, q],
  );

  if (!paletteOpen) return null;

  return (
    <div className="modal-backdrop" onClick={() => setPaletteOpen(false)}>
      <div
        className="modal-card"
        style={{ width: 540, marginTop: '-12vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <Search size={15} color="var(--accent-cyan)" />
          <input
            className="input"
            style={{ flex: 1, border: 'none', background: 'transparent', boxShadow: 'none' }}
            autoFocus
            placeholder="搜索主机连接、已打开标签或快捷命令..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPaletteOpen(false);
            }}
          />
          <button className="tab-close" onClick={() => setPaletteOpen(false)}>
            <X size={14} />
          </button>
        </div>

        <div style={{ maxHeight: 360, overflowY: 'auto', padding: 8 }}>
          {tabs.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '4px 8px' }}>
                已打开会话
              </div>
              {tabs.map((t) => (
                <div
                  key={t.id}
                  className="tree-item"
                  onClick={() => {
                    setActiveTab(t.id);
                    setPaletteOpen(false);
                  }}
                >
                  <TerminalSquare size={14} color="var(--accent-cyan)" />
                  <span style={{ flex: 1 }}>{t.title}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.hostLabel}</span>
                </div>
              ))}
            </div>
          )}

          {matchedHosts.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '4px 8px' }}>
                连接主机
              </div>
              {matchedHosts.map((h) => (
                <div
                  key={h.id}
                  className="tree-item"
                  onClick={() => {
                    setPaletteOpen(false);
                    connectHost(h);
                  }}
                >
                  <Server size={14} color="#60a5fa" />
                  <span style={{ flex: 1 }}>{h.name}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {h.protocol.toUpperCase()} · {h.host}:{h.port}
                  </span>
                </div>
              ))}
            </div>
          )}

          {matchedSnippets.length > 0 && (
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '4px 8px' }}>
                发送快捷命令到当前终端
              </div>
              {matchedSnippets.map((s) => (
                <div
                  key={s.id}
                  className="tree-item"
                  onClick={() => {
                    setPaletteOpen(false);
                    sendCommandToActiveTerminal(s.command, s.auto_enter);
                  }}
                >
                  <Code2 size={14} color="#38bdf8" />
                  <span style={{ flex: 1 }}>{s.name}</span>
                  <span
                    style={{
                      fontSize: 11,
                      fontFamily: 'Consolas, monospace',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {s.command}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

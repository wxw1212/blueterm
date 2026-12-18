import { Code2, Play, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface Props {
  onClose: () => void;
}

export function SessionSnippetsPanel({ onClose }: Props) {
  const { snippets, sendCommandToActiveTerminal } = useAppStore();

  return (
    <aside className="right-drawer">
      <div className="drawer-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Code2 size={13} color="var(--accent-cyan)" />
          快捷命令
        </span>
        <button className="tab-close" onClick={onClose}>
          <X size={13} />
        </button>
      </div>

      <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {snippets.map((s) => (
          <div
            key={s.id}
            className="metric-card"
            style={{ marginBottom: 0, cursor: 'pointer' }}
            onClick={() => sendCommandToActiveTerminal(s.command, s.auto_enter)}
            title="点击发送到当前终端"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 4,
              }}
            >
              <span style={{ fontWeight: 600, fontSize: 12.5 }}>{s.name}</span>
              <Play size={12} color="var(--accent-cyan)" />
            </div>
            <div
              style={{
                fontFamily: 'Consolas, monospace',
                fontSize: 11.5,
                color: 'var(--accent-cyan)',
                background: 'var(--bg-input)',
                padding: '4px 6px',
                borderRadius: 4,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {s.command}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

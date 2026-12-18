import { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { api } from '../api/tauri';
import { useAppStore } from '../store/useAppStore';

interface Props {
  sessionId: string;
  remotePath: string;
  onClose: () => void;
  onSaved: () => void;
}

export function RemoteEditorModal({ sessionId, remotePath, onClose, onSaved }: Props) {
  const addToast = useAppStore((s) => s.addToast);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .sftpReadText(sessionId, remotePath)
      .then((text) => setContent(text))
      .catch((e) => {
        addToast('error', String(e));
        onClose();
      })
      .finally(() => setLoading(false));
  }, [sessionId, remotePath]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.sftpWriteText(sessionId, remotePath, content);
      addToast('success', `已保存 ${remotePath}`);
      onSaved();
      onClose();
    } catch (e) {
      addToast('error', String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 820, height: '80vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span style={{ fontFamily: 'Consolas, monospace', fontSize: 13 }}>{remotePath}</span>
          <button className="tab-close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1, minHeight: 0, padding: 10 }}>
          {loading ? (
            <div style={{ color: 'var(--text-muted)', padding: 20 }}>正在读取远程文件...</div>
          ) : (
            <textarea
              className="textarea"
              style={{
                flex: 1,
                width: '100%',
                height: '100%',
                fontFamily: "'Cascadia Mono', 'Consolas', monospace",
                fontSize: 13,
                lineHeight: 1.5,
                resize: 'none',
              }}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          )}
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>
            关闭
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={loading || saving}>
            <Save size={13} />
            <span>{saving ? '保存中...' : '保存 (SFTP)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Copy, KeyRound, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function KeysView() {
  const { keys, saveKey, generateKey, deleteKey, addToast } = useAppStore();
  const [genOpen, setGenOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [genName, setGenName] = useState('');
  const [genComment, setGenComment] = useState('');

  const [impName, setImpName] = useState('');
  const [impPrivate, setImpPrivate] = useState('');
  const [impPublic, setImpPublic] = useState('');
  const [impPassphrase, setImpPassphrase] = useState('');

  const handleGenerate = async () => {
    if (!genName.trim()) return;
    try {
      await generateKey(genName.trim(), genComment.trim() || undefined);
      setGenOpen(false);
      setGenName('');
      setGenComment('');
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleImport = async () => {
    if (!impName.trim() || !impPrivate.trim()) return;
    await saveKey({
      id: '',
      name: impName.trim(),
      key_type: 'imported',
      private_key: impPrivate.trim(),
      public_key: impPublic.trim(),
      passphrase: impPassphrase || null,
      fingerprint: 'imported',
      created_at: '',
    });
    setImportOpen(false);
    setImpName('');
    setImpPrivate('');
    setImpPublic('');
    setImpPassphrase('');
  };

  return (
    <div className="hosts-main" style={{ flex: 1 }}>
      <div className="hosts-toolbar">
        <div className="hosts-toolbar-left">
          <KeyRound size={16} color="var(--accent-cyan)" />
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>SSH 密钥库</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            私钥采用 AES-256-GCM 本地加密保存，可在主机配置中直接引用
          </span>
        </div>
        <div className="hosts-toolbar-right">
          <button className="btn btn-sm" onClick={() => setImportOpen(true)}>
            <Plus size={13} />
            <span>导入私钥</span>
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setGenOpen(true)}>
            <Sparkles size={13} />
            <span>生成 Ed25519 密钥</span>
          </button>
        </div>
      </div>

      <div className="table-wrap">
        {keys.length === 0 ? (
          <div
            style={{
              height: 260,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              gap: 10,
            }}
          >
            <KeyRound size={38} strokeWidth={1.3} color="var(--border-strong)" />
            <div>暂无 SSH 密钥</div>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>类型</th>
                <th>指纹</th>
                <th>创建时间</th>
                <th style={{ textAlign: 'right' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td style={{ fontWeight: 500 }}>{k.name}</td>
                  <td>
                    <span className="latency-pill ok" style={{ cursor: 'default' }}>
                      {k.key_type}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'Consolas, monospace', fontSize: 12 }}>
                    {k.fingerprint}
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>
                    {k.created_at ? k.created_at.slice(0, 10) : '-'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      {k.public_key && (
                        <button
                          className="btn btn-sm"
                          onClick={async () => {
                            await navigator.clipboard.writeText(k.public_key);
                            addToast('success', '已复制公钥到剪贴板');
                          }}
                        >
                          <Copy size={12} />
                          <span>复制公钥</span>
                        </button>
                      )}
                      <button className="btn btn-ghost btn-sm" onClick={() => deleteKey(k.id)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {genOpen && (
        <div className="modal-backdrop" onClick={() => setGenOpen(false)}>
          <div className="modal-card" style={{ width: 400 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>生成 Ed25519 密钥对</span>
              <button className="tab-close" onClick={() => setGenOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label className="form-label">密钥名称</label>
                <input
                  className="input"
                  autoFocus
                  placeholder="例如：prod-ed25519"
                  value={genName}
                  onChange={(e) => setGenName(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">注释 (可选)</label>
                <input
                  className="input"
                  placeholder="例如：blueterm@workstation"
                  value={genComment}
                  onChange={(e) => setGenComment(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setGenOpen(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleGenerate}>
                立即生成
              </button>
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="modal-backdrop" onClick={() => setImportOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>导入已有 SSH 私钥</span>
              <button className="tab-close" onClick={() => setImportOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label className="form-label">密钥名称</label>
                <input
                  className="input"
                  value={impName}
                  onChange={(e) => setImpName(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">私钥内容 (OpenSSH / PEM)</label>
                <textarea
                  className="textarea"
                  rows={5}
                  style={{ fontFamily: 'Consolas, monospace', fontSize: 12 }}
                  value={impPrivate}
                  onChange={(e) => setImpPrivate(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">公钥内容 (可选)</label>
                <input
                  className="input"
                  value={impPublic}
                  onChange={(e) => setImpPublic(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">私钥口令 (可选)</label>
                <input
                  className="input"
                  type="password"
                  value={impPassphrase}
                  onChange={(e) => setImpPassphrase(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setImportOpen(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleImport}>
                保存密钥
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

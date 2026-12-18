import { useState } from 'react';
import { Code2, Edit3, Plus, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { CommandSnippet } from '../types';

export function SnippetsView() {
  const { snippets, saveSnippet, deleteSnippet } = useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CommandSnippet | null>(null);
  const [form, setForm] = useState<CommandSnippet>({
    id: '',
    name: '',
    category: '常用',
    command: '',
    description: '',
    auto_enter: true,
  });

  const openModal = (item: CommandSnippet | null) => {
    setEditing(item);
    setForm(
      item
        ? { ...item }
        : {
            id: '',
            name: '',
            category: '常用',
            command: '',
            description: '',
            auto_enter: true,
          },
    );
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.command.trim()) return;
    await saveSnippet({
      ...form,
      name: form.name.trim(),
      command: form.command.trim(),
      description: form.description || null,
    });
    setModalOpen(false);
  };

  return (
    <div className="hosts-main" style={{ flex: 1 }}>
      <div className="hosts-toolbar">
        <div className="hosts-toolbar-left">
          <Code2 size={16} color="var(--accent-cyan)" />
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>快捷命令管理</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            在终端会话右侧抽屉或 Ctrl+K 命令面板中一键执行
          </span>
        </div>
        <div className="hosts-toolbar-right">
          <button className="btn btn-primary btn-sm" onClick={() => openModal(null)}>
            <Plus size={14} />
            <span>新建命令</span>
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>分类</th>
              <th>名称</th>
              <th>命令内容</th>
              <th>自动回车</th>
              <th>说明</th>
              <th style={{ textAlign: 'right' }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {snippets.map((s) => (
              <tr key={s.id}>
                <td>
                  <span className="latency-pill ok" style={{ cursor: 'default' }}>
                    {s.category}
                  </span>
                </td>
                <td style={{ fontWeight: 500 }}>{s.name}</td>
                <td
                  style={{
                    fontFamily: 'Consolas, monospace',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  {s.command}
                </td>
                <td>{s.auto_enter ? '是' : '否'}</td>
                <td style={{ color: 'var(--text-muted)' }}>{s.description || '-'}</td>
                <td style={{ textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openModal(s)}>
                      <Edit3 size={13} />
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => deleteSnippet(s.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>{editing ? '编辑快捷命令' : '新建快捷命令'}</span>
              <button className="tab-close" onClick={() => setModalOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">命令名称</label>
                  <input
                    className="input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">分类</label>
                  <input
                    className="input"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-field">
                <label className="form-label">Shell 命令</label>
                <textarea
                  className="textarea"
                  rows={3}
                  style={{ fontFamily: 'Consolas, monospace' }}
                  value={form.command}
                  onChange={(e) => setForm({ ...form, command: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">说明 (可选)</label>
                <input
                  className="input"
                  value={form.description || ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={form.auto_enter}
                  onChange={(e) => setForm({ ...form, auto_enter: e.target.checked })}
                />
                <span>发送后自动回车执行</span>
              </label>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setModalOpen(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleSave}>
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

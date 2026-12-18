import { useState } from 'react';
import { ArrowRight, Network, Play, Plus, Square, Trash2, Edit3, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { TunnelConfig } from '../types';

export function TunnelsPanel() {
  const {
    tunnels,
    tunnelStatuses,
    hosts,
    saveTunnel,
    deleteTunnel,
    toggleTunnel,
  } = useAppStore();

  const sshHosts = hosts.filter((h) => h.protocol === 'ssh');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TunnelConfig | null>(null);
  const [form, setForm] = useState<TunnelConfig>({
    id: '',
    name: '',
    host_id: sshHosts[0]?.id || '',
    local_host: '127.0.0.1',
    local_port: 3307,
    remote_host: '127.0.0.1',
    remote_port: 3306,
    auto_start: false,
    remarks: '',
  });

  const openModal = (tunnel: TunnelConfig | null) => {
    setEditing(tunnel);
    if (tunnel) {
      setForm({ ...tunnel });
    } else {
      setForm({
        id: '',
        name: '',
        host_id: sshHosts[0]?.id || '',
        local_host: '127.0.0.1',
        local_port: 3307,
        remote_host: '127.0.0.1',
        remote_port: 3306,
        auto_start: false,
        remarks: '',
      });
    }
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.host_id) return;
    await saveTunnel(form);
    setModalOpen(false);
  };

  return (
    <div className="hosts-main" style={{ flex: 1 }}>
      <div className="hosts-toolbar">
        <div className="hosts-toolbar-left">
          <Network size={16} color="var(--accent-cyan)" />
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>SSH 端口转发隧道</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            通过 SSH 跳板机将远程内网端口映射到本地
          </span>
        </div>
        <div className="hosts-toolbar-right">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => openModal(null)}
            disabled={sshHosts.length === 0}
          >
            <Plus size={14} />
            <span>新建隧道</span>
          </button>
        </div>
      </div>

      <div className="table-wrap">
        {tunnels.length === 0 ? (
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
            <Network size={38} strokeWidth={1.3} color="var(--border-strong)" />
            <div>暂无端口转发隧道</div>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>状态</th>
                <th>名称</th>
                <th>跳板机</th>
                <th>转发规则 (本地 → 远程)</th>
                <th>活跃连接</th>
                <th>备注</th>
                <th style={{ textAlign: 'right' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {tunnels.map((t) => {
                const st = tunnelStatuses[t.id];
                const running = st?.running ?? false;
                const hostName = hosts.find((h) => h.id === t.host_id)?.name || '未知主机';
                return (
                  <tr key={t.id}>
                    <td>
                      <span
                        className={`latency-pill ${running ? 'ok' : 'err'}`}
                        style={{ cursor: 'default' }}
                      >
                        {running ? '运行中' : '已停止'}
                      </span>
                    </td>
                    <td style={{ fontWeight: 500 }}>{t.name}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{hostName}</td>
                    <td style={{ fontFamily: 'Consolas, monospace' }}>
                      {t.local_host}:{t.local_port}{' '}
                      <ArrowRight
                        size={12}
                        style={{ verticalAlign: 'middle', color: 'var(--accent-cyan)' }}
                      />{' '}
                      {t.remote_host}:{t.remote_port}
                    </td>
                    <td>{st?.active_connections ?? 0}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{t.remarks || '-'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className={`btn btn-sm ${running ? 'btn-danger' : 'btn-primary'}`}
                          onClick={() => toggleTunnel(t.id)}
                        >
                          {running ? <Square size={12} /> : <Play size={12} />}
                          <span>{running ? '停止' : '启动'}</span>
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => openModal(t)}>
                          <Edit3 size={13} />
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => deleteTunnel(t.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>{editing ? '编辑端口转发隧道' : '新建端口转发隧道'}</span>
              <button className="tab-close" onClick={() => setModalOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label className="form-label">隧道名称</label>
                <input
                  className="input"
                  value={form.name}
                  placeholder="例如：生产库 MySQL 转发"
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">SSH 跳板主机</label>
                <select
                  className="select"
                  value={form.host_id}
                  onChange={(e) => setForm({ ...form, host_id: e.target.value })}
                >
                  {sshHosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.host}:{h.port})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">本地监听地址</label>
                  <input
                    className="input"
                    value={form.local_host}
                    onChange={(e) => setForm({ ...form, local_host: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">本地监听端口</label>
                  <input
                    className="input"
                    type="number"
                    value={form.local_port}
                    onChange={(e) =>
                      setForm({ ...form, local_port: parseInt(e.target.value, 10) || 0 })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">目标远程地址</label>
                  <input
                    className="input"
                    value={form.remote_host}
                    onChange={(e) => setForm({ ...form, remote_host: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">目标远程端口</label>
                  <input
                    className="input"
                    type="number"
                    value={form.remote_port}
                    onChange={(e) =>
                      setForm({ ...form, remote_port: parseInt(e.target.value, 10) || 0 })
                    }
                  />
                </div>
              </div>
              <div className="form-field">
                <label className="form-label">备注</label>
                <input
                  className="input"
                  value={form.remarks || ''}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                />
              </div>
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

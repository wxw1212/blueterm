import { useEffect, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { Activity, FolderOpen, X } from 'lucide-react';
import { api } from '../api/tauri';
import { useAppStore } from '../store/useAppStore';
import type { AuthType, HostConfig, Protocol } from '../types';

export function HostModal() {
  const { hostModal, closeHostModal, saveHost, groups, keys, selectedGroupId, addToast } =
    useAppStore();
  const { open: isOpen, editing, defaultProtocol } = hostModal;

  const [form, setForm] = useState<HostConfig>({
    id: '',
    name: '',
    protocol: 'ssh',
    group_id: null,
    os_type: 'linux',
    host: '',
    port: 22,
    username: 'root',
    auth_type: 'password',
    password: '',
    private_key_path: '',
    private_key_id: '',
    passphrase: '',
    startup_command: '',
    remarks: '',
    last_connected_at: null,
    created_at: '',
  });
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editing) {
      setForm({ ...editing });
    } else {
      const proto: Protocol = defaultProtocol || 'ssh';
      const defaultPort = proto === 'rdp' ? 3389 : proto === 'telnet' ? 23 : 22;
      const defaultGroup =
        selectedGroupId !== 'all' && selectedGroupId !== 'ungrouped' ? selectedGroupId : null;
      setForm({
        id: '',
        name: '',
        protocol: proto,
        group_id: defaultGroup,
        os_type: proto === 'rdp' ? 'windows' : 'linux',
        host: '',
        port: defaultPort,
        username: proto === 'rdp' ? 'Administrator' : 'root',
        auth_type: 'password',
        password: '',
        private_key_path: '',
        private_key_id: keys[0]?.id || '',
        passphrase: '',
        startup_command: '',
        remarks: '',
        last_connected_at: null,
        created_at: '',
      });
    }
  }, [isOpen, editing, defaultProtocol, selectedGroupId, keys]);

  if (!isOpen) return null;

  const handleProtocolChange = (proto: Protocol) => {
    const defaultPort = proto === 'rdp' ? 3389 : proto === 'telnet' ? 23 : 22;
    setForm((prev) => ({
      ...prev,
      protocol: proto,
      port: editing ? prev.port : defaultPort,
      os_type: proto === 'rdp' ? 'windows' : 'linux',
    }));
  };

  const handlePickKeyFile = async () => {
    const selected = await open({
      multiple: false,
      title: '选择 SSH 私钥文件',
    });
    if (selected && typeof selected === 'string') {
      setForm((prev) => ({ ...prev, private_key_path: selected }));
    }
  };

  const handleTest = async () => {
    if (!form.host.trim()) return;
    setTesting(true);
    try {
      const ms = await api.pingHost(form.host.trim(), form.port);
      addToast('success', `TCP 连通成功 (${ms} ms)`);
    } catch (e) {
      addToast('error', `连接测试失败: ${String(e)}`);
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.host.trim()) {
      addToast('error', '请输入主机地址');
      return;
    }
    const payload: HostConfig = {
      ...form,
      host: form.host.trim(),
      name: form.name.trim() || `${form.host.trim()}`,
      password: form.password || null,
      private_key_path: form.private_key_path || null,
      private_key_id: form.private_key_id || null,
      passphrase: form.passphrase || null,
      startup_command: form.startup_command || null,
      remarks: form.remarks || null,
    };
    await saveHost(payload);
    closeHostModal();
  };

  return (
    <div className="modal-backdrop" onClick={closeHostModal}>
      <div className="modal-card" style={{ width: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{editing ? '编辑服务器连接' : '新建服务器连接'}</span>
          <button className="tab-close" onClick={closeHostModal}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">连接协议</label>
              <select
                className="select"
                value={form.protocol}
                onChange={(e) => handleProtocolChange(e.target.value as Protocol)}
              >
                <option value="ssh">SSH</option>
                <option value="rdp">RDP (远程桌面)</option>
                <option value="telnet">Telnet</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">所属分组</label>
              <select
                className="select"
                value={form.group_id || ''}
                onChange={(e) => setForm({ ...form, group_id: e.target.value || null })}
              >
                <option value="">未分组</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">连接名称</label>
              <input
                className="input"
                placeholder="例如：192.168.50.101-呼市热线"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">系统类型</label>
              <select
                className="select"
                value={form.os_type}
                onChange={(e) => setForm({ ...form, os_type: e.target.value })}
              >
                <option value="linux">Linux</option>
                <option value="ubuntu">Ubuntu</option>
                <option value="centos">CentOS</option>
                <option value="debian">Debian</option>
                <option value="windows">Windows</option>
              </select>
            </div>
          </div>

          <div className="form-grid" style={{ gridTemplateColumns: '2fr 1fr' }}>
            <div className="form-field">
              <label className="form-label">主机地址 (IP / 域名)</label>
              <input
                className="input"
                placeholder="192.168.1.100"
                value={form.host}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">端口</label>
              <input
                className="input"
                type="number"
                value={form.port}
                onChange={(e) =>
                  setForm({ ...form, port: parseInt(e.target.value, 10) || 22 })
                }
              />
            </div>
          </div>

          {form.protocol !== 'telnet' && (
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">用户名</label>
                <input
                  className="input"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
              </div>

              {form.protocol === 'ssh' && (
                <div className="form-field">
                  <label className="form-label">认证方式</label>
                  <select
                    className="select"
                    value={form.auth_type}
                    onChange={(e) =>
                      setForm({ ...form, auth_type: e.target.value as AuthType })
                    }
                  >
                    <option value="password">密码认证</option>
                    <option value="private_key">本地私钥文件</option>
                    <option value="key_ref">密钥库引用</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {form.protocol === 'ssh' && form.auth_type === 'password' && (
            <div className="form-field">
              <label className="form-label">密码</label>
              <input
                className="input"
                type="password"
                placeholder="输入登录密码（本地 AES-256 加密存储）"
                value={form.password || ''}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
          )}

          {form.protocol === 'ssh' && form.auth_type === 'private_key' && (
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">私钥文件路径</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    placeholder="C:\Users\...\.ssh\id_ed25519"
                    value={form.private_key_path || ''}
                    onChange={(e) =>
                      setForm({ ...form, private_key_path: e.target.value })
                    }
                  />
                  <button className="btn" onClick={handlePickKeyFile} title="浏览文件">
                    <FolderOpen size={14} />
                  </button>
                </div>
              </div>
              <div className="form-field">
                <label className="form-label">私钥口令 (可选)</label>
                <input
                  className="input"
                  type="password"
                  value={form.passphrase || ''}
                  onChange={(e) => setForm({ ...form, passphrase: e.target.value })}
                />
              </div>
            </div>
          )}

          {form.protocol === 'ssh' && form.auth_type === 'key_ref' && (
            <div className="form-field">
              <label className="form-label">选择密钥库私钥</label>
              <select
                className="select"
                value={form.private_key_id || ''}
                onChange={(e) => setForm({ ...form, private_key_id: e.target.value })}
              >
                <option value="">-- 请选择密钥 --</option>
                {keys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({k.key_type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.protocol === 'ssh' && (
            <div className="form-field">
              <label className="form-label">登录后自动执行命令 (可选)</label>
              <input
                className="input"
                placeholder="例如：cd /opt/app && ls -la"
                value={form.startup_command || ''}
                onChange={(e) => setForm({ ...form, startup_command: e.target.value })}
              />
            </div>
          )}

          <div className="form-field">
            <label className="form-label">备注</label>
            <input
              className="input"
              placeholder="环境说明、用途备注..."
              value={form.remarks || ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button className="btn" onClick={handleTest} disabled={testing}>
            <Activity size={13} />
            <span>{testing ? '测试中...' : '测试连通性'}</span>
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={closeHostModal}>
              取消
            </button>
            <button className="btn btn-primary" onClick={handleSubmit}>
              保存主机
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

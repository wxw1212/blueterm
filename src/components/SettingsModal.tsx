import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { AppSettings } from '../types';

export function SettingsModal() {
  const { settingsOpen, setSettingsOpen, settings, saveSettings } = useAppStore();
  const [form, setForm] = useState<AppSettings>(settings);

  useEffect(() => {
    if (settingsOpen) {
      setForm({ ...settings });
    }
  }, [settingsOpen, settings]);

  if (!settingsOpen) return null;

  const handleSave = async () => {
    await saveSettings(form);
    setSettingsOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>BlueTerm 系统设置</span>
          <button className="tab-close" onClick={() => setSettingsOpen(false)}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-field">
            <label className="form-label">蓝色主题风格</label>
            <select
              className="select"
              value={form.theme}
              onChange={(e) => setForm({ ...form, theme: e.target.value })}
            >
              <option value="light-blue">浅蓝 (Light Blue - 默认)</option>
              <option value="deep-ocean">深海蓝 (Deep Ocean - 默认)</option>
              <option value="cobalt-midnight">钴蓝午夜 (Cobalt Midnight)</option>
              <option value="arctic-slate">极光青蓝 (Arctic Slate)</option>
            </select>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">终端字体大小 (px)</label>
              <input
                className="input"
                type="number"
                min={10}
                max={24}
                value={form.font_size}
                onChange={(e) =>
                  setForm({ ...form, font_size: parseInt(e.target.value, 10) || 14 })
                }
              />
            </div>

            <div className="form-field">
              <label className="form-label">光标样式</label>
              <select
                className="select"
                value={form.cursor_style}
                onChange={(e) => setForm({ ...form, cursor_style: e.target.value })}
              >
                <option value="block">方块 (Block)</option>
                <option value="underline">下划线 (Underline)</option>
                <option value="bar">竖线 (Bar)</option>
              </select>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">终端字体</label>
            <input
              className="input"
              value={form.font_family}
              onChange={(e) => setForm({ ...form, font_family: e.target.value })}
            />
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">本地默认 Shell</label>
              <select
                className="select"
                value={form.local_shell}
                onChange={(e) => setForm({ ...form, local_shell: e.target.value })}
              >
                <option value="powershell.exe">PowerShell</option>
                <option value="pwsh.exe">PowerShell 7 (pwsh)</option>
                <option value="cmd.exe">命令提示符 (CMD)</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">SSH 心跳间隔 (秒, 0 为关闭)</label>
              <input
                className="input"
                type="number"
                min={0}
                value={form.keepalive_secs}
                onChange={(e) =>
                  setForm({ ...form, keepalive_secs: parseInt(e.target.value, 10) || 0 })
                }
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">终端回滚行数</label>
            <input
              className="input"
              type="number"
              min={500}
              max={50000}
              value={form.scrollback}
              onChange={(e) =>
                setForm({ ...form, scrollback: parseInt(e.target.value, 10) || 5000 })
              }
            />
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={() => setSettingsOpen(false)}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}

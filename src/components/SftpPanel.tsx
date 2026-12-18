import { useEffect, useMemo, useState } from 'react';
import { open, save } from '@tauri-apps/plugin-dialog';
import {
  ArrowUp,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  File,
  FilePlus,
  Folder,
  FolderPlus,
  Home,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/tauri';
import { useAppStore } from '../store/useAppStore';
import type { SftpEntry } from '../types';
import { RemoteEditorModal } from './RemoteEditorModal';

interface Props {
  sessionId: string;
}

export function SftpPanel({ sessionId }: Props) {
  const { addToast, transfers } = useAppStore();
  const [currentPath, setCurrentPath] = useState('.');
  const [pathInput, setPathInput] = useState('.');
  const [entries, setEntries] = useState<SftpEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [showHidden, setShowHidden] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    entry: SftpEntry;
  } | null>(null);
  const [editorTarget, setEditorTarget] = useState<string | null>(null);

  const loadDir = async (target: string) => {
    setLoading(true);
    try {
      const res = await api.sftpListDir(sessionId, target);
      setCurrentPath(res.path);
      setPathInput(res.path);
      setEntries(res.entries);
    } catch (e) {
      addToast('error', String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDir('.');
  }, [sessionId]);

  useEffect(() => {
    const closeMenu = () => setCtxMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const visibleEntries = useMemo(() => {
    if (showHidden) return entries;
    return entries.filter((e) => !e.name.startsWith('.'));
  }, [entries, showHidden]);

  const goParent = () => {
    if (currentPath === '/') return;
    const trimmed = currentPath.replace(/\/+$/, '');
    const idx = trimmed.lastIndexOf('/');
    const parent = idx <= 0 ? '/' : trimmed.slice(0, idx);
    loadDir(parent);
  };

  const joinRemote = (name: string) =>
    currentPath === '/' ? `/${name}` : `${currentPath.replace(/\/+$/, '')}/${name}`;

  const handleUpload = async () => {
    const selected = await open({ multiple: true, title: '选择要上传的文件' });
    if (!selected) return;
    const files = Array.isArray(selected) ? selected : [selected];
    for (const localPath of files) {
      const fileName = localPath.split(/[\\/]/).pop() || 'file';
      const remotePath = joinRemote(fileName);
      const transferId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        await api.sftpUpload(sessionId, localPath, remotePath, transferId);
        addToast('success', `上传完成: ${fileName}`);
      } catch (e) {
        addToast('error', `上传失败 (${fileName}): ${String(e)}`);
      }
    }
    loadDir(currentPath);
  };

  const handleDownload = async (entry: SftpEntry) => {
    const target = await save({ defaultPath: entry.name, title: '保存远程文件' });
    if (!target) return;
    const transferId = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await api.sftpDownload(sessionId, entry.path, target, transferId);
      addToast('success', `下载完成: ${entry.name}`);
    } catch (e) {
      addToast('error', `下载失败: ${String(e)}`);
    }
  };

  const handleMkdir = async () => {
    const name = window.prompt('请输入新建文件夹名称:');
    if (!name || !name.trim()) return;
    try {
      await api.sftpMkdir(sessionId, joinRemote(name.trim()));
      loadDir(currentPath);
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleCreateFile = async () => {
    const name = window.prompt('请输入新建文件名:');
    if (!name || !name.trim()) return;
    try {
      await api.sftpCreateFile(sessionId, joinRemote(name.trim()));
      loadDir(currentPath);
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleRename = async (entry: SftpEntry) => {
    const next = window.prompt('请输入新名称:', entry.name);
    if (!next || !next.trim() || next.trim() === entry.name) return;
    const parent = entry.path.slice(0, entry.path.lastIndexOf('/')) || '/';
    const newPath = parent === '/' ? `/${next.trim()}` : `${parent}/${next.trim()}`;
    try {
      await api.sftpRename(sessionId, entry.path, newPath);
      loadDir(currentPath);
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleChmod = async (entry: SftpEntry) => {
    const mode = window.prompt('请输入八进制权限 (例如 755 或 644):', entry.permissions_octal);
    if (!mode || !mode.trim()) return;
    try {
      await api.sftpChmod(sessionId, entry.path, mode.trim());
      addToast('success', `已修改权限为 ${mode.trim()}`);
      loadDir(currentPath);
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleDelete = async (entry: SftpEntry) => {
    const ok = window.confirm(`确定删除 ${entry.name} 吗？`);
    if (!ok) return;
    try {
      await api.sftpDelete(sessionId, entry.path, entry.is_dir);
      loadDir(currentPath);
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const activeTransfers = Object.values(transfers).filter((t) => !t.done);

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} K`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} M`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} G`;
  };

  return (
    <aside className="sftp-panel">
      <div className="sftp-path-bar">
        <input
          className="input"
          style={{ height: 27, fontSize: 12, fontFamily: 'Consolas, monospace' }}
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') loadDir(pathInput);
          }}
        />
        <div className="sftp-toolbar">
          <button className="btn btn-ghost btn-icon" onClick={() => loadDir('.')} title="用户主目录">
            <Home size={13} />
          </button>
          <button className="btn btn-ghost btn-icon" onClick={goParent} title="上级目录">
            <ArrowUp size={13} />
          </button>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => loadDir(currentPath)}
            title="刷新"
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
          </button>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setShowHidden(!showHidden)}
            title={showHidden ? '隐藏 .* 文件' : '显示 .* 文件'}
          >
            {showHidden ? <Eye size={13} /> : <EyeOff size={13} />}
          </button>
          <button className="btn btn-ghost btn-icon" onClick={handleMkdir} title="新建文件夹">
            <FolderPlus size={13} />
          </button>
          <button className="btn btn-ghost btn-icon" onClick={handleCreateFile} title="新建文件">
            <FilePlus size={13} />
          </button>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: 'auto', height: 24 }} onClick={handleUpload}>
            <Upload size={12} />
            <span>上传</span>
          </button>
        </div>
      </div>

      <div className="sftp-list">
        {visibleEntries.map((entry) => {
          const selected = selectedPath === entry.path;
          return (
            <div
              key={entry.path}
              className={`sftp-row ${selected ? 'selected' : ''}`}
              onClick={() => setSelectedPath(entry.path)}
              onDoubleClick={() => {
                if (entry.is_dir) {
                  loadDir(entry.path);
                } else {
                  setEditorTarget(entry.path);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setSelectedPath(entry.path);
                setCtxMenu({ x: e.clientX, y: e.clientY, entry });
              }}
              title={`${entry.path}\n权限: ${entry.permissions} (${entry.permissions_octal})`}
            >
              <div className="sftp-row-name">
                {entry.is_dir ? (
                  <Folder size={14} color={selected ? '#ffffff' : '#38bdf8'} style={{ flexShrink: 0 }} />
                ) : (
                  <File size={14} color={selected ? '#ffffff' : '#8ea8d4'} style={{ flexShrink: 0 }} />
                )}
                <span>{entry.name}</span>
              </div>
              {!entry.is_dir && (
                <span
                  style={{
                    fontSize: 11,
                    color: selected ? '#dbeafe' : 'var(--text-muted)',
                    flexShrink: 0,
                  }}
                >
                  {formatSize(entry.size)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {activeTransfers.length > 0 && (
        <div className="sftp-progress-box">
          {activeTransfers.map((tr) => {
            const pct =
              tr.total_bytes > 0
                ? Math.min(100, Math.round((tr.bytes_done / tr.total_bytes) * 100))
                : 0;
            return (
              <div key={tr.transfer_id} style={{ marginBottom: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>
                    {tr.direction === 'upload' ? '上传' : '下载'}: {tr.file_name}
                  </span>
                  <span>{pct}%</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ctxMenu && (
        <div
          className="context-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {!ctxMenu.entry.is_dir && (
            <>
              <button
                className="context-item"
                onClick={() => {
                  const e = ctxMenu.entry;
                  setCtxMenu(null);
                  setEditorTarget(e.path);
                }}
              >
                <Edit3 size={13} />
                <span>在线编辑</span>
              </button>
              <button
                className="context-item"
                onClick={() => {
                  const e = ctxMenu.entry;
                  setCtxMenu(null);
                  handleDownload(e);
                }}
              >
                <Download size={13} />
                <span>下载到本地</span>
              </button>
            </>
          )}
          <button
            className="context-item"
            onClick={async () => {
              await navigator.clipboard.writeText(ctxMenu.entry.path);
              addToast('info', `已复制路径 ${ctxMenu.entry.path}`);
              setCtxMenu(null);
            }}
          >
            <Copy size={13} />
            <span>复制路径</span>
          </button>
          <button
            className="context-item"
            onClick={() => {
              const e = ctxMenu.entry;
              setCtxMenu(null);
              handleRename(e);
            }}
          >
            <Edit3 size={13} />
            <span>重命名</span>
          </button>
          <button
            className="context-item"
            onClick={() => {
              const e = ctxMenu.entry;
              setCtxMenu(null);
              handleChmod(e);
            }}
          >
            <Shield size={13} />
            <span>修改权限 ({ctxMenu.entry.permissions_octal})</span>
          </button>
          <button
            className="context-item danger"
            onClick={() => {
              const e = ctxMenu.entry;
              setCtxMenu(null);
              handleDelete(e);
            }}
          >
            <Trash2 size={13} />
            <span>删除</span>
          </button>
        </div>
      )}

      {editorTarget && (
        <RemoteEditorModal
          sessionId={sessionId}
          remotePath={editorTarget}
          onClose={() => setEditorTarget(null)}
          onSaved={() => loadDir(currentPath)}
        />
      )}
    </aside>
  );
}

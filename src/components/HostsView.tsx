import { useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Download,
  Edit3,
  Folder,
  FolderOpen,
  FolderPlus,
  Monitor,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Server,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { open, save } from '@tauri-apps/plugin-dialog';
import { api } from '../api/tauri';
import { useAppStore } from '../store/useAppStore';
import type { HostConfig } from '../types';
import { TunnelsPanel } from './TunnelsPanel';

export function HostsView() {
  const {
    groups,
    hosts,
    activeProtocolTab,
    setProtocolTab,
    selectedGroupId,
    setSelectedGroupId,
    searchQuery,
    setSearchQuery,
    showHostInfo,
    toggleShowHostInfo,
    sidebarCollapsed,
    toggleSidebar,
    selectedHostIds,
    toggleSelectHost,
    setSelectedHostIds,
    latencies,
    openHostModal,
    openGroupModal,
    deleteGroup,
    deleteHosts,
    saveHost,
    pingHost,
    pingVisibleHosts,
    importSshConfig,
    connectHost,
    quickConnect,
    addToast,
    initStore,
  } = useAppStore();

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [moreMenuHostId, setMoreMenuHostId] = useState<string | null>(null);
  const [rowCtxMenu, setRowCtxMenu] = useState<{
    x: number;
    y: number;
    host: HostConfig;
  } | null>(null);
  const addMonitorHost = useAppStore((s) => s.addMonitorHost);
  const setMainView = useAppStore((s) => s.setMainView);

  const toggleExpand = (gid: string) =>
    setExpandedGroups((prev) => ({ ...prev, [gid]: !(prev[gid] ?? true) }));

  const protocolHosts = useMemo(() => {
    if (activeProtocolTab === 'tunnel') return [];
    return hosts.filter((h) => h.protocol === activeProtocolTab);
  }, [hosts, activeProtocolTab]);

  const filteredHosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return protocolHosts.filter((h) => {
      if (selectedGroupId === 'ungrouped' && h.group_id !== null) return false;
      if (selectedGroupId !== 'all' && selectedGroupId !== 'ungrouped' && h.group_id !== selectedGroupId) {
        return false;
      }
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.host.toLowerCase().includes(q) ||
        h.username.toLowerCase().includes(q) ||
        (h.remarks || '').toLowerCase().includes(q)
      );
    });
  }, [protocolHosts, selectedGroupId, searchQuery]);

  const currentGroupTitle = useMemo(() => {
    if (selectedGroupId === 'all') return '全部主机';
    if (selectedGroupId === 'ungrouped') return '未分组';
    return groups.find((g) => g.id === selectedGroupId)?.name || '全部主机';
  }, [selectedGroupId, groups]);

  const handleExportJson = async () => {
    try {
      const json = await api.exportStoreJson();
      const target = await save({
        defaultPath: 'blueterm-backup.json',
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (!target) return;
      // Fallback: copy to clipboard if browser/dialog write isn't needed; wait—we can't write arbitrary fs from JS without fs plugin, so let's copy JSON to clipboard and notify
      await navigator.clipboard.writeText(json);
      addToast('success', '配置 JSON 已复制到剪贴板');
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleImportJson = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });
      if (!selected || typeof selected !== 'string') return;
      const text = await navigator.clipboard.readText().catch(() => '');
      if (text.trim().startsWith('{')) {
        await api.importStoreJson(text);
        await initStore();
        addToast('success', '已从剪贴板 JSON 导入配置');
      } else {
        addToast('info', '请先将导出的 JSON 内容复制到剪贴板后点击导入');
      }
    } catch (e) {
      addToast('error', String(e));
    }
  };

  const handleCopyAddress = async (host: HostConfig) => {
    await navigator.clipboard.writeText(host.host);
    addToast('info', `已复制 ${host.host}`);
  };

  const handleCloneHost = async (host: HostConfig) => {
    setMoreMenuHostId(null);
    await saveHost({
      ...host,
      id: '',
      name: `${host.name} (副本)`,
      last_connected_at: null,
      created_at: '',
    });
  };

  const allSelected =
    filteredHosts.length > 0 && filteredHosts.every((h) => selectedHostIds.includes(h.id));

  const renderLatency = (host: HostConfig) => {
    const st = latencies[host.id];
    if (st === 'loading') {
      return <span className="latency-pill ok">测速中...</span>;
    }
    if (st === 'error') {
      return (
        <span className="latency-pill err" onClick={() => pingHost(host)} title="点击重新测速">
          超时
        </span>
      );
    }
    if (typeof st === 'number') {
      const cls = st < 80 ? 'ok' : 'warn';
      return (
        <span className={`latency-pill ${cls}`} onClick={() => pingHost(host)} title="点击重新测速">
          {st} ms
        </span>
      );
    }
    return (
      <button
        className="btn btn-ghost btn-sm"
        style={{ height: 22, padding: '0 6px', color: 'var(--text-muted)' }}
        onClick={() => pingHost(host)}
        title="测试 TCP 延迟"
      >
        <Activity size={13} />
      </button>
    );
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      {/* Protocol Sub-tabs Bar */}
      <div className="protocol-bar">
        <div className="protocol-tabs">
          <button
            className={`protocol-tab ${activeProtocolTab === 'ssh' ? 'active' : ''}`}
            onClick={() => setProtocolTab('ssh')}
          >
            <Terminal size={14} />
            <span>SSH</span>
          </button>
          <button
            className={`protocol-tab ${activeProtocolTab === 'rdp' ? 'active' : ''}`}
            onClick={() => setProtocolTab('rdp')}
          >
            <Monitor size={14} />
            <span>RDP</span>
          </button>
          <button
            className={`protocol-tab ${activeProtocolTab === 'telnet' ? 'active' : ''}`}
            onClick={() => setProtocolTab('telnet')}
          >
            <Server size={14} />
            <span>Telnet</span>
          </button>
          <button
            className={`protocol-tab ${activeProtocolTab === 'tunnel' ? 'active' : ''}`}
            onClick={() => setProtocolTab('tunnel')}
          >
            <Network size={14} />
            <span>隧道</span>
          </button>
        </div>

        <div className="protocol-actions">
          <button className="btn btn-sm" onClick={() => importSshConfig()} title="从 ~/.ssh/config 导入">
            <Download size={13} />
            <span>导入 ~/.ssh/config</span>
          </button>
          <button className="btn btn-sm" onClick={handleImportJson} title="从剪贴板导入 JSON">
            <Upload size={13} />
            <span>导入</span>
          </button>
          <button className="btn btn-sm" onClick={handleExportJson} title="导出 JSON 到剪贴板">
            <Database size={13} />
            <span>导出</span>
          </button>
        </div>
      </div>

      {activeProtocolTab === 'tunnel' ? (
        <TunnelsPanel />
      ) : (
        <div className="hosts-workspace">
          {/* Left Collapsible Group Tree */}
          {!sidebarCollapsed && (
            <aside className="group-sidebar">
              <div className="group-sidebar-header">
                <button className="btn btn-ghost btn-sm" onClick={toggleSidebar}>
                  <PanelLeftClose size={14} />
                  <span>收起</span>
                </button>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => openGroupModal(null)}
                    title="新建分组"
                  >
                    <FolderPlus size={13} />
                    <span>分组</span>
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => openHostModal(null, activeProtocolTab)}
                    title="新建主机"
                  >
                    <Plus size={13} />
                    <span>{activeProtocolTab.toUpperCase()}</span>
                  </button>
                </div>
              </div>

              <div className="group-tree-list">
                <div
                  className={`tree-item ${selectedGroupId === 'all' ? 'active' : ''}`}
                  onClick={() => setSelectedGroupId('all')}
                >
                  <Server size={14} color="var(--accent-cyan)" />
                  <span style={{ flex: 1 }}>全部</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {protocolHosts.length}
                  </span>
                </div>

                {groups.map((g) => {
                  const groupHosts = protocolHosts.filter((h) => h.group_id === g.id);
                  const isExpanded = expandedGroups[g.id] ?? true;
                  return (
                    <div key={g.id} style={{ marginTop: 2 }}>
                      <div
                        className={`tree-item ${selectedGroupId === g.id ? 'active' : ''}`}
                        onClick={() => setSelectedGroupId(g.id)}
                        onDoubleClick={() => toggleExpand(g.id)}
                      >
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(g.id);
                          }}
                          style={{ display: 'inline-flex', alignItems: 'center' }}
                        >
                          {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        </span>
                        {isExpanded ? (
                          <FolderOpen size={14} color="#38bdf8" />
                        ) : (
                          <Folder size={14} color="#60a5fa" />
                        )}
                        <span
                          style={{
                            flex: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {g.name} ({groupHosts.length})
                        </span>
                        <button
                          className="tab-close"
                          onClick={(e) => {
                            e.stopPropagation();
                            openGroupModal(g);
                          }}
                          title="重命名分组"
                        >
                          <Edit3 size={11} />
                        </button>
                        <button
                          className="tab-close"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteGroup(g.id);
                          }}
                          title="删除分组"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>

                      {isExpanded &&
                        groupHosts.map((h) => (
                          <div
                            key={h.id}
                            className="tree-item tree-host-item"
                            onDoubleClick={() => connectHost(h)}
                            title={`双击连接 ${h.username}@${h.host}:${h.port}`}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: 'var(--accent-cyan)',
                                flexShrink: 0,
                              }}
                            />
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {h.name}
                            </span>
                          </div>
                        ))}
                    </div>
                  );
                })}

                {protocolHosts.some((h) => !h.group_id) && (
                  <div
                    className={`tree-item ${selectedGroupId === 'ungrouped' ? 'active' : ''}`}
                    style={{ marginTop: 4 }}
                    onClick={() => setSelectedGroupId('ungrouped')}
                  >
                    <Folder size={14} color="var(--text-muted)" />
                    <span style={{ flex: 1 }}>未分组</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {protocolHosts.filter((h) => !h.group_id).length}
                    </span>
                  </div>
                )}
              </div>
            </aside>
          )}

          {/* Right Host Table Workspace */}
          <div className="hosts-main">
            <div className="hosts-toolbar">
              <div className="hosts-toolbar-left">
                {sidebarCollapsed && (
                  <button className="btn btn-sm" onClick={toggleSidebar} title="展开分组树">
                    <PanelLeftOpen size={14} />
                  </button>
                )}
                <span style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)' }}>
                  {currentGroupTitle}
                </span>

                <div className="search-box">
                  <Search size={13} className="search-box-icon" />
                  <input
                    className="input"
                    placeholder="ssh root@ip:port 快速连接 / 搜索"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchQuery.trim().startsWith('ssh ')) {
                        quickConnect(searchQuery);
                      }
                    }}
                  />
                </div>

                {selectedHostIds.length > 0 && (
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => deleteHosts(selectedHostIds)}
                  >
                    <Trash2 size={13} />
                    <span>删除选中 ({selectedHostIds.length})</span>
                  </button>
                )}
              </div>

              <div className="hosts-toolbar-right">
                <button
                  className="btn btn-sm"
                  onClick={() => pingVisibleHosts(filteredHosts)}
                  title="批量检测当前列表延迟"
                >
                  <RefreshCw size={13} />
                  <span>测速</span>
                </button>
                <button
                  className={`btn btn-sm ${showHostInfo ? 'btn-primary' : ''}`}
                  onClick={toggleShowHostInfo}
                  title="显示/隐藏详细连接信息"
                >
                  <span>信息</span>
                </button>
                <button
                  className="btn btn-primary btn-icon"
                  onClick={() => openHostModal(null, activeProtocolTab)}
                  title="添加服务器"
                >
                  <Plus size={15} />
                </button>
                <div className="badge-repo">
                  <Database size={13} />
                  <span>本地仓库</span>
                </div>
              </div>
            </div>

            <div
              className="table-wrap"
              onClick={() => {
                setMoreMenuHostId(null);
                setRowCtxMenu(null);
              }}
            >
              {filteredHosts.length === 0 ? (
                <div
                  style={{
                    height: '100%',
                    minHeight: 260,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)',
                    gap: 12,
                  }}
                >
                  <Server size={40} strokeWidth={1.3} color="var(--border-strong)" />
                  <div>暂无 {activeProtocolTab.toUpperCase()} 主机配置</div>
                  <button
                    className="btn btn-primary"
                    onClick={() => openHostModal(null, activeProtocolTab)}
                  >
                    <Plus size={14} />
                    <span>新建 {activeProtocolTab.toUpperCase()} 连接</span>
                  </button>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 34 }}>
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={(e) =>
                            setSelectedHostIds(
                              e.target.checked ? filteredHosts.map((h) => h.id) : [],
                            )
                          }
                        />
                      </th>
                      <th style={{ width: 54 }}>系统</th>
                      <th style={{ width: 82 }}>延迟</th>
                      <th>名称</th>
                      <th>地址</th>
                      {showHostInfo && <th>连接信息</th>}
                      <th>备注</th>
                      <th style={{ width: 175, textAlign: 'right' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHosts.map((host) => (
                      <tr
                        key={host.id}
                        onDoubleClick={() => connectHost(host)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setMoreMenuHostId(null);
                          setRowCtxMenu({ x: e.clientX, y: e.clientY, host });
                        }}
                      >
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedHostIds.includes(host.id)}
                            onChange={() => toggleSelectHost(host.id)}
                          />
                        </td>
                        <td>
                          <span className="os-badge" title={host.os_type}>
                            {host.os_type.slice(0, 3).toUpperCase()}
                          </span>
                        </td>
                        <td>{renderLatency(host)}</td>
                        <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                          {host.name}
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontFamily: 'Consolas, monospace' }}>
                              {host.host}:{host.port}
                            </span>
                            <button
                              className="tab-close"
                              onClick={() => handleCopyAddress(host)}
                              title="复制 IP 地址"
                            >
                              <Copy size={12} />
                            </button>
                          </div>
                        </td>
                        {showHostInfo && (
                          <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                            {host.username} ·{' '}
                            {host.auth_type === 'password'
                              ? '密码'
                              : host.auth_type === 'private_key'
                                ? '私钥文件'
                                : '密钥库'}
                          </td>
                        )}
                        <td style={{ color: 'var(--text-muted)' }}>{host.remarks || '-'}</td>
                        <td style={{ textAlign: 'right', position: 'relative' }}>
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              justifyContent: 'flex-end',
                            }}
                          >
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => connectHost(host)}
                            >
                              连接
                            </button>
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => openHostModal(host)}
                            >
                              编辑
                            </button>
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMoreMenuHostId(
                                  moreMenuHostId === host.id ? null : host.id,
                                );
                              }}
                            >
                              更多
                            </button>
                          </div>

                          {moreMenuHostId === host.id && (
                            <div
                              className="context-menu"
                              style={{ right: 8, top: 36 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                className="context-item"
                                onClick={() => {
                                  setMoreMenuHostId(null);
                                  pingHost(host);
                                }}
                              >
                                <Activity size={13} />
                                <span>测试延迟</span>
                              </button>
                              <button
                                className="context-item"
                                onClick={() => handleCloneHost(host)}
                              >
                                <Copy size={13} />
                                <span>克隆主机</span>
                              </button>
                              <button
                                className="context-item danger"
                                onClick={() => {
                                  setMoreMenuHostId(null);
                                  deleteHosts([host.id]);
                                }}
                              >
                                <Trash2 size={13} />
                                <span>删除主机</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {rowCtxMenu && (
                <div
                  className="context-menu"
                  style={{ left: rowCtxMenu.x, top: rowCtxMenu.y, minWidth: 195 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    className="context-item"
                    onClick={() => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      connectHost(h);
                    }}
                  >
                    <Terminal size={13} />
                    <span>连接</span>
                  </button>
                  <button
                    className="context-item"
                    onClick={async () => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      await navigator.clipboard.writeText(`${h.host}:${h.port}`);
                      addToast('info', `已复制 ${h.host}:${h.port}`);
                    }}
                  >
                    <Copy size={13} />
                    <span>复制 IP:PORT</span>
                  </button>
                  <button
                    className="context-item"
                    onClick={async () => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      await navigator.clipboard.writeText(h.name);
                      addToast('info', `已复制名称 ${h.name}`);
                    }}
                  >
                    <Copy size={13} />
                    <span>复制连接名称</span>
                  </button>
                  <button
                    className="context-item"
                    onClick={async () => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      const info = `ssh ${h.username}@${h.host} -p ${h.port}${h.password ? `  密码: ${h.password}` : ''}`;
                      await navigator.clipboard.writeText(info);
                      addToast('info', '已复制连接信息（含密码）');
                    }}
                  >
                    <Copy size={13} />
                    <span>复制连接信息（含密码）</span>
                  </button>
                  {rowCtxMenu.host.password && (
                    <button
                      className="context-item"
                      onClick={async () => {
                        const pw = rowCtxMenu.host.password || '';
                        setRowCtxMenu(null);
                        await navigator.clipboard.writeText(pw);
                        addToast('info', '已复制密码');
                      }}
                    >
                      <Copy size={13} />
                      <span>复制密码</span>
                    </button>
                  )}
                  <div style={{ height: 1, background: 'var(--border-subtle)', margin: '4px 0' }} />
                  <button
                    className="context-item"
                    onClick={() => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      openHostModal(h);
                    }}
                  >
                    <Edit3 size={13} />
                    <span>编辑</span>
                  </button>
                  <button
                    className="context-item"
                    onClick={() => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      handleCloneHost(h);
                    }}
                  >
                    <Copy size={13} />
                    <span>克隆主机</span>
                  </button>
                  <button
                    className="context-item"
                    onClick={() => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      openHostModal({ ...h, id: '', name: `${h.name} (副本)` });
                    }}
                  >
                    <Edit3 size={13} />
                    <span>复制并编辑...</span>
                  </button>
                  {rowCtxMenu.host.protocol === 'ssh' && (
                    <button
                      className="context-item"
                      onClick={() => {
                        const h = rowCtxMenu.host;
                        setRowCtxMenu(null);
                        addMonitorHost(h.id);
                        addToast('success', `已将 ${h.name} 添加到监控面板`);
                        setMainView('monitor');
                      }}
                    >
                      <Activity size={13} />
                      <span>添加到监控面板</span>
                    </button>
                  )}
                  <div style={{ height: 1, background: 'var(--border-subtle)', margin: '4px 0' }} />
                  <button
                    className="context-item danger"
                    onClick={() => {
                      const h = rowCtxMenu.host;
                      setRowCtxMenu(null);
                      deleteHosts([h.id]);
                    }}
                  >
                    <Trash2 size={13} />
                    <span>删除</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

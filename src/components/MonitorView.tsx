import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  MemoryStick,
  Pause,
  Play,
  Plus,
  Search,
  TerminalSquare,
  Trash2,
  Wifi,
} from 'lucide-react';
import { api } from '../api/tauri';
import { useAppStore } from '../store/useAppStore';
import type { HostConfig, ServerMetrics } from '../types';

interface MetricSample {
  ts: string;
  cpu: number;
  memPct: number;
  rxKb: number;
  txKb: number;
}

interface HostMonitorState {
  sessionId?: string;
  metrics?: ServerMetrics;
  history: MetricSample[];
  error?: string;
  updatedAt?: string;
}

function Sparkline({
  values,
  color,
  max = 100,
  secondary,
  secondaryColor,
}: {
  values: number[];
  color: string;
  max?: number;
  secondary?: number[];
  secondaryColor?: string;
}) {
  const w = 260;
  const h = 68;
  const pad = 4;

  const buildPath = (arr: number[], peak: number) => {
    if (arr.length === 0) return '';
    const step = arr.length > 1 ? (w - pad * 2) / (arr.length - 1) : 0;
    return arr
      .map((v, i) => {
        const x = pad + i * step;
        const y = h - pad - (Math.min(peak, Math.max(0, v)) / peak) * (h - pad * 2);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const peak = Math.max(max, ...values, ...(secondary || []), 1);
  const path1 = buildPath(values, peak);
  const path2 = secondary && secondary.length > 0 ? buildPath(secondary, peak) : '';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 68, display: 'block' }}>
      <line x1={0} y1={h * 0.25} x2={w} y2={h * 0.25} stroke="var(--border-subtle)" strokeDasharray="3 3" />
      <line x1={0} y1={h * 0.5} x2={w} y2={h * 0.5} stroke="var(--border-subtle)" strokeDasharray="3 3" />
      <line x1={0} y1={h * 0.75} x2={w} y2={h * 0.75} stroke="var(--border-subtle)" strokeDasharray="3 3" />
      {path1 && <path d={path1} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />}
      {path2 && secondaryColor && (
        <path d={path2} fill="none" stroke={secondaryColor} strokeWidth={1.6} strokeLinejoin="round" />
      )}
    </svg>
  );
}

export function MonitorView() {
  const {
    hosts,
    monitoredHostIds,
    addMonitorHost,
    removeMonitorHost,
    connectHost,
  } = useAppStore();

  const sshHosts = useMemo(() => hosts.filter((h) => h.protocol === 'ssh'), [hosts]);
  const monitoredHosts = useMemo(
    () => sshHosts.filter((h) => monitoredHostIds.includes(h.id)),
    [sshHosts, monitoredHostIds],
  );
  const availableToAdd = useMemo(
    () => sshHosts.filter((h) => !monitoredHostIds.includes(h.id)),
    [sshHosts, monitoredHostIds],
  );

  const [running, setRunning] = useState(true);
  const [intervalSec, setIntervalSec] = useState(5);
  const [search, setSearch] = useState('');
  const [addHostId, setAddHostId] = useState('');
  const [states, setStates] = useState<Record<string, HostMonitorState>>({});
  const sessionsRef = useRef<Record<string, string>>({});

  const visibleHosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return monitoredHosts;
    return monitoredHosts.filter(
      (h) => h.name.toLowerCase().includes(q) || h.host.toLowerCase().includes(q),
    );
  }, [monitoredHosts, search]);

  useEffect(() => {
    if (!running || monitoredHosts.length === 0) return;
    let cancelled = false;

    const pollHost = async (host: HostConfig) => {
      try {
        let sid = sessionsRef.current[host.id];
        if (!sid) {
          const [newSid] = await api.connectSshHost(host.id, 80, 24);
          if (cancelled) {
            await api.disconnectSshSession(newSid).catch(() => {});
            return;
          }
          sid = newSid;
          sessionsRef.current[host.id] = sid;
        }
        const m = await api.getServerMetrics(sid);
        if (cancelled) return;
        const memPct = m.mem_total_mb > 0 ? Math.round((m.mem_used_mb / m.mem_total_mb) * 100) : 0;
        const nowStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });

        setStates((prev) => {
          const cur = prev[host.id] || { history: [] };
          const prevLast = cur.metrics;
          const rxRate =
            prevLast && m.net_rx_kb >= prevLast.net_rx_kb
              ? (m.net_rx_kb - prevLast.net_rx_kb) / intervalSec
              : 0;
          const txRate =
            prevLast && m.net_tx_kb >= prevLast.net_tx_kb
              ? (m.net_tx_kb - prevLast.net_tx_kb) / intervalSec
              : 0;

          const nextHist = [
            ...cur.history,
            {
              ts: nowStr,
              cpu: m.cpu_percent,
              memPct,
              rxKb: Number(rxRate.toFixed(1)),
              txKb: Number(txRate.toFixed(1)),
            },
          ].slice(-24);

          return {
            ...prev,
            [host.id]: {
              sessionId: sid,
              metrics: m,
              history: nextHist,
              error: undefined,
              updatedAt: nowStr,
            },
          };
        });
      } catch (e) {
        if (cancelled) return;
        delete sessionsRef.current[host.id];
        setStates((prev) => ({
          ...prev,
          [host.id]: {
            ...(prev[host.id] || { history: [] }),
            error: String(e),
          },
        }));
      }
    };

    const pollAll = () => {
      monitoredHosts.forEach((h) => {
        pollHost(h);
      });
    };

    pollAll();
    const timer = setInterval(pollAll, intervalSec * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [running, intervalSec, monitoredHosts]);

  // Cleanup SSH sessions when leaving MonitorView
  useEffect(() => {
    return () => {
      Object.values(sessionsRef.current).forEach((sid) => {
        api.disconnectSshSession(sid).catch(() => {});
      });
      sessionsRef.current = {};
    };
  }, []);

  const handleAdd = () => {
    const target = addHostId || availableToAdd[0]?.id;
    if (target) {
      addMonitorHost(target);
      setAddHostId('');
    }
  };

  return (
    <div className="hosts-main" style={{ flex: 1 }}>
      <div className="hosts-toolbar">
        <div className="hosts-toolbar-left">
          <Activity size={16} color="var(--accent-cyan)" />
          <span style={{ fontWeight: 600, fontSize: 13.5 }}>服务器监控面板</span>

          <div className="search-box" style={{ width: 220 }}>
            <Search size={13} className="search-box-icon" />
            <input
              className="input"
              placeholder="搜索监控主机..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {availableToAdd.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <select
                className="select"
                style={{ height: 29, maxWidth: 190 }}
                value={addHostId || availableToAdd[0]?.id || ''}
                onChange={(e) => setAddHostId(e.target.value)}
              >
                {availableToAdd.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.host})
                  </option>
                ))}
              </select>
              <button className="btn btn-primary btn-sm" onClick={handleAdd}>
                <Plus size={13} />
                <span>添加主机</span>
              </button>
            </div>
          )}
        </div>

        <div className="hosts-toolbar-right">
          <select
            className="select"
            style={{ height: 29 }}
            value={intervalSec}
            onChange={(e) => setIntervalSec(parseInt(e.target.value, 10) || 5)}
          >
            <option value={3}>每 3 秒</option>
            <option value={5}>每 5 秒</option>
            <option value={10}>每 10 秒</option>
          </select>

          <button
            className={`btn btn-sm ${running ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => setRunning(!running)}
          >
            {running ? <Pause size={13} /> : <Play size={13} />}
            <span>{running ? '停止监控' : '开始监控'}</span>
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {visibleHosts.length === 0 ? (
          <div
            style={{
              height: 280,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              gap: 10,
            }}
          >
            <Activity size={40} strokeWidth={1.3} color="var(--border-strong)" />
            <div>暂无监控主机，请在上方选择主机添加，或在主机列表右键「添加到监控面板」</div>
          </div>
        ) : (
          visibleHosts.map((host) => {
            const st = states[host.id];
            const m = st?.metrics;
            const hist = st?.history || [];
            const lastSample = hist[hist.length - 1];
            const memPct = m && m.mem_total_mb > 0 ? Math.round((m.mem_used_mb / m.mem_total_mb) * 100) : 0;
            const diskPct = m && m.disk_total_gb > 0 ? Math.round((m.disk_used_gb / m.disk_total_gb) * 100) : 0;

            return (
              <div
                key={host.id}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  padding: 14,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="os-badge">{host.os_type.slice(0, 3).toUpperCase()}</span>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{host.name}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Consolas, monospace' }}>
                      {host.host}:{host.port}
                    </span>
                    <span className={`latency-pill ${st?.error ? 'err' : 'ok'}`} style={{ cursor: 'default' }}>
                      {st?.error ? '采集失败' : running ? '监控中' : '已暂停'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {st?.updatedAt && (
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        最近更新 {st.updatedAt}
                      </span>
                    )}
                    <button
                      className="btn btn-sm"
                      onClick={() => connectHost(host)}
                      title="打开 SSH 终端"
                    >
                      <TerminalSquare size={13} />
                      <span>终端</span>
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => removeMonitorHost(host.id)}
                      title="从监控面板移除"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {st?.error && (
                  <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 10 }}>
                    {st.error}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  {/* CPU */}
                  <div className="metric-card" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 500 }}>
                        <Cpu size={14} color="var(--accent-cyan)" /> CPU
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 15 }}>
                        {m ? `${m.cpu_percent.toFixed(1)}%` : '--'}
                      </span>
                    </div>
                    <Sparkline values={hist.map((x) => x.cpu)} color="#16a34a" max={100} />
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      负载: {m?.load_avg || '-'}
                    </div>
                  </div>

                  {/* Memory */}
                  <div className="metric-card" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 500 }}>
                        <MemoryStick size={14} color="var(--accent-cyan)" /> 内存
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 15 }}>{m ? `${memPct}%` : '--'}</span>
                    </div>
                    <Sparkline values={hist.map((x) => x.memPct)} color="#2563eb" max={100} />
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      {m ? `${(m.mem_used_mb / 1024).toFixed(1)} / ${(m.mem_total_mb / 1024).toFixed(1)} GiB` : '-'}
                    </div>
                  </div>

                  {/* Network */}
                  <div className="metric-card" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 500 }}>
                        <Wifi size={14} color="var(--accent-cyan)" /> 网络收发
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 600 }}>
                        ↓ {lastSample?.rxKb ?? 0} K/s · ↑ {lastSample?.txKb ?? 0} K/s
                      </span>
                    </div>
                    <Sparkline
                      values={hist.map((x) => x.rxKb)}
                      color="#16a34a"
                      secondary={hist.map((x) => x.txKb)}
                      secondaryColor="#2563eb"
                      max={10}
                    />
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      系统: {m?.os_name || '-'}
                    </div>
                  </div>
                </div>

                {/* Disk bar */}
                <div
                  style={{
                    marginTop: 10,
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, minWidth: 80 }}>
                    <HardDrive size={13} color="var(--accent-cyan)" /> 根分区 /
                  </span>
                  <div className="progress-track" style={{ flex: 1, marginTop: 0, height: 6 }}>
                    <div className="progress-fill" style={{ width: `${diskPct}%` }} />
                  </div>
                  <span style={{ fontSize: 12, fontWeight: 600, minWidth: 130, textAlign: 'right' }}>
                    {m ? `${diskPct}% (${m.disk_used_gb} / ${m.disk_total_gb} GB)` : '--'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

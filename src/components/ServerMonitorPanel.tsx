import { useEffect, useState } from 'react';
import { Activity, Cpu, HardDrive, MemoryStick, RefreshCw, X } from 'lucide-react';
import { api } from '../api/tauri';
import type { ServerMetrics } from '../types';

interface Props {
  sessionId: string;
  onClose: () => void;
}

export function ServerMonitorPanel({ sessionId, onClose }: Props) {
  const [metrics, setMetrics] = useState<ServerMetrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchNow = async () => {
    try {
      const m = await api.getServerMetrics(sessionId);
      setMetrics(m);
      setErr(null);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNow();
    const timer = setInterval(fetchNow, 3000);
    return () => clearInterval(timer);
  }, [sessionId]);

  const memPct =
    metrics && metrics.mem_total_mb > 0
      ? Math.round((metrics.mem_used_mb / metrics.mem_total_mb) * 100)
      : 0;
  const diskPct =
    metrics && metrics.disk_total_gb > 0
      ? Math.round((metrics.disk_used_gb / metrics.disk_total_gb) * 100)
      : 0;

  return (
    <aside className="right-drawer">
      <div className="drawer-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Activity size={13} color="var(--accent-cyan)" />
          系统资源监控
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className="tab-close" onClick={fetchNow} title="立即刷新">
            <RefreshCw size={12} />
          </button>
          <button className="tab-close" onClick={onClose} title="关闭面板">
            <X size={13} />
          </button>
        </div>
      </div>

      <div style={{ padding: 10 }}>
        {loading && !metrics && (
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>正在采集服务器指标...</div>
        )}
        {err && (
          <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8 }}>{err}</div>
        )}
        {metrics && (
          <>
            <div className="metric-card">
              <div style={{ fontWeight: 600, color: 'var(--accent-cyan)', marginBottom: 4 }}>
                {metrics.hostname}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {metrics.os_name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                内核: {metrics.kernel}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                运行时间: {metrics.uptime}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                负载: {metrics.load_avg}
              </div>
            </div>

            <div className="metric-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Cpu size={13} color="var(--accent-cyan)" /> CPU 使用率
                </span>
                <span style={{ fontWeight: 600 }}>{metrics.cpu_percent.toFixed(1)}%</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.min(100, metrics.cpu_percent)}%` }}
                />
              </div>
            </div>

            <div className="metric-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MemoryStick size={13} color="var(--accent-cyan)" /> 内存
                </span>
                <span style={{ fontWeight: 600 }}>
                  {metrics.mem_used_mb} / {metrics.mem_total_mb} MB ({memPct}%)
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${memPct}%` }} />
              </div>
            </div>

            <div className="metric-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <HardDrive size={13} color="var(--accent-cyan)" /> 根分区磁盘
                </span>
                <span style={{ fontWeight: 600 }}>
                  {metrics.disk_used_gb} / {metrics.disk_total_gb} GB ({diskPct}%)
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${diskPct}%` }} />
              </div>
            </div>

            <div className="metric-card" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              <div>累计入站流量: {(metrics.net_rx_kb / 1024).toFixed(1)} MB</div>
              <div style={{ marginTop: 3 }}>
                累计出站流量: {(metrics.net_tx_kb / 1024).toFixed(1)} MB
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

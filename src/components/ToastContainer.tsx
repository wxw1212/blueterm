import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast-item ${t.type}`}>
          {t.type === 'success' && <CheckCircle2 size={15} color="#38bdf8" />}
          {t.type === 'error' && <AlertCircle size={15} color="#f87171" />}
          {t.type === 'info' && <Info size={15} color="#60a5fa" />}
          <span style={{ flex: 1 }}>{t.message}</span>
          <button
            className="tab-close"
            onClick={() => removeToast(t.id)}
            title="关闭"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}

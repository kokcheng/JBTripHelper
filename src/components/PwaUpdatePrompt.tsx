import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.warn('Service worker registration skipped:', error);
    },
  });

  if (!needRefresh) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md rounded-2xl p-4 shadow-lg md:bottom-6"
      style={{
        backgroundColor: 'var(--surface)',
        border: '1px solid var(--brand)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm font-semibold">New version ready</p>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Reload to get the latest JB Trip Helper updates and refreshed offline cache.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Dismiss update notification"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="app-btn-primary flex-1 text-sm"
          onClick={() => void updateServiceWorker(true)}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Reload now
        </button>
        <button
          type="button"
          className="app-btn-secondary text-sm"
          onClick={() => setNeedRefresh(false)}
        >
          Later
        </button>
      </div>
    </aside>
  );
}

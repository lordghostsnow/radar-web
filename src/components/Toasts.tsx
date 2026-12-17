import { useStore } from '../data/store'

export function Toasts() {
  const { toasts, dismissToast } = useStore()
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`rise pointer-events-auto flex min-h-11 w-full max-w-md items-center gap-3 rounded-xl border px-4 py-2 text-sm shadow-lg ${t.tone === 'error' ? 'border-danger-line bg-danger-bg text-ink' : 'border-line-2 bg-panel text-ink'}`}
        >
          <span className="flex-1">{t.text}</span>
          {t.undo && (
            <button
              type="button"
              className="min-h-9 rounded-lg px-2 font-semibold text-primary"
              onClick={() => {
                t.undo?.()
                dismissToast(t.id)
              }}
            >
              Undo
            </button>
          )}
          <button type="button" aria-label="Dismiss" className="min-h-9 px-1 text-muted" onClick={() => dismissToast(t.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

import { useEffect, useRef, type ReactNode } from 'react'
import type { Post } from '../types'

// Stroke icons, decorative unless labelled by their button.
const I = ({ d, size = 20 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
)
export const Icon = {
  today: <I d={<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>} />,
  inbox: <I d={<><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" /></>} />,
  pipeline: <I d={<><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></>} />,
  config: <I d={<><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>} />,
  sun: <I d={<><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>} size={18} />,
  moon: <I d={<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />} size={18} />,
  back: <I d={<path d="M15 18l-6-6 6-6" />} />,
  external: <I d={<><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>} size={18} />,
  mail: <I d={<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>} size={18} />,
  copy: <I d={<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>} size={18} />,
  keep: <I d={<path d="M5 12l4.5 4.5L19 7" />} size={18} />,
  archive: <I d={<><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10h14V9M10 13h4" /></>} size={18} />,
  close: <I d={<path d="M6 6l12 12M18 6L6 18" />} />,
  refresh: <I d={<><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>} size={18} />,
  alert: <I d={<><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v5M12 18h0" /></>} size={20} />,
  share: <I d={<><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" /></>} size={18} />,
}

export function scoreTone(score: number): string {
  if (score >= 80) return 'var(--good)'
  if (score >= 60) return 'var(--warn)'
  if (score > 0) return 'var(--info)'
  return 'var(--ring-empty)'
}

export function ScoreRing({ score, size = 44, stroke = 4 }: { score: number; size?: number; stroke?: number }) {
  const r = 18
  const c = 2 * Math.PI * r
  const label = score > 0 ? String(score) : '–'
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" role="img" aria-label={score > 0 ? `Match score ${score} out of 100` : 'Not scored yet'} className="flex-none">
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
      <circle cx="22" cy="22" r={r} fill="none" stroke={scoreTone(score)} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${((c * score) / 100).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 22 22)" />
      <text x="22" y="26.5" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-mono)" fontSize="12">
        {label}
      </text>
    </svg>
  )
}

export function Button({
  children, onClick, variant = 'ghost', className = '', type = 'button', disabled, title, ariaLabel, ariaKeyshortcuts,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'soft' | 'ghost' | 'danger'
  className?: string
  type?: 'button' | 'submit'
  disabled?: boolean
  title?: string
  ariaLabel?: string
  ariaKeyshortcuts?: string
}) {
  const v = {
    primary: 'bg-primary text-on-primary border-transparent font-semibold',
    soft: 'bg-panel-2 text-ink border-line-2',
    ghost: 'bg-transparent text-ink-2 border-line-2',
    danger: 'bg-danger-bg text-danger border-danger-line font-semibold',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-keyshortcuts={ariaKeyshortcuts}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border px-4 text-[15px] transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}
    >
      {children}
    </button>
  )
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={!!active}
      onClick={onClick}
      className={`min-h-9 flex-none rounded-full border px-3 text-[13px] ${active ? 'border-primary bg-panel-2 text-ink' : 'border-line-2 bg-transparent text-ink-2'}`}
    >
      {children}
    </button>
  )
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-line-2 bg-panel-2 px-2.5 py-0.5 text-xs text-ink-2">{children}</span>
}

export function postMeta(p: Post): string {
  return [p.author_name || (p.source === 'share' ? 'Shared from your phone' : 'Unknown author'), p.author_headline.split('·').pop()?.trim()].filter(Boolean).join(' · ')
}

/** A dialog that takes over the screen on phones and floats on desktop. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-center bg-black/50 lg:items-center lg:p-8" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="rise flex w-full flex-col overflow-hidden bg-bg outline-none lg:max-h-[90vh] lg:max-w-3xl lg:rounded-2xl lg:border lg:border-line-2"
      >
        {children}
      </div>
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" aria-label={label} className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-line-2 border-t-primary" />
  )
}

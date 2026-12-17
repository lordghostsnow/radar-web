import { useEffect, useState } from 'react'
import { useStore } from '../data/store'
import { postTitle } from '../lib/mapping'
import { ago, daysSince } from '../lib/time'
import { STATUSES, STATUS_LABEL, type Post, type ScoreDetail, type Status } from '../types'
import { Button, Icon, ScoreRing, Tag, postMeta } from './ui'

export function PostRow({ post, selected, onSelect }: { post: Post; selected?: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      data-post-id={post.post_id}
      className={`flex w-full items-start gap-3.5 border-b border-line border-l-[3px] px-4 py-3.5 text-left ${selected ? 'border-l-primary bg-panel' : 'border-l-transparent bg-transparent hover:bg-panel/60'}`}
    >
      <ScoreRing score={post.score} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex justify-between gap-2 text-xs text-muted">
          <span className="truncate">{postMeta(post)}</span>
          <span className="flex-none">{ago(post.captured_at)}</span>
        </span>
        <span className="title-font font-semibold leading-snug text-ink">{postTitle(post)}</span>
        <span className="flex flex-wrap gap-x-1.5 text-xs text-ink-2">
          {post.city && <span>{post.city}</span>}
          {post.lang && <span>· {post.lang.toUpperCase()}</span>}
          {post.source === 'share' && <span className="text-warn">Shared from phone</span>}
          {post.source === 'search' && <span>· search</span>}
          {post.contact_email && <span className="text-good">· email</span>}
        </span>
      </span>
    </button>
  )
}

const DETAIL_LABEL: Record<keyof ScoreDetail, string> = {
  hiring: 'Hiring signal',
  skills: 'Your skills',
  city: 'City',
  fresh: 'Freshness',
  email: 'Contact email',
}

function ScoreBreakdown({ post }: { post: Post }) {
  const { config } = useStore()
  const keys = Object.keys(DETAIL_LABEL) as (keyof ScoreDetail)[]
  const hasAny = keys.some((k) => post.score_detail[k] != null)
  if (!hasAny) return null
  return (
    <details className="rounded-xl border border-line bg-panel p-4" data-testid="why-score">
      <summary className="min-h-6 cursor-pointer text-sm font-semibold">Why this score?</summary>
      <div className="mt-3 flex flex-col gap-2">
        {keys.map((k) => {
          const got = post.score_detail[k] ?? 0
          const max = config.weights[k] || 1
          return (
            <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
              <span className="text-ink-2">{DETAIL_LABEL[k]}</span>
              <span className="h-2 rounded bg-line">
                <span className="block h-2 rounded bg-primary" style={{ width: `${Math.min(100, (got / max) * 100)}%` }} />
              </span>
              <span className="text-right font-mono text-xs text-muted">
                {got}/{max}
              </span>
            </div>
          )
        })}
      </div>
    </details>
  )
}

function mailtoHref(post: Post, name: string): string {
  const subject = `Candidature : ${postTitle(post).replace(/[\n\r]/g, ' ').slice(0, 80)}`
  const body = `Bonjour,\n\nSuite à votre publication sur LinkedIn, je vous adresse ma candidature.\nVous trouverez mon CV en pièce jointe.\n\nBien cordialement,${name.trim() ? `\n${name.trim()}` : ''}`
  return `mailto:${post.contact_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export function PostDetail({ post, onAction, onBack }: { post: Post; onAction?: (s: Status) => void; onBack?: () => void }) {
  const { setStatus, setNotes, toast, settings } = useStore()
  const [notes, setLocalNotes] = useState(post.notes)
  useEffect(() => setLocalNotes(post.notes), [post.post_id, post.notes])

  const act = (s: Status) => {
    if (onAction) onAction(s)
    else void setStatus(post.post_id, s)
  }
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(post.contact_email)
      toast({ text: 'Email copied', tone: 'ok' })
    } catch {
      toast({ text: `Copy it by hand: ${post.contact_email}`, tone: 'error' })
    }
  }
  const followUp = post.status === 'applied' && daysSince(post.status_at) >= 7

  return (
    <article className="flex flex-col gap-5" aria-label={postTitle(post)} data-testid="post-detail">
      {onBack && (
        <button type="button" onClick={onBack} className="-ml-2 inline-flex min-h-11 items-center gap-1 self-start px-2 text-ink-2">
          {Icon.back} Back
        </button>
      )}
      <header className="flex items-center gap-4">
        <ScoreRing score={post.score} size={72} stroke={3} />
        <div className="flex min-w-0 flex-col gap-1">
          <div className="text-[13px] text-muted">
            {postMeta(post)} · {post.posted_at ? `posted ${ago(post.posted_at)}` : `found ${ago(post.captured_at)}`}
          </div>
          <h2 className="m-0 font-head text-2xl leading-tight font-bold lg:text-[28px]">{postTitle(post)}</h2>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="rounded-full bg-selected px-2.5 py-0.5 text-xs font-semibold text-ink">{STATUS_LABEL[post.status]}</span>
            {followUp && <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs text-warn">No news for 7+ days: follow up</span>}
            {post.tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
        </div>
      </header>

      {post.text ? (
        <div className="post-text rounded-2xl border border-line bg-panel p-5 text-ink">{post.text}</div>
      ) : (
        <div className="rounded-2xl border border-warn-line bg-warn-bg p-5 text-sm text-ink">
          Radar only has the link for this post. Open it on LinkedIn and paste the key lines in your notes below. If the extension sees the same post on your feed, it fills in the text, author and score by itself.
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2 rounded-xl border border-good-line bg-good-bg p-4">
          <div className="font-mono text-[11px] tracking-wider text-good">CONTACT</div>
          {post.contact_email ? (
            <>
              <div className="font-semibold break-all">{post.contact_email}</div>
              <div className="flex flex-wrap gap-2">
                <a href={mailtoHref(post, settings.name)} className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-primary px-4 font-semibold text-on-primary no-underline">
                  {Icon.mail} Write email
                </a>
                <Button variant="soft" onClick={copyEmail} ariaLabel="Copy email address">
                  {Icon.copy} Copy
                </Button>
              </div>
            </>
          ) : (
            <div className="text-sm text-ink-2">No email in the post. The author may ask for a direct message on LinkedIn.</div>
          )}
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-warn-line bg-warn-bg p-4">
          <div className="font-mono text-[11px] tracking-wider text-warn">CV CHECK</div>
          <div className="text-sm text-ink-2">{post.cv_gaps || 'Share your CV to see which skills this post asks for that your CV does not show yet (planned for V2).'}</div>
        </div>
      </div>

      <ScoreBreakdown post={post} />

      <div className="flex flex-col gap-2">
        <label htmlFor={`notes-${post.post_id}`} className="text-sm font-semibold">
          Your notes
        </label>
        <textarea
          id={`notes-${post.post_id}`}
          value={notes}
          onChange={(e) => setLocalNotes(e.target.value)}
          onBlur={() => void setNotes(post.post_id, notes)}
          rows={3}
          placeholder="Who you spoke to, when you applied, what to say next…"
          className="rounded-xl border border-line-2 bg-panel p-3 text-ink placeholder:text-muted"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5" data-testid="detail-actions">
        {post.status === 'inbox' ? (
          <>
            <Button variant="primary" onClick={() => act('kept')} ariaKeyshortcuts="G">
              {Icon.keep} Keep <kbd className="hidden border-on-primary/40 text-on-primary lg:inline">G</kbd>
            </Button>
            <Button variant="soft" onClick={() => act('archived')} ariaKeyshortcuts="A">
              {Icon.archive} Archive <kbd className="hidden lg:inline">A</kbd>
            </Button>
          </>
        ) : (
          <label className="flex items-center gap-2 text-sm text-ink-2">
            Status
            <select
              value={post.status}
              onChange={(e) => act(e.target.value as Status)}
              className="min-h-11 rounded-[10px] border border-line-2 bg-panel-2 px-3 text-ink"
              aria-label="Change status"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        )}
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-2 px-4 text-ink-2 no-underline"
        >
          {Icon.external} Open on LinkedIn <kbd className="hidden lg:inline">O</kbd>
        </a>
      </div>
    </article>
  )
}

import { useMemo, useState } from 'react'
import { PostDetail } from '../components/Post'
import { Button, Icon, Spinner } from '../components/ui'
import { useStore } from '../data/store'
import { findLinkedInUrl, parseLinkedInUrl } from '../lib/linkedin'
import { STATUS_LABEL, type Post } from '../types'

export interface ShareParams {
  title: string
  text: string
  url: string
}

const KIND_LABEL = { post: 'LinkedIn post', job: 'LinkedIn job', short: 'Short LinkedIn link', other: 'LinkedIn page' } as const

export function ShareView({ initial }: { initial: ShareParams | null }) {
  const { addShared, posts } = useStore()
  const sharedLink = initial ? findLinkedInUrl(initial.url, initial.text, initial.title) : null
  const [pasted, setPasted] = useState('')
  const raw = sharedLink ?? findLinkedInUrl(pasted)
  const parsed = useMemo(() => (raw ? parseLinkedInUrl(raw) : null), [raw])
  // The text around the link often is the post's own first lines.
  const sharedText = initial ? [initial.title, initial.text].filter((t) => t && !/^https?:\/\/\S+$/.test(t.trim())).join('\n').replace(/https?:\/\/\S+/g, '').trim() : ''
  const [note, setNote] = useState(sharedText ? sharedText.slice(0, 500) : '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ post: Post; created: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const existing = parsed ? posts.find((p) => p.post_id === parsed.post_id) : undefined

  const add = async () => {
    if (!parsed) return
    setBusy(true)
    setError(null)
    try {
      setResult(await addShared({ post_id: parsed.post_id, url: parsed.url, note: note.trim() }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the post.')
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    const live = posts.find((p) => p.post_id === result.post.post_id) ?? result.post
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 lg:px-8 lg:py-8" data-testid="share-done">
        <div role="status" className="flex items-center gap-2 rounded-xl border border-good-line bg-good-bg px-4 py-3 text-ink">
          {Icon.keep}
          {result.created ? 'Added to your Inbox.' : `Already in Radar (${STATUS_LABEL[live.status]}). Nothing was duplicated.`}
        </div>
        <PostDetail post={live} />
        <div className="flex gap-2">
          <a href="#inbox" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-semibold text-on-primary no-underline">
            Go to Inbox
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-5 lg:py-8" data-testid="share-view">
      <h1 className="m-0 flex items-center gap-2 font-head text-2xl font-bold">
        {Icon.share} Add a post
      </h1>

      {initial && !sharedLink && (
        <div role="alert" className="rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-sm text-ink" data-testid="share-no-link">
          No LinkedIn link came with what you shared. Share the post from the LinkedIn app, or paste its link below.
        </div>
      )}

      {!sharedLink && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="paste-link" className="text-sm font-semibold">
            LinkedIn link
          </label>
          <input
            id="paste-link"
            inputMode="url"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="https://www.linkedin.com/posts/…"
            className="min-h-11 rounded-[10px] border border-line-2 bg-panel px-3 font-mono text-sm text-ink placeholder:text-muted"
          />
          {pasted && !parsed && <span className="text-xs text-danger">That is not a LinkedIn link.</span>}
        </div>
      )}

      {parsed && (
        <div className="flex flex-col gap-1 rounded-xl border border-line-2 bg-panel p-4" data-testid="share-preview">
          <span className="font-mono text-[11px] tracking-wider text-muted uppercase">{KIND_LABEL[parsed.kind]}</span>
          <span className="font-mono text-sm break-all text-ink">{parsed.url}</span>
          {existing && (
            <span className="pt-1 text-sm text-warn" data-testid="share-exists">
              Already in Radar as {STATUS_LABEL[existing.status]}. Adding it again only adds your note if it has none.
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="share-note" className="text-sm font-semibold">
          Note <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="share-note"
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Why it caught your eye, who to contact…"
          className="rounded-xl border border-line-2 bg-panel p-3 text-ink placeholder:text-muted"
        />
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm text-ink">
          {error}
        </div>
      )}

      <div className="flex gap-2">
        <Button variant="primary" onClick={() => void add()} disabled={!parsed || busy}>
          {busy ? <Spinner label="Adding" /> : null} Add to Inbox
        </Button>
        <a href="#inbox" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-2 px-4 text-ink-2 no-underline">
          Cancel
        </a>
      </div>
      <p className="m-0 text-xs text-muted">Radar keeps only the link and your note. The extension fills in the text and the score if it sees the same post on your feed.</p>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { ExtChip } from '../components/ExtStatus'
import { PostDetail, PostRow } from '../components/Post'
import { Sheet } from '../components/ui'
import { useStore } from '../data/store'
import { postTitle } from '../lib/mapping'
import type { Post } from '../types'
import { LoadState, Skeleton } from './Inbox'
import { needsFollowUp } from './Pipeline'

const DAY = 86_400_000

export function morningFive(posts: Post[], threshold: number, now = Date.now()): Post[] {
  return posts
    .filter((p) => p.status === 'inbox' && p.score >= threshold && p.captured_at && now - Date.parse(p.captured_at) <= DAY)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
}

function greeting(d = new Date()): string {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function TodayView() {
  const { posts, loading, config, refresh, settings } = useStore()
  const name = settings.name.trim()
  const [openId, setOpenId] = useState<string | null>(null)
  const five = useMemo(() => morningFive(posts, config.threshold), [posts, config.threshold])
  const follow = useMemo(() => posts.filter((p) => needsFollowUp(p)), [posts])
  const inbox = posts.filter((p) => p.status === 'inbox').length
  const shared = posts.filter((p) => p.status === 'inbox' && p.source === 'share').length
  const open = posts.find((p) => p.post_id === openId)
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5 lg:px-8 lg:py-8">
      <header className="rule-b flex flex-col gap-1 pb-4">
        <span className="text-sm text-muted">{date}</span>
        <h1 className="m-0 font-head text-3xl font-bold">{name ? `${greeting()}, ${name}` : greeting()}</h1>
        <span className="text-ink-2">
          {inbox} post{inbox === 1 ? '' : 's'} to sort{follow.length ? `, ${follow.length} application${follow.length > 1 ? 's' : ''} to follow up` : ''}.
        </span>
      </header>
      <div className="lg:hidden">
        <ExtChip />
      </div>
      <LoadState onRetry={() => void refresh()} />

      <section aria-labelledby="five-h" className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 id="five-h" className="m-0 font-head text-xl font-bold">
            Morning five
          </h2>
          <span className="text-xs text-muted">Best new posts from the last 24 hours, score {config.threshold}+</span>
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-bg" data-testid="morning-five">
          {loading && !posts.length ? (
            <Skeleton rows={3} />
          ) : five.length ? (
            five.map((p) => <PostRow key={p.post_id} post={p} onSelect={() => setOpenId(p.post_id)} />)
          ) : (
            <div className="px-5 py-8 text-center text-sm text-muted">
              No strong new post in the last 24 hours. <a href="#inbox">Open the Inbox</a> to see everything.
            </div>
          )}
        </div>
      </section>

      {shared > 0 && (
        <a href="#inbox" className="rounded-xl border border-warn-line bg-warn-bg px-4 py-3 text-sm text-ink no-underline">
          {shared} post{shared > 1 ? 's' : ''} you shared from your phone {shared > 1 ? 'are' : 'is'} waiting in the Inbox.
        </a>
      )}

      {follow.length > 0 && (
        <section aria-labelledby="follow-h" className="flex flex-col gap-2">
          <h2 id="follow-h" className="m-0 font-head text-xl font-bold">
            Follow up
          </h2>
          <div className="overflow-hidden rounded-2xl border border-line" data-testid="follow-ups">
            {follow.map((p) => (
              <PostRow key={p.post_id} post={p} onSelect={() => setOpenId(p.post_id)} />
            ))}
          </div>
        </section>
      )}

      <Sheet open={!!open} onClose={() => setOpenId(null)} label={open ? postTitle(open) : 'Post'}>
        {open && (
          <div className="overflow-y-auto px-4 pt-2 pb-8 lg:px-8 lg:pt-6">
            <PostDetail post={open} onBack={() => setOpenId(null)} />
          </div>
        )}
      </Sheet>
    </div>
  )
}

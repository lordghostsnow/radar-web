import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useMemo, useState } from 'react'
import { PostDetail, PostRow } from '../components/Post'
import { Sheet } from '../components/ui'
import { useStore } from '../data/store'
import { postTitle } from '../lib/mapping'
import { daysSince } from '../lib/time'
import { PIPELINE, STATUS_LABEL, STATUSES, type Post, type Status } from '../types'
import { LoadState, Skeleton } from './Inbox'

export function needsFollowUp(p: Post, now = Date.now()): boolean {
  return p.status === 'applied' && daysSince(p.status_at, now) >= 7
}

function Card({ post, onOpen }: { post: Post; onOpen: () => void }) {
  const { setStatus } = useStore()
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: post.post_id })
  const d = daysSince(post.status_at)
  const days = Number.isFinite(d) ? Math.floor(d) : null
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 } : undefined
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex flex-col gap-2 rounded-xl border border-line-2 bg-panel p-3 ${isDragging ? 'opacity-80 shadow-lg' : ''}`}
      data-testid="pipeline-card"
      data-post-id={post.post_id}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...listeners}
          {...attributes}
          aria-label={`Drag ${postTitle(post)}. Press space, then arrow keys to move between columns.`}
          className="flex h-8 w-6 flex-none cursor-grab touch-none items-center justify-center text-muted"
        >
          <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true" fill="currentColor">
            <circle cx="2" cy="2" r="1.5" />
            <circle cx="8" cy="2" r="1.5" />
            <circle cx="2" cy="8" r="1.5" />
            <circle cx="8" cy="8" r="1.5" />
            <circle cx="2" cy="14" r="1.5" />
            <circle cx="8" cy="14" r="1.5" />
          </svg>
        </button>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className="title-font block leading-snug font-semibold text-ink">{postTitle(post)}</span>
          <span className="block truncate text-xs text-muted">{post.author_name || 'Shared post'}</span>
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">{days === null ? 'Date unknown' : days === 0 ? 'Today' : `${days} day${days > 1 ? 's' : ''} in ${STATUS_LABEL[post.status].toLowerCase()}`}</span>
        {needsFollowUp(post) && <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[11px] text-warn">Follow up</span>}
      </div>
      <label className="flex items-center gap-2 text-xs text-muted">
        <span className="sr-only">Move {postTitle(post)} to</span>
        <span aria-hidden="true">Move to</span>
        <select
          value={post.status}
          onChange={(e) => void setStatus(post.post_id, e.target.value as Status, { undo: true })}
          className="min-h-9 flex-1 rounded-lg border border-line-2 bg-panel-2 px-2 text-sm text-ink"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function Column({ status, posts, onOpen }: { status: Status; posts: Post[]; onOpen: (p: Post) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      aria-label={`${STATUS_LABEL[status]}, ${posts.length}`}
      data-testid={`column-${status}`}
      className={`flex w-[82vw] max-w-[320px] flex-none snap-start flex-col gap-2.5 rounded-2xl border p-3 sm:w-72 lg:w-auto lg:max-w-none lg:min-w-0 lg:flex-1 ${isOver ? 'border-primary bg-selected' : 'border-line bg-panel-2/40'}`}
    >
      <h2 className="m-0 flex items-baseline justify-between px-1 font-head text-base font-bold">
        {STATUS_LABEL[status]} <span className="font-mono text-xs font-normal text-muted">{posts.length}</span>
      </h2>
      {posts.map((p) => (
        <Card key={p.post_id} post={p} onOpen={() => onOpen(p)} />
      ))}
      {!posts.length && <div className="rounded-xl border border-dashed border-line-2 px-3 py-6 text-center text-xs text-muted">Drop a card here</div>}
    </section>
  )
}

export function PipelineView() {
  const { posts, loading, setStatus, refresh } = useStore()
  const [openId, setOpenId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const byStatus = useMemo(() => {
    const m = Object.fromEntries(STATUSES.map((s) => [s, [] as Post[]])) as Record<Status, Post[]>
    for (const p of posts) m[p.status].push(p)
    for (const s of STATUSES) m[s].sort((a, b) => (b.status_at ?? '').localeCompare(a.status_at ?? ''))
    return m
  }, [posts])
  const followUps = byStatus.applied.filter((p) => needsFollowUp(p)).length
  const open = posts.find((p) => p.post_id === openId)

  const onDragEnd = (e: DragEndEvent) => {
    const to = e.over?.id as Status | undefined
    const post = posts.find((p) => p.post_id === e.active.id)
    if (post && to && to !== post.status) void setStatus(post.post_id, to, { undo: true })
  }

  const tracked = PIPELINE.reduce((n, s) => n + byStatus[s].length, 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-dvh">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-3 lg:px-8 lg:pt-7">
        <h1 className="m-0 font-head text-2xl font-bold">Pipeline</h1>
        <span className="text-sm text-muted">
          {tracked} tracked{followUps ? ` · ${followUps} to follow up` : ''}
        </span>
      </div>
      <LoadState onRetry={() => void refresh()} />
      {loading && !posts.length ? (
        <Skeleton rows={4} />
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="flex flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 lg:snap-none lg:px-8 lg:pb-8" data-testid="board">
            {PIPELINE.map((s) => (
              <Column key={s} status={s} posts={byStatus[s]} onOpen={(p) => setOpenId(p.post_id)} />
            ))}
          </div>
        </DndContext>
      )}
      {byStatus.archived.length > 0 && (
        <details className="mx-4 mb-4 rounded-xl border border-line bg-panel lg:mx-8">
          <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm text-ink-2">Archived ({byStatus.archived.length})</summary>
          <div className="max-h-96 overflow-y-auto border-t border-line">
            {byStatus.archived.slice(0, 100).map((p) => (
              <PostRow key={p.post_id} post={p} onSelect={() => setOpenId(p.post_id)} />
            ))}
            {byStatus.archived.length > 100 && <div className="p-3 text-center text-xs text-muted">Showing the 100 most recent. The rest stay in your Sheet.</div>}
          </div>
        </details>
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

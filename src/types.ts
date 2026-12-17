// Shapes shared by the whole app. They follow the "posts", "config" and "logs"
// tabs of the Radar Google Sheet (see the note de cadrage, Schéma de données).

export const STATUSES = ['inbox', 'kept', 'applied', 'interview', 'offer', 'rejected', 'archived'] as const
export type Status = (typeof STATUSES)[number]

export const PIPELINE: Status[] = ['kept', 'applied', 'interview', 'offer', 'rejected']

export const STATUS_LABEL: Record<Status, string> = {
  inbox: 'Inbox',
  kept: 'Kept',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  archived: 'Archived',
}

export type Source = 'feed' | 'search' | 'share'

export interface ScoreDetail {
  hiring?: number
  skills?: number
  city?: number
  fresh?: number
  email?: number
}

export interface Post {
  post_id: string
  url: string
  source: Source
  search_query: string
  author_name: string
  author_headline: string
  author_url: string
  posted_rel: string
  posted_at: string | null
  captured_at: string
  lang: string
  text: string
  is_hiring: boolean
  tags: string[]
  city: string
  contact_email: string
  score: number
  score_detail: ScoreDetail
  screenshot_url: string
  status: Status
  status_at: string | null
  notes: string
  cv_gaps: string
  seen_count: number
  last_seen_at: string | null
}

export interface RadarConfig {
  skills: string[]
  hiring_fr: string[]
  hiring_en: string[]
  cities: string[]
  threshold: number
  weights: Required<ScoreDetail>
  search_queries: string[]
}

export type ExtensionState = 'running' | 'idle' | 'paused' | 'unknown'

export type AlertKind = 'captcha' | 'checkpoint' | 'unusual_activity' | 'logged_out' | 'selectors'

export interface ExtensionAlert {
  at: string
  kind: AlertKind
  page_path: string
  detail: string
  notified: string[]
  posts_read: number
  posts_sent: number
}

export interface ExtensionStatus {
  state: ExtensionState
  alert: ExtensionAlert | null
  last_session_at: string | null
  last_posts_read: number | null
  last_posts_sent: number | null
  checked_at: string
}

export interface SharedInput {
  post_id: string
  url: string
  note: string
}

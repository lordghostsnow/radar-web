import type { ExtensionStatus, Post, RadarConfig, SharedInput, Status } from '../types'

export interface PostPatch {
  status?: Status
  notes?: string
}

/** Everything the screens need from storage. Two versions exist: sample data
 * (runs anywhere, nothing leaves the device) and the Google Sheet through
 * Apps Script. */
export interface DataSource {
  readonly kind: 'sample' | 'sheet'
  listPosts(): Promise<Post[]>
  updatePost(post_id: string, patch: PostPatch): Promise<void>
  addShared(input: SharedInput): Promise<{ post: Post; created: boolean }>
  getConfig(): Promise<RadarConfig>
  setConfig(config: RadarConfig): Promise<void>
  getStatus(): Promise<ExtensionStatus>
}

export type RadarErrorCode = 'network' | 'timeout' | 'unauthorized' | 'bad_response' | 'server' | 'not_configured'

export class RadarError extends Error {
  readonly code: RadarErrorCode
  constructor(code: RadarErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'RadarError'
  }
}

export const DEFAULT_CONFIG: RadarConfig = {
  skills: ['power bi', 'dax', 'databricks', 'data analyst', 'data engineer', 'business intelligence', 'bi', 'fabric', 'sql', 'etl'],
  hiring_fr: ['recrute', 'nous recrutons', 'on recrute', 'poste à pourvoir', "offre d'emploi", 'cdi', 'cdd', 'envoyez votre cv', 'postulez', 'rejoignez notre équipe'],
  hiring_en: ['hiring', "we're hiring", '#hiring', 'job opening', 'join our team', 'send your cv', 'apply'],
  cities: ['casablanca', 'rabat', 'tanger', 'marrakech', 'maroc', 'remote', 'télétravail'],
  threshold: 50,
  weights: { hiring: 25, skills: 35, city: 15, fresh: 15, email: 10 },
  search_queries: ['Power BI Casablanca', 'data analyst Maroc', 'recrute BI'],
}

/** Fills missing or malformed keys of a config read from the Sheet. */
export function normalizeConfig(raw: unknown): RadarConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const list = (v: unknown, d: string[]) =>
    Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : typeof v === 'string' && v.trim() ? v.split(',').map((x) => x.trim()).filter(Boolean) : d
  const num = (v: unknown, d: number) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''))
    return Number.isFinite(n) ? n : d
  }
  const w = (r.weights && typeof r.weights === 'object' ? r.weights : {}) as Record<string, unknown>
  const dw = DEFAULT_CONFIG.weights
  return {
    skills: list(r.skills, DEFAULT_CONFIG.skills),
    hiring_fr: list(r.hiring_fr, DEFAULT_CONFIG.hiring_fr),
    hiring_en: list(r.hiring_en, DEFAULT_CONFIG.hiring_en),
    cities: list(r.cities, DEFAULT_CONFIG.cities),
    threshold: Math.max(0, Math.min(100, num(r.threshold, DEFAULT_CONFIG.threshold))),
    weights: {
      hiring: num(w.hiring, dw.hiring),
      skills: num(w.skills, dw.skills),
      city: num(w.city, dw.city),
      fresh: num(w.fresh, dw.fresh),
      email: num(w.email, dw.email),
    },
    search_queries: list(r.search_queries, DEFAULT_CONFIG.search_queries),
  }
}

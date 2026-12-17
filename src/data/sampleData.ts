// Believable sample posts so the app runs before the Sheet exists.
// Companies are named by sector only. All addresses use the exemple.ma domain.

import type { Post, ScoreDetail, Status } from '../types'

interface Seed {
  id: string
  hoursAgo: number
  author: string
  headline: string
  city: string
  lang: string
  email: string
  tags: string[]
  detail: ScoreDetail
  status?: Status
  statusDaysAgo?: number
  source?: Post['source']
  query?: string
  notes?: string
  text: string
}

const SEEDS: Seed[] = [
  {
    id: '7281234567890123456', hoursAgo: 2, author: 'Salma B.', headline: 'Talent acquisition · Retail group', city: 'Casablanca', lang: 'fr',
    email: 'recrutement@exemple.ma', tags: ['power bi', 'databricks', 'sql', 'casablanca'], detail: { hiring: 25, skills: 32, city: 15, fresh: 15, email: 10 },
    text: 'Nous recrutons un(e) Consultant(e) BI Power BI / Databricks pour renforcer notre équipe data à Casablanca.\n\nVos missions : modèles sémantiques Power BI, pipelines Databricks (Delta Lake, Unity Catalog), accompagnement des équipes métier.\nStack : Power BI, DAX, Databricks, SQL. Une expérience Microsoft Fabric est un plus.\n\nCDI, hybride. Envoyez votre CV à recrutement@exemple.ma',
  },
  {
    id: '7281234567890123457', hoursAgo: 5, author: 'Youssef A.', headline: 'Head of Data · Energy group', city: 'Rabat', lang: 'en',
    email: '', tags: ['power bi', 'dax', 'rls', 'rabat'], detail: { hiring: 25, skills: 32, city: 10, fresh: 15, email: 0 },
    text: "We're hiring a Senior Power BI Developer in Rabat.\n\nYou will own our semantic models, row-level security and DAX performance for the operations teams. Azure Data Factory experience is a plus.\n\nOn-site 4 days a week. DM me if you are interested.",
  },
  {
    id: '7281234567890123458', hoursAgo: 9, author: 'Nadia E.', headline: 'Partner · Consulting firm', city: 'Remote', lang: 'fr',
    email: 'talents@exemple.ma', tags: ['sql', 'python', 'data analyst', 'remote'], detail: { hiring: 25, skills: 24, city: 8, fresh: 15, email: 10 },
    text: 'Poste de Data Analyst confirmé, 100 % télétravail.\nSQL, Python, visualisation (Power BI ou équivalent). Clients du secteur public et financier.\n\nCandidature : talents@exemple.ma',
  },
  {
    id: '7281234567890123459', hoursAgo: 14, author: 'Omar K.', headline: 'Recruiter · IT services', city: 'Casablanca', lang: 'fr',
    email: 'jobs.data@exemple.ma', tags: ['data engineer', 'databricks', 'pyspark', 'casablanca'], detail: { hiring: 25, skills: 24, city: 15, fresh: 15, email: 10 },
    text: 'On recrute ! Data Engineer Databricks (H/F) – Casablanca.\nPySpark, Delta Lake, architecture médaillon, CI/CD.\n3 ans d’expérience minimum.\n\n#hiring #databricks\nPostulez : jobs.data@exemple.ma',
  },
  {
    id: '7281234567890123460', hoursAgo: 20, author: 'Leila M.', headline: 'HR manager · Agro-industry', city: 'Casablanca', lang: 'fr',
    email: '', tags: ['bi', 'power bi', 'casablanca'], detail: { hiring: 25, skills: 16, city: 15, fresh: 15, email: 0 },
    text: 'Poste à pourvoir : Analyste décisionnel BI à Casablanca.\nReporting production et ventes, tableaux de bord Power BI, lien avec les usines.\nCDD 12 mois, évolutif.',
  },
  {
    id: '7281234567890123461', hoursAgo: 30, author: 'Karim T.', headline: 'Operations director · Agro-industry', city: 'Agadir', lang: 'fr',
    email: '', tags: ['bi', 'agadir'], detail: { hiring: 25, skills: 8, city: 10, fresh: 9, email: 0 },
    text: 'Nous cherchons un analyste décisionnel pour notre site d’Agadir.\nReporting production, Excel avancé, Power BI apprécié. Poste sur site.',
  },
  {
    id: '7281234567890123462', hoursAgo: 40, author: 'Imane R.', headline: 'Analytics lead · Bank', city: 'Casablanca', lang: 'en',
    email: 'jobs@exemple.ma', tags: ['qlik', 'casablanca'], detail: { hiring: 25, skills: 0, city: 15, fresh: 9, email: 10 }, source: 'search', query: 'recrute BI',
    text: 'BI Engineer wanted for our analytics team in Casablanca. Qlik Sense required, Power BI a plus.\nApply at jobs@exemple.ma',
  },
  {
    id: '7281234567890123463', hoursAgo: 52, author: 'Hicham Z.', headline: 'CTO · Logistics startup', city: 'Tanger', lang: 'en',
    email: 'careers@exemple.ma', tags: ['sql', 'etl', 'tanger'], detail: { hiring: 25, skills: 16, city: 10, fresh: 9, email: 10 },
    text: 'Join our team in Tanger as an Analytics Engineer. SQL, dbt-style ETL, a BI tool of your choice.\nSend your CV to careers@exemple.ma',
  },
  // Already moving through the pipeline
  {
    id: '7281234567890123470', hoursAgo: 120, author: 'Sara L.', headline: 'Talent partner · Telecom operator', city: 'Casablanca', lang: 'fr',
    email: 'data.jobs@exemple.ma', tags: ['power bi', 'fabric', 'casablanca'], detail: { hiring: 25, skills: 24, city: 15, fresh: 4, email: 10 },
    status: 'kept', statusDaysAgo: 1, text: 'Nous recrutons un Expert Power BI / Microsoft Fabric à Casablanca. Envoyez votre CV à data.jobs@exemple.ma',
  },
  {
    id: '7281234567890123471', hoursAgo: 200, author: 'Mehdi S.', headline: 'Data manager · Insurance company', city: 'Casablanca', lang: 'fr',
    email: 'rh@exemple.ma', tags: ['power bi', 'sql', 'casablanca'], detail: { hiring: 25, skills: 16, city: 15, fresh: 0, email: 10 },
    status: 'applied', statusDaysAgo: 9, notes: 'CV sent with the Power BI portfolio link.', text: 'Offre d’emploi : Développeur BI (Power BI, SQL Server). CDI à Casablanca. CV à rh@exemple.ma',
  },
  {
    id: '7281234567890123472', hoursAgo: 260, author: 'Ghita F.', headline: 'Recruitment · Public institution', city: 'Rabat', lang: 'fr',
    email: '', tags: ['bi', 'sql', 'rabat'], detail: { hiring: 25, skills: 16, city: 10, fresh: 0, email: 0 },
    status: 'applied', statusDaysAgo: 3, text: 'Avis de recrutement : Chef de projet BI, Rabat. Candidature via le portail de l’emploi public.',
  },
  {
    id: '7281234567890123473', hoursAgo: 300, author: 'Rachid N.', headline: 'Head of BI · Retail group', city: 'Casablanca', lang: 'en',
    email: 'bi.team@exemple.ma', tags: ['power bi', 'databricks', 'casablanca'], detail: { hiring: 25, skills: 24, city: 15, fresh: 0, email: 10 },
    status: 'interview', statusDaysAgo: 2, notes: 'Technical interview Thursday 10:00, DAX case study.', text: "We're hiring a BI Lead. Power BI and Databricks. Casablanca, hybrid. bi.team@exemple.ma",
  },
  {
    id: '7281234567890123474', hoursAgo: 500, author: 'Asmae H.', headline: 'HR · Energy group', city: 'Casablanca', lang: 'fr',
    email: '', tags: ['power bi', 'casablanca'], detail: { hiring: 25, skills: 8, city: 15, fresh: 0, email: 0 },
    status: 'rejected', statusDaysAgo: 6, text: 'Nous recrutons un analyste reporting Power BI. Casablanca.',
  },
  {
    id: '7281234567890123480', hoursAgo: 0.4, author: '', headline: '', city: '', lang: '', email: '', tags: [], detail: {}, source: 'share',
    text: '',
  },
]

const iso = (hoursAgo: number, now: number) => new Date(now - hoursAgo * 3600000).toISOString()

export function samplePosts(now = Date.now()): Post[] {
  return SEEDS.map((s) => {
    const post_id = `urn:li:activity:${s.id}`
    const score = Object.values(s.detail).reduce((a, b) => a + (b ?? 0), 0)
    return {
      post_id,
      url: `https://www.linkedin.com/feed/update/${post_id}/`,
      source: s.source ?? 'feed',
      search_query: s.query ?? '',
      author_name: s.author,
      author_headline: s.headline,
      author_url: '',
      posted_rel: s.hoursAgo < 24 ? `${Math.max(1, Math.round(s.hoursAgo))} h` : `${Math.round(s.hoursAgo / 24)} j`,
      posted_at: iso(s.hoursAgo + 1, now),
      captured_at: iso(s.hoursAgo, now),
      lang: s.lang,
      text: s.text,
      is_hiring: s.source !== 'share',
      tags: s.tags,
      city: s.city,
      contact_email: s.email,
      score,
      score_detail: s.detail,
      screenshot_url: '',
      status: s.status ?? 'inbox',
      status_at: s.status ? iso((s.statusDaysAgo ?? 0) * 24, now) : null,
      notes: s.notes ?? '',
      cv_gaps: '',
      seen_count: 1,
      last_seen_at: iso(s.hoursAgo, now),
    }
  })
}

/** Many posts, to check the app stays usable with a large Sheet. */
export function manyPosts(n: number, now = Date.now()): Post[] {
  const base = samplePosts(now).filter((p) => p.source !== 'share')
  const statuses: Post['status'][] = ['inbox', 'inbox', 'inbox', 'kept', 'applied', 'interview', 'rejected', 'archived']
  return Array.from({ length: n }, (_, i) => {
    const b = base[i % base.length]
    const id = `urn:li:activity:${(7290000000000000000n + BigInt(i)).toString()}`
    return {
      ...b,
      post_id: id,
      url: `https://www.linkedin.com/feed/update/${id}/`,
      score: (i * 37) % 101,
      captured_at: iso((i % 200) + 0.5, now),
      status: statuses[i % statuses.length],
      status_at: iso((i % 15) * 24, now),
    }
  })
}

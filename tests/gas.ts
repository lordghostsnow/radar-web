// A small stand-in for the Google Apps Script services Code.gs uses, so the
// real script can run in Node: sheets as 2D arrays, properties as a map.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'

type Cell = string | number | boolean | Date
export class FakeSheet {
  grid: Cell[][] = []
  frozen = 0
  constructor(public name: string) {}
  getLastRow() {
    for (let r = this.grid.length - 1; r >= 0; r--) if (this.grid[r]?.some((c) => c !== '' && c != null)) return r + 1
    return 0
  }
  getLastColumn() {
    let m = 0
    for (const row of this.grid) for (let c = row.length - 1; c >= 0; c--) if (row[c] !== '' && row[c] != null) { m = Math.max(m, c + 1); break }
    return m
  }
  setFrozenRows(n: number) { this.frozen = n }
  getRange(row: number, col: number, nr = 1, nc = 1) {
    if (row < 1 || col < 1 || nr < 1 || nc < 1) throw new Error(`bad range ${row},${col},${nr},${nc}`)
    return {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => this.grid[row - 1 + i]?.[col - 1 + j] ?? '')),
      setValues: (v: Cell[][]) => {
        if (v.length !== nr || v.some((r) => r.length !== nc)) throw new Error(`setValues size mismatch: got ${v.length}x${v[0]?.length}, range ${nr}x${nc}`)
        v.forEach((r, i) => {
          const target = (this.grid[row - 1 + i] ??= [])
          r.forEach((c, j) => { target[col - 1 + j] = c })
        })
        for (let i = 0; i < this.grid.length; i++) this.grid[i] ??= []
      },
    }
  }
  /** Rows as objects keyed by the header row. */
  objects(): Record<string, Cell>[] {
    const [h, ...rows] = this.grid
    return rows.map((r) => Object.fromEntries(h.map((k, i) => [String(k), r[i] ?? ''])))
  }
}

export interface Gas {
  ctx: Record<string, unknown> & {
    doPost: (e: unknown) => { content: string }
    doGet: (e: unknown) => { content: string }
    setup: () => string
  }
  sheets: Map<string, FakeSheet>
  props: Map<string, string>
  mail: { to: string; subject: string; body: string }[]
  fetches: { url: string; opts: { payload: string } }[]
  locks: { held: number; max: number }
  post: (body: unknown) => { ok: boolean; data?: any; error?: string }
}

export function loadGas(opts: { telegramOk?: boolean; mailFails?: boolean } = {}): Gas {
  const sheets = new Map<string, FakeSheet>()
  const props = new Map<string, string>()
  const mail: Gas['mail'] = []
  const fetches: Gas['fetches'] = []
  const locks = { held: 0, max: 0 }
  let uuid = 0
  const ss = {
    getSheetByName: (n: string) => sheets.get(n) ?? null,
    insertSheet: (n: string) => {
      const s = new FakeSheet(n)
      sheets.set(n, s)
      return s
    },
  }
  const ctx: Record<string, unknown> = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => props.set(k, v),
        deleteProperty: (k: string) => props.delete(k),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => { locks.held++; locks.max = Math.max(locks.max, locks.held) },
        releaseLock: () => { locks.held-- },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (content: string) => ({ content, setMimeType() { return this } }),
    },
    Utilities: { getUuid: () => `0000000${++uuid}-aaaa-bbbb-cccc-dddddddddddd` },
    Logger: { log: () => {} },
    MailApp: {
      sendEmail: (to: string, subject: string, body: string) => {
        if (opts.mailFails) throw new Error('quota')
        mail.push({ to, subject, body })
      },
    },
    UrlFetchApp: {
      fetch: (url: string, o: { payload: string }) => {
        fetches.push({ url, opts: o })
        return { getResponseCode: () => (opts.telegramOk === false ? 401 : 200) }
      },
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    Date,
    JSON,
    Math,
  }
  vm.createContext(ctx)
  const file = resolve(process.cwd(), 'apps-script/Code.gs')
  vm.runInContext(readFileSync(file, 'utf8'), ctx, { filename: 'Code.gs' })
  const g = ctx as Gas['ctx']
  const post = (body: unknown) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(body) } }).content)
  return { ctx: g, sheets, props, mail, fetches, locks, post }
}

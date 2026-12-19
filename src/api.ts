export type Status = 'todo' | 'attempted' | 'solved' | 'revise'
export interface Solution { file: string; lang: string; approach: string; time: string; space: string }
export interface Meta {
  slug: string; title: string; platform: string; url: string; difficulty: string
  topics: string[]; sheets: { sheet: string; path: string; importance: string }[]
  lcSlug: string; lcId?: string; lcTags: string[]; article: string; video: string
  status: Status; starred: boolean
  lastSolved: string | null; createdAt: string; solutions: Solution[]
}
export interface Detail { meta: Meta; notes: string; statement: string; code: Record<string, string> }

async function j<T>(p: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch('/api/' + p, {
    method, headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText)
  return r.json()
}

export const api = {
  list: () => j<Meta[]>('problems'),
  get: (s: string) => j<Detail>(`problems/${s}`),
  create: (b: Partial<Meta>) => j<Meta>('problems', 'POST', b),
  update: (s: string, b: Partial<Meta> & { notes?: string }) => j<Meta>(`problems/${s}`, 'PUT', b),
  remove: (s: string) => j(`problems/${s}`, 'DELETE'),
  putSolution: (s: string, file: string, b: Partial<Solution> & { code?: string }) =>
    j<Meta>(`problems/${s}/solutions/${file}`, 'PUT', b),
  rmSolution: (s: string, file: string) => j<Meta>(`problems/${s}/solutions/${file}`, 'DELETE'),
}

export const STATUSES: Status[] = ['todo', 'attempted', 'solved', 'revise']
export const LANGS: Record<string, string> = { cpp: 'C++', py: 'Python', java: 'Java', js: 'JavaScript', ts: 'TypeScript', rs: 'Rust', go: 'Go', c: 'C' }
export const DIFFS = ['easy', 'medium', 'hard']

// Direct problem link when we know the LeetCode slug; otherwise a LeetCode search for the title.
export const lcLink = (p: Meta) =>
  p.lcSlug ? { href: `https://leetcode.com/problems/${p.lcSlug}/`, exact: true }
    : { href: `https://leetcode.com/problemset/?search=${encodeURIComponent(p.title)}`, exact: false }

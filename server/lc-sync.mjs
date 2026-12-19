// Pull your accepted LeetCode submissions into the tracker.
//
// Config: leetcode.config.json in the project root (gitignored), e.g.
//   { "username": "your_handle", "session": "<LEETCODE_SESSION cookie>", "csrf": "<csrftoken cookie>" }
// - username only  -> public mode: marks your 20 most recent accepted problems as solved (no code).
// - + session/csrf -> full mode: every accepted submission, with the code saved as a solution file.
// Existing solution files are never overwritten. Safe to re-run.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { create, list, update, putSolution, get } from './store.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
let cfg
try { cfg = JSON.parse(await fs.readFile(path.join(root, 'leetcode.config.json'), 'utf8')) }
catch { console.error('missing leetcode.config.json (see header of server/lc-sync.mjs)'); process.exit(1) }

const EXT = { cpp: 'cpp', c: 'c', python: 'py', python3: 'py', java: 'java', javascript: 'js', typescript: 'ts', rust: 'rs', golang: 'go' }
const day = (ts) => new Date(Number(ts) * 1000).toISOString().slice(0, 10)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const headers = { 'content-type': 'application/json', referer: 'https://leetcode.com' }

let problems = await list()
const bySlug = new Map(problems.filter((p) => p.lcSlug).map((p) => [p.lcSlug, p]))

async function ensure(lcSlug, title) {
  let p = bySlug.get(lcSlug)
  if (!p) {
    p = await create({ title, lcSlug, platform: 'leetcode', url: `https://leetcode.com/problems/${lcSlug}/` })
    bySlug.set(lcSlug, p)
  }
  return p
}

async function markSolved(p, date) {
  if (p.status === 'solved' && p.lastSolved && p.lastSolved >= date) return
  const m = await update(p.slug, { status: 'solved', lastSolved: !p.lastSolved || date > p.lastSolved ? date : p.lastSolved })
  bySlug.set(p.lcSlug, m)
}

let marked = 0, saved = 0

if (!cfg.session) {
  const r = await fetch('https://leetcode.com/graphql', {
    method: 'POST', headers,
    body: JSON.stringify({
      query: 'query($u:String!){recentAcSubmissionList(username:$u,limit:20){title titleSlug timestamp}}',
      variables: { u: cfg.username },
    }),
  })
  const subs = (await r.json()).data?.recentAcSubmissionList
  if (!subs) { console.error('could not read profile for', cfg.username); process.exit(1) }
  for (const s of subs) { await markSolved(await ensure(s.titleSlug, s.title), day(s.timestamp)); marked++ }
} else {
  const auth = { ...headers, cookie: `LEETCODE_SESSION=${cfg.session}; csrftoken=${cfg.csrf}`, 'x-csrftoken': cfg.csrf }
  // newest first; keep the latest accepted submission per (problem, language)
  const latest = new Map()
  for (let offset = 0, more = true, lastkey = ''; more; offset += 20) {
    const r = await fetch(`https://leetcode.com/api/submissions/?offset=${offset}&limit=20&lastkey=${lastkey}`, { headers: auth })
    if (!r.ok) { console.error('submissions request failed:', r.status, '(session expired?)'); process.exit(1) }
    const j = await r.json()
    for (const s of j.submissions_dump || []) {
      if (s.status_display !== 'Accepted') continue
      const k = s.title_slug + '|' + s.lang
      if (!latest.has(k)) latest.set(k, s)
    }
    more = j.has_next; lastkey = j.last_key || ''
    process.stdout.write(`\rscanned ${offset + 20} submissions…`)
    await sleep(1200)
  }
  console.log()
  for (const s of latest.values()) {
    const ext = EXT[s.lang]
    const p = await ensure(s.title_slug, s.title)
    await markSolved(p, day(s.timestamp))
    marked++
    if (!ext) continue
    const file = `leetcode.${ext}`
    if ((await get(p.slug)).meta.solutions.some((x) => x.file === file)) continue
    await putSolution(p.slug, file, { code: s.code, lang: ext, approach: 'leetcode' })
    saved++
  }
}
console.log(`marked ${marked} solved, saved ${saved} new solution files`)

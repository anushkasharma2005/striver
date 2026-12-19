// Seeds data/problems from the official sheets in data/sheets/*.json (scraped by scripts/extract.py).
// Merges the same LeetCode problem across sheets. Idempotent: never touches existing problems' user data,
// only adds missing problems / adds sheet membership.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { create, list, update } from './store.mjs'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'sheets')
const SHEETS = [['Striver A2Z', 'a2z.json'], ['Striver 180', 'sde180.json']]
const lcSlug = (u) => u?.match(/leetcode\.com\/problems\/([^/]+)/)?.[1] || ''
const TK = 'https://takeuforward.org'

const existing = await list()
const byKey = new Map(existing.map((p) => [p.lcSlug ? 'lc:' + p.lcSlug : 'tf:' + p.sourceSlug, p]))
let added = 0, joined = 0

for (const [sheet, file] of SHEETS) {
  const items = JSON.parse(await fs.readFile(path.join(dir, file), 'utf8')).filter((o) => o.kind === 'practice')
  for (const o of items) {
    const lc = lcSlug(o.leetcode)
    const key = lc ? 'lc:' + lc : 'tf:' + o.slug
    const membership = { sheet, path: o.path.join(' > '), importance: o.importance }
    const top = o.path[0] || ''
    let p = byKey.get(key)
    if (!p) {
      p = await create({
        title: o.title, topics: top ? [top] : [], sheets: [membership],
        lcSlug: lc, sourceSlug: o.slug, url: o.leetcode || '', platform: lc ? 'leetcode' : '',
        article: o.article ? TK + o.article : '', video: o.video || '',
      })
      byKey.set(key, p); added++
    } else if (!p.sheets.some((s) => s.sheet === sheet)) {
      await update(p.slug, {
        sheets: [...p.sheets, membership],
        topics: [...new Set([...p.topics, ...(top ? [top] : [])])],
        article: p.article || (o.article ? TK + o.article : ''), video: p.video || o.video || '',
      })
      joined++
    }
  }
}
console.log(`added ${added} problems, ${joined} sheet memberships merged, total ${added + existing.length}`)

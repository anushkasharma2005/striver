// Fetch problem statements + difficulty + tags from LeetCode's public GraphQL for every problem with an lcSlug.
// Skips ones already fetched. Paid-only problems have no public content (marked, skipped).
import { list, update, setStatement, hasLc, setLc } from './store.mjs'

const Q = `query($s:String!){question(titleSlug:$s){questionFrontendId title difficulty isPaidOnly content topicTags{name} metaData exampleTestcases codeSnippets{langSlug code}}}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const todo = []
for (const p of await list()) {
  if (!p.lcSlug) continue
  if (!(await hasLc(p.slug))) todo.push(p)
}
console.log(`${todo.length} statements to fetch`)
let ok = 0, paid = 0, fail = 0
for (const p of todo) {
  try {
    const r = await fetch('https://leetcode.com/graphql', {
      method: 'POST', headers: { 'content-type': 'application/json', referer: 'https://leetcode.com' },
      body: JSON.stringify({ query: Q, variables: { s: p.lcSlug } }),
    })
    const q = (await r.json()).data?.question
    if (!q) throw new Error('no question')
    await update(p.slug, { difficulty: q.difficulty.toLowerCase(), lcTags: q.topicTags.map((t) => t.name), lcId: q.questionFrontendId })
    if (q.content) { await setStatement(p.slug, q.content); ok++ } else paid++
    // runner data: function signature, example inputs, starter code (cpp/python3 only)
    await setLc(p.slug, {
      metaData: q.metaData, exampleTestcases: q.exampleTestcases,
      codeSnippets: Object.fromEntries((q.codeSnippets || []).filter((c) => ['cpp', 'python3'].includes(c.langSlug)).map((c) => [c.langSlug, c.code])),
    })
  } catch (e) { fail++; console.log('fail', p.lcSlug, e.message) }
  await sleep(400)
}
console.log(`done: ${ok} fetched, ${paid} paid-only, ${fail} failed`)

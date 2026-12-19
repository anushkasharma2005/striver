// File-based store: data/problems/<slug>/{meta.json, notes.md, <solution files>}
import fs from 'node:fs/promises'
import path from 'node:path'
import { describe } from './harness.mjs'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'problems')
const SAFE = /^[a-z0-9][a-z0-9._-]*$/i

export const slugify = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

const dir = (slug) => {
  if (!SAFE.test(slug) || slug.includes('..')) throw Object.assign(new Error('bad slug'), { status: 400 })
  return path.join(ROOT, slug)
}
const safeFile = (f) => {
  if (!SAFE.test(f) || ['meta.json', 'notes.md', 'statement.html', 'lc.json', 'tests.json'].includes(f)) throw Object.assign(new Error('bad file'), { status: 400 })
  return f
}
const today = () => new Date().toISOString().slice(0, 10)

async function readJson(p) {
  try { return JSON.parse(await fs.readFile(p, 'utf8')) } catch { return null }
}

export async function list() {
  await fs.mkdir(ROOT, { recursive: true })
  const slugs = await fs.readdir(ROOT)
  const metas = await Promise.all(slugs.map((s) => readJson(path.join(ROOT, s, 'meta.json'))))
  return metas.filter(Boolean)
}

export async function get(slug) {
  const meta = await readJson(path.join(dir(slug), 'meta.json'))
  if (!meta) throw Object.assign(new Error('not found'), { status: 404 })
  const notes = await fs.readFile(path.join(dir(slug), 'notes.md'), 'utf8').catch(() => '')
  const statement = await fs.readFile(path.join(dir(slug), 'statement.html'), 'utf8').catch(() => '')
  const tests = await readTests(slug)
  const lcData = await readLc(slug)
  const d = describe(lcData)
  const lc = { mode: d?.mode || 'raw', reason: d?.reason, params: d?.params?.map((p) => p.name) || [], snippets: lcData?.codeSnippets || {} }
  const code = {}
  for (const s of meta.solutions) {
    code[s.file] = await fs.readFile(path.join(dir(slug), s.file), 'utf8').catch(() => '')
  }
  return { meta, notes, statement, code, tests, lc }
}

export async function create(input) {
  const title = String(input.title || '').trim()
  if (!title) throw Object.assign(new Error('title required'), { status: 400 })
  let slug = slugify(title), n = 2
  while (await readJson(path.join(dir(slug), 'meta.json'))) slug = `${slugify(title)}-${n++}`
  const meta = {
    slug, title,
    platform: input.platform || '', url: input.url || '',
    difficulty: input.difficulty || '', topics: input.topics || [],
    sheets: input.sheets || [], lcSlug: input.lcSlug || '', sourceSlug: input.sourceSlug || '',
    article: input.article || '', video: input.video || '', lcTags: [],
    status: input.status || 'todo',
    starred: !!input.starred, lastSolved: null, createdAt: today(), solutions: [],
  }
  await fs.mkdir(dir(slug), { recursive: true })
  await save(slug, meta)
  return meta
}

async function save(slug, meta) {
  await fs.writeFile(path.join(dir(slug), 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
}

export async function update(slug, patch) {
  const { meta } = await get(slug)
  const { notes, ...fields } = patch
  for (const k of ['title', 'platform', 'url', 'difficulty', 'topics', 'sheets', 'lcSlug', 'lcId', 'lcTags', 'article', 'video', 'status', 'starred', 'lastSolved'])
    if (k in fields) meta[k] = fields[k]
  if (fields.status === 'solved' && !('lastSolved' in fields)) meta.lastSolved = today()
  await save(slug, meta)
  if (typeof notes === 'string') await fs.writeFile(path.join(dir(slug), 'notes.md'), notes)
  return meta
}

export const hasLc = (slug) => fs.access(path.join(dir(slug), 'lc.json')).then(() => true, () => false)
export const setLc = (slug, o) => fs.writeFile(path.join(dir(slug), 'lc.json'), JSON.stringify(o))
export const readLc = (slug) => readJson(path.join(dir(slug), 'lc.json'))
export const readTests = async (slug) => (await readJson(path.join(dir(slug), 'tests.json'))) || []
export const saveTests = async (slug, tests) => {
  await get(slug)
  await fs.writeFile(path.join(dir(slug), 'tests.json'), JSON.stringify(tests, null, 2) + '\n')
  return tests
}
export const solutionPath = (slug, file) => path.join(dir(slug), safeFile(file))

export async function setStatement(slug, html) {
  await fs.writeFile(path.join(dir(slug), 'statement.html'), html)
}

export async function remove(slug) {
  await fs.rm(dir(slug), { recursive: true, force: true })
}

export async function putSolution(slug, file, body) {
  safeFile(file)
  const { meta } = await get(slug)
  const { code, approach, time, space, lang } = body
  let s = meta.solutions.find((x) => x.file === file)
  if (!s) { s = { file, lang: lang || path.extname(file).slice(1), approach: '', time: '', space: '' }; meta.solutions.push(s) }
  if (approach !== undefined) s.approach = approach
  if (time !== undefined) s.time = time
  if (space !== undefined) s.space = space
  if (typeof code === 'string') await fs.writeFile(path.join(dir(slug), file), code)
  else await fs.writeFile(path.join(dir(slug), file), await fs.readFile(path.join(dir(slug), file), 'utf8').catch(() => ''))
  await save(slug, meta)
  return meta
}

export async function removeSolution(slug, file) {
  safeFile(file)
  const { meta } = await get(slug)
  meta.solutions = meta.solutions.filter((x) => x.file !== file)
  await fs.rm(path.join(dir(slug), file), { force: true })
  await save(slug, meta)
  return meta
}

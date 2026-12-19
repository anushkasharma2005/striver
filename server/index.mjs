import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as store from './store.mjs'
import * as runner from './runner.mjs'
import { describe } from './harness.mjs'

const PORT = process.env.PORT || 4000
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }

const readBody = (req) => new Promise((res, rej) => {
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => { try { res(b ? JSON.parse(b) : {}) } catch (e) { rej(Object.assign(e, { status: 400 })) } })
})

const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, 'localhost:5173', '127.0.0.1:5173'])
function guard(req) {
  const origin = req.headers.origin
  if (!HOSTS.has(req.headers.host || '')) throw Object.assign(new Error('bad host'), { status: 403 })
  if (origin && !HOSTS.has(origin.replace(/^https?:\/\//, ''))) throw Object.assign(new Error('bad origin'), { status: 403 })
  if (req.method !== 'GET' && req.method !== 'DELETE' && !/application\/json/.test(req.headers['content-type'] || ''))
    throw Object.assign(new Error('json only'), { status: 415 })
}

async function api(req, res, parts) {
  guard(req)
  // parts: after /api
  const [kind, slug, sub, file] = parts
  if (kind !== 'problems') throw Object.assign(new Error('not found'), { status: 404 })
  const m = req.method
  if (!slug) {
    if (m === 'GET') return store.list()
    if (m === 'POST') return store.create(await readBody(req))
  } else if (!sub) {
    if (m === 'GET') return store.get(slug)
    if (m === 'PUT') return store.update(slug, await readBody(req))
    if (m === 'DELETE') return store.remove(slug).then(() => ({ ok: true }))
  } else if (sub === 'tests' && m === 'PUT') {
    return store.saveTests(slug, (await readBody(req)).tests || [])
  } else if (sub === 'examples' && m === 'POST') {
    const { statement } = await store.get(slug)
    const lc = await store.readLc(slug)
    return runner.exampleTests(describe(lc), lc, statement)
  } else if (sub === 'run' && m === 'POST') {
    const b = await readBody(req)
    return runner.run(slug, String(b.file || ''), Array.isArray(b.tests) ? b.tests : [])
  } else if (sub === 'solutions' && file) {
    if (m === 'PUT') return store.putSolution(slug, file, await readBody(req))
    if (m === 'DELETE') return store.removeSolution(slug, file)
  }
  throw Object.assign(new Error('not found'), { status: 404 })
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  try {
    if (parts[0] === 'api') {
      const out = await api(req, res, parts.slice(1))
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify(out))
    }
    // static (production build)
    let f = path.join(DIST, url.pathname === '/' ? 'index.html' : url.pathname)
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html')
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('run `npm run build` first, or use `npm run dev`') }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' })
    fs.createReadStream(f).pipe(res)
  } catch (e) {
    res.writeHead(e.status || 500, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: e.message }))
  }
}).listen(PORT, '127.0.0.1', () => console.log(`striver api on http://localhost:${PORT}`))

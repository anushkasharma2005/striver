import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as store from './store.mjs'
import { describe, cppSource, pySource } from './harness.mjs'

const MAX_OUT = 1_000_000
const trunc = (s, n = 4000) => (s.length > n ? s.slice(0, n) + '\n…(truncated)' : s)

function exec(cmd, args, { input = '', timeout = 5000, cwd } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now()
    const c = spawn(cmd, args, { cwd, detached: true, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = '', err = '', timedOut = false
    c.stdout.on('data', (d) => { if (out.length < MAX_OUT) out += d })
    c.stderr.on('data', (d) => { if (err.length < 100_000) err += d })
    c.stdin.on('error', () => {})
    c.stdin.end(input)
    const kill = () => { try { process.kill(-c.pid, 'SIGKILL') } catch {} }
    const timer = setTimeout(() => { timedOut = true; kill() }, timeout)
    c.on('close', (code) => { clearTimeout(timer); kill(); resolve({ code, out, err, timedOut, ms: Date.now() - t0 }) })
    c.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out, err: String(e), timedOut, ms: 0 }) })
  })
}

// ---- output comparison: JSON-aware, numbers within 1e-5, otherwise whitespace-token compare
function same(got, want) {
  const g = got.trim(), w = want.trim()
  if (g === w) return true
  try {
    const eq = (a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(b))
      if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => eq(x, b[i]))
      if (a && b && typeof a === 'object' && typeof b === 'object') { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => eq(a[x], b[x])) }
      return a === b
    }
    return eq(JSON.parse(g), JSON.parse(w))
  } catch {
    return g.split(/\s+/).join(' ') === w.split(/\s+/).join(' ')
  }
}

const RAW = { cpp: 'cpp', c: 'c', py: 'py', js: 'js', rs: 'rs' }

export async function run(slug, file, tests) {
  const lang = path.extname(file).slice(1)
  const code = await fs.readFile(store.solutionPath(slug, file), 'utf8')
  const lc = await store.readLc(slug)
  const d = describe(lc)
  const leet = d?.mode === 'leetcode' && (lang === 'cpp' || lang === 'py')
  if (!leet && !RAW[lang]) return { error: `running ${lang} isn't supported yet` }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'striver-'))
  try {
    let compile = null, cmd
    if (lang === 'cpp' || lang === 'c') {
      const src = path.join(dir, lang === 'cpp' ? 'main.cpp' : 'main.c')
      await fs.writeFile(src, leet ? cppSource(d, code) : code)
      compile = lang === 'cpp' ? ['g++', ['-O2', '-std=c++17', '-o', 'prog', src]] : ['gcc', ['-O2', '-o', 'prog', src, '-lm']]
      cmd = ['./prog']
    } else if (lang === 'py') {
      await fs.writeFile(path.join(dir, 'solution.py'), code)
      await fs.writeFile(path.join(dir, 'main.py'), leet ? pySource(d) : code)
      cmd = ['python3', 'main.py']
    } else if (lang === 'js') {
      await fs.writeFile(path.join(dir, 'main.js'), code); cmd = ['node', 'main.js']
    } else {
      await fs.writeFile(path.join(dir, 'main.rs'), code)
      compile = ['rustc', ['-O', '-o', 'prog', path.join(dir, 'main.rs')]]; cmd = ['./prog']
    }
    if (compile) {
      const c = await exec(compile[0], compile[1], { cwd: dir, timeout: 90_000 })
      if (c.code !== 0) return { compileError: trunc(c.err.replaceAll(dir + '/', '')) }
    }
    const results = []
    for (const t of tests.slice(0, 50)) {
      // 4 GB address-space cap, 10 s cpu cap as a backstop to the wall-clock timeout
      const r = await exec('bash', ['-c', 'ulimit -v 4000000 -t 10; exec "$@"', '_', ...cmd], { cwd: dir, input: t.input.endsWith('\n') ? t.input : t.input + '\n', timeout: 5000 })
      const hasExpected = (t.expected ?? '').trim() !== ''
      let status
      if (r.timedOut) status = 'timeout'
      else if (r.code !== 0) status = 'error'
      else if (!hasExpected) status = 'ran'
      else status = same(r.out, t.expected) ? 'pass' : 'fail'
      results.push({ status, output: trunc(r.out.trim(), 20_000), stderr: trunc(r.err.replaceAll(dir + '/', '')), ms: r.ms })
    }
    return { results }
  } finally {
    fs.rm(dir, { recursive: true, force: true })
  }
}

// ---- turn LeetCode's example inputs + the statement's "Output:" lines into test cases
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')

export function exampleTests(d, lc, statementHtml) {
  const n = d?.params.length || 0
  if (!n || !lc?.exampleTestcases) return []
  const lines = lc.exampleTestcases.split('\n').filter((l) => l.trim())
  const inputs = []
  for (let i = 0; i + n <= lines.length; i += n) inputs.push(lines.slice(i, i + n).join('\n'))
  const text = decode((statementHtml || '').replace(/<[^>]+>/g, ''))
  const outs = [...text.matchAll(/Output:?[ \t]*([^\n]*)/g)].map((m) => m[1].trim())
  const useOuts = outs.length === inputs.length
  return inputs.map((input, i) => ({ input, expected: useOuts ? outs[i] : '' }))
}

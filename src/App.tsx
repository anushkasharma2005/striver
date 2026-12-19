import { useCallback, useEffect, useState } from 'react'
import { api, Meta } from './api'
import Home from './Home'
import Problem from './Problem'

const useHash = () => {
  const [h, setH] = useState(location.hash)
  useEffect(() => {
    const f = () => setH(location.hash)
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h
}

export default function App() {
  const [list, setList] = useState<Meta[] | null>(null)
  const hash = useHash()
  const reload = useCallback(() => api.list().then(setList), [])
  useEffect(() => { reload() }, [reload])

  const slug = hash.startsWith('#/p/') ? decodeURIComponent(hash.slice(4)) : null
  if (!list) return <div className="empty">…</div>
  return (
    <div className="shell">
      <header>
        <a href="#/" className="logo">striver</a>
      </header>
      {slug ? <Problem key={slug} slug={slug} onChange={reload} /> : <Home list={list} reload={reload} />}
    </div>
  )
}

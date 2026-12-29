import { useEffect, useRef, useState } from 'react'

let mermaidPromise = null
// Mermaid bundles every diagram type (flowchart, sequence, etc.) behind one
// import, and we only ever render gantt charts here — dynamic import keeps
// that ~1MB out of the main bundle until this component actually mounts.
function loadMermaid() {
  if (!mermaidPromise) mermaidPromise = import('mermaid').then(m => m.default)
  return mermaidPromise
}

let initialized = false
function ensureInit(mermaid) {
  if (initialized) return
  mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    themeVariables: {
      background: '#111827',
      primaryColor: '#059669',
      primaryTextColor: '#f9fafb',
      primaryBorderColor: '#1f2937',
      lineColor: '#4b5563',
      secondaryColor: '#d97706',
      tertiaryColor: '#111827',
      fontFamily: '-apple-system, Segoe UI, Roboto, Arial, sans-serif',
    },
    gantt: { fontSize: 12, barHeight: 22, barGap: 6, topPadding: 40, leftPadding: 140 },
  })
  initialized = true
}

let renderSeq = 0

export default function GanttChart({ source }) {
  const containerRef = useRef(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    loadMermaid().then(mermaid => {
      if (cancelled) return
      ensureInit(mermaid)
      const id = `gantt-${++renderSeq}`
      return mermaid.render(id, source)
        .then(({ svg }) => { if (!cancelled && containerRef.current) { containerRef.current.innerHTML = svg; setError(null) } })
    }).catch(err => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [source])

  if (error) return <div className="text-red-400 text-sm font-mono whitespace-pre-wrap">Gantt syntax error: {error}</div>
  return <div ref={containerRef} />
}

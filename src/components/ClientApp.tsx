'use client'
import { useEffect, useMemo, useState } from 'react'
import Editor from '@/src/components/CodeEditor'
import ArrayVisualizer from '@/src/components/ArrayVisualizer'
import PlayerControls from '@/src/components/PlayerControls'
import { runUserCode } from '@/src/engine/runUserCode'
import type { TraceEvent } from '@/src/engine/trace'

const DEFAULT_CODE = `
function algo(arr, tracer) {
  // Example: bubble sort using the guided tracer API
  for (let i = 0; i < arr.length; i++) {
    for (let j = 0; j < arr.length - i - 1; j++) {
      tracer.compare(j, j+1, arr)
      if (arr[j] > arr[j+1]) {
        const t = arr[j]; arr[j] = arr[j+1]; arr[j+1] = t
        tracer.swap(j, j+1, arr)
      }
    }
  }
  return arr
}
`

export default function ClientApp() {
  const [code, setCode] = useState(DEFAULT_CODE)
  const [inputText, setInputText] = useState('5,3,8,1')
  const inputArray = useMemo(() => (
    inputText.split(',').map(s => Number(s.trim())).filter(n => Number.isFinite(n))
  ), [inputText])

  const [steps, setSteps] = useState<TraceEvent[]>([])
  const [step, setStep] = useState(0)
  const [status, setStatus] = useState<string>('')
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(4) // steps per second
  const [parseStatus, setParseStatus] = useState<string>('')
  const [parsePreview, setParsePreview] = useState<string>('')
  const [parseStats, setParseStats] = useState<{ nodeCount: number } | null>(null)

  const handleRun = async () => {
    setStatus('Running...')
    setStep(0)
    setPlaying(false)
    try {
      const out = await runUserCode(code, inputArray)
      setSteps(out)
      setStatus(`OK: ${out.length} steps`)
    } catch (e: any) {
      setSteps([])
      setStatus(`Error: ${e.message}`)
    }
  }

  const handleParse = async () => {
    setParseStatus('Parsing with Tree-sitter...')
    setParsePreview('')
    setParseStats(null)
    try {
      // Dynamic import to avoid pulling parse/worker into the initial bundle
      const { parseWithTreeSitter } = await import('@/src/ast/parse')
      const { tree, stats } = await parseWithTreeSitter(code, 'javascript')
      setParseStats(stats)
      // Build a tiny preview: root type and first-level children types (up to 10)
      const childTypes = (tree.children || []).slice(0, 10).map((c: any) => c.type)
      const preview = `root: ${tree.type}  |  children[0..${childTypes.length}): ${childTypes.join(', ')}`
      setParsePreview(preview)
      setParseStatus('Parsed OK')
    } catch (e: any) {
      let msg = String(e?.message || e)
      if (/Missing grammar/.test(msg)) {
        msg += ' — Please place the required WASM grammar files under public/grammars (tree-sitter-javascript.wasm, tree-sitter-typescript.wasm).'
      }
      setParseStatus(`Parse error: ${msg}`)
    }
  }

  const current = steps[step]
  const array = current?.array ?? inputArray
  const highlight = current && 'i' in current && 'j' in current
    ? [(current as any).i, (current as any).j]
    : []

  // Autoplay effect
  useEffect(() => {
    if (!playing) return
    if (steps.length === 0) return
    if (step >= Math.max(steps.length - 1, 0)) { setPlaying(false); return }
    const interval = Math.max(10, Math.floor(1000 / Math.max(0.1, speed)))
    const id = setInterval(() => {
      setStep(s => {
        const next = s + 1
        if (next >= Math.max(steps.length - 1, 0)) {
          clearInterval(id)
          return Math.max(steps.length - 1, 0)
        }
        return next
      })
    }, interval)
    return () => clearInterval(id)
  }, [playing, speed, step, steps.length])

  // Metrics and captions
  const totals = useMemo(() => {
    let compares = 0, swaps = 0, sets = 0
    for (const ev of steps) {
      if (ev.type === 'compare') compares++
      else if (ev.type === 'swap') swaps++
      else if (ev.type === 'set') sets++
    }
    return { compares, swaps, sets }
  }, [steps])

  const caption = useMemo(() => {
    const ev = current
    if (!ev) return ''
    switch (ev.type) {
      case 'compare': return `Compared indices ${ev.i} and ${ev.j}`
      case 'swap': return `Swapped indices ${ev.i} and ${ev.j}`
      case 'set': return `Set index ${ev.i} to ${ev.value}`
      case 'pointer': return `Pointer ${ev.name} -> ${ev.index}`
      case 'log': return ev.message
      default: return ''
    }
  }, [current])

  return (
    <main style={{ padding: 24, display: 'grid', gap: 20 }}>
      <h1>Algorithm Tutor (MVP)</h1>

      <label>
        Input array:
        <input value={inputText} onChange={e => setInputText(e.target.value)} style={{ marginLeft: 8 }} />
      </label>

      <Editor code={code} onChange={setCode} />

      <div>
        <ArrayVisualizer array={array} highlight={highlight as number[]} />
      </div>

      <PlayerControls
        step={step}
        max={Math.max(steps.length - 1, 0)}
        onNext={() => setStep(s => Math.min(s + 1, Math.max(steps.length - 1, 0)))}
        onPrev={() => setStep(s => Math.max(s - 1, 0))}
        onReset={() => setStep(0)}
        handleRun={handleRun}
        playing={playing}
        onPlayToggle={() => setPlaying(p => !p)}
        speed={speed}
        onSpeedChange={setSpeed}
        onJump={(v) => setStep(v)}
      />

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button onClick={handleParse}>Parse (Tree-sitter)</button>
        {parseStatus && <span>{parseStatus}</span>}
        {parseStats && <span>Nodes: {parseStats.nodeCount}</span>}
      </div>
      {parsePreview && (
        <pre style={{ background: '#111', color: '#ccc', padding: 8, whiteSpace: 'pre-wrap' }}>{parsePreview}</pre>
      )}

      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <strong>{status}</strong>
        <span>Comparisons: {totals.compares}</span>
        <span>Swaps: {totals.swaps}</span>
        <span>Sets: {totals.sets}</span>
      </div>

      {caption && (
        <div style={{ fontStyle: 'italic', color: '#666' }}>{caption}</div>
      )}
    </main>
  )
}

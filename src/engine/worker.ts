/// <reference lib="webworker" />
import { Tracer } from './trace'

type InMsg = { type: 'run'; code: string; input: number[] }
type OutMsg =
  | { type: 'ok'; steps: any[] }
  | { type: 'error'; error: string }

const ctx: DedicatedWorkerGlobalScope = self as any

function withTimeout<T>(ms: number, work: () => T): T {
  const start = Date.now()
  const check = () => { if (Date.now() - start > ms) throw new Error('Timeout') }

  const res = work();

  check();

  return res;
}

ctx.onmessage = (e: MessageEvent<InMsg>) => {
  const { type, code, input } = e.data
  if (type !== 'run') return

  try {
    // Expanded denylist for browser/node APIs we don't want inside the sandboxed function
    const banned = /(\bimport\b|\beval\b|\bFunction\b|\bfetch\b|XMLHttpRequest|WebSocket|postMessage|onmessage|self\W|setTimeout|setInterval|globalThis|window|document|Atomics|SharedArrayBuffer|navigator|localStorage)/
    if (banned.test(code)) throw new Error('Forbidden constructs in code');

    const tracer = new Tracer()

    const factory = new Function(
      'tracer',
      `"use strict";\n${code}\n;return (typeof algo==='function'? algo : null);`
    ) as (t: Tracer) => ((arr: number[], t: Tracer) => any) | null

    const fn = factory(tracer)
    if (!fn) throw new Error('Please define function algo(arr, tracer) { ... }')

    const arr = Array.isArray(input) ? input.slice() : []
    // Input caps for safety
    const MAX_LEN = 5000
    if (arr.length > MAX_LEN) throw new Error(`Input too large (max length ${MAX_LEN})`)
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i]
      if (!Number.isFinite(v)) throw new Error('Input must be an array of finite numbers')
      if (Math.abs(v) > 1e12) throw new Error('Input values are too large in magnitude')
    }

    withTimeout(2000, () => fn(arr, tracer))

    ctx.postMessage({ type: 'ok', steps: tracer.steps.slice() } satisfies OutMsg)
  } catch (err: any) {
    ctx.postMessage({ type: 'error', error: String(err?.message || err) } satisfies OutMsg)
  }
}
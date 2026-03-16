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
    const banned = /(\bimport\b|\beval\b|\bFunction\b|\bfetch\b|XMLHttpRequest|WebSocket|postMessage|onmessage|self\W)/
    if (banned.test(code)) throw new Error('Forbidden constructs in code');

    const tracer = new Tracer()

    const MAX_STEPS = 50000
    const origPush = tracer.steps.push.bind(tracer.steps)
    tracer.steps.push = (...args: any[]) => {
      if (tracer.steps.length >= MAX_STEPS) throw new Error('Step quota exceeded')
      return origPush(...args)
    }

    const factory = new Function(
      'tracer',
      `"use strict";\n${code}\n;return (typeof algo==='function'? algo : null);`
    ) as (t: Tracer) => ((arr: number[], t: Tracer) => any) | null

    const fn = factory(tracer)
    if (!fn) throw new Error('Please define function algo(arr, tracer) { ... }')

    const arr = Array.isArray(input) ? input.slice() : []

    withTimeout(2000, () => fn(arr, tracer))

    ctx.postMessage({ type: 'ok', steps: tracer.steps.slice() } satisfies OutMsg)
  } catch (err: any) {
    ctx.postMessage({ type: 'error', error: String(err?.message || err) } satisfies OutMsg)
  }
}
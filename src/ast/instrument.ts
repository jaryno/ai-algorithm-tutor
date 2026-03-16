export async function instrumentCode(code: string): Promise<{ code: string; hints?: any }> {
  const worker = new Worker('/workers/instrument-worker.mjs', { type: 'module' } as any)
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { try { worker.terminate() } catch {} ; reject(new Error('Instrumentation timeout')) }, 8000)
    const fail = (msg: string) => { clearTimeout(t); try { worker.terminate() } catch {}; reject(new Error(msg)) }
    worker.onerror = (e: any) => fail(`Instrument worker error: ${e?.message || e}`)
    worker.onmessageerror = (e: any) => fail(`Instrument worker message error: ${e?.message || e}`)
    worker.onmessage = (e: MessageEvent<any>) => {
      clearTimeout(t)
      try { worker.terminate() } catch {}
      const msg = e.data
      if (msg?.type === 'ok') {
        resolve({ code: String(msg.codeInstrumented || ''), hints: msg.hints })
      } else {
        fail(String(msg?.error || 'Instrumentation failed'))
      }
    }
    worker.postMessage({ type: 'instrument', code })
  })
}

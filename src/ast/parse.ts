export type TSitterLang = 'javascript' | 'typescript'

export type TSitterTree = {
  type: string
  start: { row: number; column: number }
  end: { row: number; column: number }
  children: TSitterTree[]
}

export async function parseWithTreeSitter(code: string, language: TSitterLang): Promise<{ tree: TSitterTree; stats: { nodeCount: number } }> {
  const worker = new Worker(new URL('./parseWorker.ts', import.meta.url))
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { worker.terminate(); reject(new Error('Parse timeout')) }, 8000)
    worker.onmessage = (e: MessageEvent<any>) => {
      clearTimeout(t)
      worker.terminate()
      const msg = e.data
      if (msg?.type === 'ok') resolve({ tree: msg.tree as TSitterTree, stats: msg.stats as { nodeCount: number } })
      else reject(new Error(String(msg?.error || 'Parse failed')))
    }
    worker.postMessage({ type: 'parse', language, code })
  })
}

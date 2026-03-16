import type { TraceEvent } from './trace'

export function runUserCode(code: string, input: number[]): Promise<TraceEvent[]> {

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url))

    const timeout = setTimeout(() => {
      worker.terminate()
      reject(new Error('Execution timed out'))
    }, 5000)

    worker.onmessage = (e: MessageEvent<any>) => {
      const msg = e.data
      if (msg.type === 'ok') {
        clearTimeout(timeout)
        worker.terminate()
        resolve(msg.steps as TraceEvent[])
      } else if (msg.type === 'error') {
        clearTimeout(timeout)
        worker.terminate()
        reject(new Error(msg.error))
      }
    }

    worker.postMessage({ type: 'run', code, input })
  })
}
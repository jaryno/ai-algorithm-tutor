export type TraceEvent =
  | { type: 'compare'; i: number; j: number; array: number[] }
  | { type: 'swap';    i: number; j: number; array: number[] }
  | { type: 'set';     i: number; value: number; array: number[] }
  | { type: 'pointer'; name: string; index: number; array: number[] }
  | { type: 'log';     message: string; array: number[] };

export class Tracer {
  steps: TraceEvent[] = []
  private snap(a: number[]) { return [...a] }
  compare(i: number, j: number, a: number[]) {
    this.steps.push({ type: 'compare', i, j, array: this.snap(a) })
  }
  swap(i: number, j: number, a: number[]) {
    this.steps.push({ type: 'swap', i, j, array: this.snap(a) })
  }
  set(i: number, value: number, a: number[]) {
    this.steps.push({ type: 'set', i, value, array: this.snap(a) })
  }
  pointer(name: string, index: number, a: number[]) {
    this.steps.push({ type: 'pointer', name, index, array: this.snap(a) })
  }
  log(message: string, a: number[]) {
    this.steps.push({ type: 'log', message, array: this.snap(a) })
  }
}
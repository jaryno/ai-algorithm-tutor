export type TraceEvent =
  | { type: 'compare'; i: number; j: number; array: number[]; highlight?: { start: { row: number; column: number }; end: { row: number; column: number } } }
  | { type: 'swap';    i: number; j: number; array: number[]; highlight?: { start: { row: number; column: number }; end: { row: number; column: number } } }
  | { type: 'set';     i: number; value: number; array: number[]; highlight?: { start: { row: number; column: number }; end: { row: number; column: number } } }
  | { type: 'pointer'; name: string; index: number; array: number[]; highlight?: { start: { row: number; column: number }; end: { row: number; column: number } } }
  | { type: 'log';     message: string; array: number[]; highlight?: { start: { row: number; column: number }; end: { row: number; column: number } } };

export class Tracer {
  steps: TraceEvent[] = []
  private snap(a: number[]) { return [...a] }
  private static readonly MAX_STEPS = 50_000
  private add(e: TraceEvent) {
    if (this.steps.length >= Tracer.MAX_STEPS) {
      throw new Error('Step quota exceeded')
    }
    this.steps.push(e)
  }
  compare(i: number, j: number, a: number[], highlight?: { start: { row: number; column: number }; end: { row: number; column: number } }) {
    this.add({ type: 'compare', i, j, array: this.snap(a), highlight })
  }
  swap(i: number, j: number, a: number[], highlight?: { start: { row: number; column: number }; end: { row: number; column: number } }) {
    this.add({ type: 'swap', i, j, array: this.snap(a), highlight })
  }
  set(i: number, value: number, a: number[], highlight?: { start: { row: number; column: number }; end: { row: number; column: number } }) {
    this.add({ type: 'set', i, value, array: this.snap(a), highlight })
  }
  pointer(name: string, index: number, a: number[], highlight?: { start: { row: number; column: number }; end: { row: number; column: number } }) {
    this.add({ type: 'pointer', name, index, array: this.snap(a), highlight })
  }
  log(message: string, a: number[], highlight?: { start: { row: number; column: number }; end: { row: number; column: number } }) {
    this.add({ type: 'log', message, array: this.snap(a), highlight })
  }
}
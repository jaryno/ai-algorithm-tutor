export type Step = {
  array: number[]
}

export class Tracer {
  steps: Step[] = []

  record(array: number[]) {
    this.steps.push({
      array: [...array]
    })
  }
}
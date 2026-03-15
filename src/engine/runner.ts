import { Tracer } from "./tracer"

export function bubbleSort(arr: number[], tracer: Tracer) {
  const a = [...arr]

  tracer.record(a)

  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a.length - i - 1; j++) {

      if (a[j] > a[j + 1]) {
        const t = a[j]
        a[j] = a[j + 1]
        a[j + 1] = t

        tracer.record(a)
      }

    }
  }

  return tracer.steps
}
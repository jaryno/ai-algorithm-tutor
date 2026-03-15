import { Tracer } from "./tracer"

export function runUserCode(code: string){

  const tracer = new Tracer()

  const fn = new Function(
    "tracer",
    `
      ${code}
      
      return bubbleSort
    `
  )(tracer)

  const arr = [5,3,8,1]

  fn(arr, tracer)

  console.log(tracer, fn)

  return tracer.steps
}
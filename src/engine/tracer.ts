export type Step = {
  type: "compare" | "swap"
  array: number[]
  i?: number
  j?: number
}

export class Tracer {

  steps: Step[] = []

  compare(i:number, j:number, arr:number[]){
    this.steps.push({
      type:"compare",
      i,
      j,
      array:[...arr]
    })
  }

  swap(i:number, j:number, arr:number[]){
    this.steps.push({
      type:"swap",
      i,
      j,
      array:[...arr]
    })
  }

}
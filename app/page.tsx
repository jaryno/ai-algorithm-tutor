"use client"

import { useState } from "react"
import CodeEditor from "@/src/components/CodeEditor"
import { bubbleSort } from "@/src/engine/runner"
import { Tracer } from "@/src/engine/tracer"
import ArrayVisualizer from "@/src/components/ArrayVisualizer"
import PlayerControls from "@/src/components/PlayerControls"

export default function Home() {

  const [code, setCode] = useState(
    `function bubbleSort(arr) {
 for(let i=0;i<arr.length;i++){
  for(let j=0;j<arr.length-i-1;j++){
   if(arr[j] > arr[j+1]){
    const t = arr[j]
    arr[j] = arr[j+1]
    arr[j+1] = t
   }
  }
 }
}`
  )

  const tracer = new Tracer()
  const steps = bubbleSort([5,3,8,1], tracer)

  const [step,setStep] = useState(0)

  return (

    <main style={{ padding: 40 }}>

      <h1>Algorithm Tutor</h1>

      <CodeEditor
        code={code}
        onChange={setCode}
      />

      <div style={{ marginTop: 40 }}>
        <ArrayVisualizer array={steps[step].array} />
      </div>

      <PlayerControls
        step={step}
        max={steps.length-1}
        onNext={()=>setStep(s => Math.min(s+1, steps.length-1))}
      />

    </main>

  )
}
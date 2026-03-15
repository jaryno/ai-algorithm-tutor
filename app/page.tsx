"use client"

import { useState } from "react"
import CodeEditor from "@/src/components/CodeEditor"
import ArrayVisualizer from "@/src/components/ArrayVisualizer"
import PlayerControls from "@/src/components/PlayerControls"
import { runUserCode } from "@/src/engine/runUserCode"

export default function Home() {

  const [code, setCode] = useState(
`
  function bubbleSort(arr, tracer) {
   for(let i=0;i<arr.length;i++){
    for(let j=0;j<arr.length-i-1;j++){
     tracer.compare(j, j+1, arr)
  
     if(arr[j] > arr[j+1]){
      const t = arr[j]
      arr[j] = arr[j+1]
      arr[j+1] = t
  
      tracer.swap(j, j+1, arr)
     }
   }
  }
}
    `
  )

  const steps = runUserCode(code)

  const [step, setStep] = useState(0)

  const handleRun = () => {
    const steps = runUserCode(code)
    // setSteps(steps)
    setStep(0)
  }

  return (

    <main style={{ padding: 40 }}>

      <h1>Algorithm Tutor</h1>

      <CodeEditor
        code={code}
        onChange={setCode}
      />

      <div style={{ marginTop: 40 }}>
        <ArrayVisualizer
          array={steps[step]?.array || []}
          highlight={[steps[step]?.i ?? 0, steps[step]?.j ?? 0]}
        />
      </div>

      <PlayerControls
        step={step}
        max={steps.length-1}
        onNext={()=>setStep(s => Math.min(s+1, steps.length-1))}
        handleRun={handleRun}
      />

    </main>

  )
}
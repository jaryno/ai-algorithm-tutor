type Props = {
  step: number
  max: number
  onNext: () => void
  handleRun: () => void
}

export default function PlayerControls({ step, max, onNext, handleRun }: Props) {



  return (
    <div style={{ marginTop: 20 }}>

      <button onClick={handleRun}>
        Run
      </button>

      <button onClick={onNext}>
        Next step
      </button>

      <span style={{ marginLeft: 10 }}>
        {step}/{max}
      </span>

    </div>
  )
}
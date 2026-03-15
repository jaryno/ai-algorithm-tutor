type Props = {
  step: number
  max: number
  onNext: () => void
}

export default function PlayerControls({ step, max, onNext }: Props) {

  return (
    <div style={{ marginTop: 20 }}>

      <button onClick={onNext}>
        Next step
      </button>

      <span style={{ marginLeft: 10 }}>
        {step}/{max}
      </span>

    </div>
  )
}
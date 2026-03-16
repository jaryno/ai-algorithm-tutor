type Props = {
  step: number
  max: number
  onNext: () => void
  onPrev: () => void
  onReset: () => void
  handleRun: () => void
  // New props for autoplay & speed and jumping
  playing: boolean
  onPlayToggle: () => void
  speed: number
  onSpeedChange: (v: number) => void
  onJump: (v: number) => void
}

export default function PlayerControls({ step, max, onNext, onPrev, onReset, handleRun, playing, onPlayToggle, speed, onSpeedChange, onJump }: Props) {
  return (
    <div style={{ marginTop: 20, display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button onClick={handleRun}>Run</button>
        <button onClick={onPrev} disabled={step <= 0}>Prev</button>
        <button onClick={onNext} disabled={step >= max}>Next</button>
        <button onClick={onReset}>Reset</button>
        <button onClick={onPlayToggle} disabled={max <= 0}>{playing ? 'Pause' : 'Play'}</button>
        <span style={{ marginLeft: 10 }}>{step}/{max}</span>
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          Step:
          <input
            type="range"
            min={0}
            max={Math.max(max, 0)}
            value={Math.min(step, Math.max(max, 0))}
            onChange={(e) => onJump(Number(e.target.value))}
            style={{ width: 240 }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          Speed (steps/s):
          <input
            type="number"
            min={0.1}
            max={20}
            step={0.1}
            value={Number.isFinite(speed) ? speed : 1}
            onChange={(e) => onSpeedChange(Math.max(0.1, Math.min(20, Number(e.target.value) || 0.1)))}
            style={{ width: 80 }}
          />
        </label>
      </div>
    </div>
  )
}
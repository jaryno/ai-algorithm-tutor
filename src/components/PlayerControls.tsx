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
    <div style={{ marginTop: 20, display: 'grid', gap: 8 }} data-testid="controls">
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button onClick={handleRun} data-testid="btn-run">Run</button>
        <button onClick={onPrev} disabled={step <= 0} data-testid="btn-prev">Prev</button>
        <button onClick={onNext} disabled={step >= max} data-testid="btn-next">Next</button>
        <button onClick={onReset} data-testid="btn-reset">Reset</button>
        <button onClick={onPlayToggle} disabled={max <= 0} data-testid="btn-play">{playing ? 'Pause' : 'Play'}</button>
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
            data-testid="step-range"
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
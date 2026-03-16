type Props = {
  array: number[]
  highlight?: number[]
}

export default function ArrayVisualizer({ array, highlight }: Props) {
  return (
    <div style={{ display: 'flex', gap: 8 }} data-testid="array">
      {array.map((v, i) => (
        <div
          data-testid="array-bar"
          key={i}
          style={{
            height: v * 20,
            width: 40,
            background: highlight?.includes(i) ? 'red' : 'steelblue',
            color: 'white',
            display: 'flex',
            alignItems: 'end',
            justifyContent: 'center',
          }}
        >
          {v}
        </div>
      ))}
    </div>
  )
}
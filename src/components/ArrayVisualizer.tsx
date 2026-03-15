type Props = {
  array: number[]
}

export default function ArrayVisualizer({ array }: Props) {

  return (
    <div style={{ display: "flex", gap: 8 }}>

      {array.map((v, i) => (
        <div
          key={i}
          style={{
            height: v * 20,
            width: 40,
            background: "#3b82f6",
            color: "white",
            display: "flex",
            alignItems: "end",
            justifyContent: "center"
          }}
        >
          {v}
        </div>
      ))}

    </div>
  )
}
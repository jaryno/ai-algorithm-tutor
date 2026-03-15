"use client"

import Editor from "@monaco-editor/react"

type Props = {
  code: string
  onChange: (value: string) => void
}

export default function CodeEditor({ code, onChange }: Props) {

  return (
    <div style={{ height: 400, border: "1px solid #ddd" }}>
      <Editor
        height="100%"
        defaultLanguage="javascript"
        value={code}
        onChange={(value) => onChange(value || "")}
        theme="vs-dark"
      />
    </div>
  )
}

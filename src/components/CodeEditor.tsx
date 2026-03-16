"use client"

import { useEffect, useRef } from "react"
import Editor from "@monaco-editor/react"

type Highlight = { start: { row: number; column: number }; end: { row: number; column: number } }

type Props = {
  code: string
  onChange: (value: string) => void
  // Optional highlight range (Tree-sitter 0-based positions)
  highlight?: Highlight
}

export default function CodeEditor({ code, onChange, highlight }: Props) {
  const editorRef = useRef<any>(null)
  const monacoRef = useRef<any>(null)
  const decorationIdsRef = useRef<string[]>([])

  // Apply Monaco decoration when highlight changes
  useEffect(() => {
    const editor = editorRef.current
    const monaco = monacoRef.current
    if (!editor || !monaco) return

    // Clear previous decorations
    decorationIdsRef.current = editor.deltaDecorations(decorationIdsRef.current, [])

    if (!highlight) return

    // Convert Tree-sitter 0-based positions to Monaco 1-based Range
    const sr = Math.max(0, highlight.start.row) + 1
    const sc = Math.max(0, highlight.start.column) + 1
    const er = Math.max(0, highlight.end.row) + 1
    const ec = Math.max(0, highlight.end.column) + 1

    // Ensure non-empty range
    const samePos = sr === er && sc === ec
    const range = new monaco.Range(sr, sc, er, samePos ? ec + 1 : ec)

    decorationIdsRef.current = editor.deltaDecorations(
      decorationIdsRef.current,
      [
        {
          range,
          options: {
            inlineClassName: "code-step-highlight",
            className: "code-step-line-highlight",
            isWholeLine: false,
          },
        },
      ]
    )

    // Reveal highlighted range in center (nice for autoplay)
    try {
      editor.revealRangeInCenter(range)
    } catch {}
  }, [highlight])

  return (
    <div style={{ height: 400, border: "1px solid #ddd", position: 'relative' }}>
      {/* Simple global styles for our Monaco decorations */}
      <style jsx global>{`
        .monaco-editor .code-step-highlight {
          background-color: rgba(255, 215, 0, 0.25);
          border-bottom: 1px solid rgba(255, 215, 0, 0.35);
        }
        .monaco-editor .code-step-line-highlight {
          background-color: rgba(255, 215, 0, 0.12);
        }
      `}</style>
      <Editor
        height="100%"
        defaultLanguage="javascript"
        value={code}
        onChange={(value) => onChange(value || "")}
        theme="vs-dark"
        onMount={(editor, monaco) => {
          editorRef.current = editor
          monacoRef.current = monaco
        }}
      />
    </div>
  )
}

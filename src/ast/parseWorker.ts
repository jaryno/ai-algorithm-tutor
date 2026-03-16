/// <reference lib="webworker" />
// IMPORTANT: Do not import 'web-tree-sitter' directly here, as its UMD wrapper
// references Node built-ins (fs/path) that break Turbopack client bundling.
// Instead, load the browser build at runtime via importScripts from a CDN or
// from /public. This keeps 'web-tree-sitter' out of the client bundle graph.
declare const WebTreeSitter: any

type InMsg = { type: 'parse'; language: 'javascript' | 'typescript'; code: string }
type Ok = { type: 'ok'; tree: any; stats: { nodeCount: number } }
type Err = { type: 'error'; error: string }

const ctx: DedicatedWorkerGlobalScope = self as any

let initialized = false
let parser: any
let jsLang: any | null = null
let tsLang: any | null = null

async function init() {
  if (initialized) return
  // Load the browser UMD for web-tree-sitter without bundling it.
  // Option A: CDN (default below). Option B: host a copy under /public/vendor and use that URL instead.
  if (typeof (self as any).WebTreeSitter === 'undefined') {
    // You can swap this URL to a self-hosted asset if preferred:
    // e.g., importScripts('/vendor/web-tree-sitter/tree-sitter.js')
    importScripts('https://cdn.jsdelivr.net/npm/web-tree-sitter@0.23.1/tree-sitter.js')
  }
  const WTS = (self as any).WebTreeSitter
  if (!WTS) throw new Error('Failed to load WebTreeSitter runtime')

  await WTS.init()
  parser = new WTS()
  // Load WASM grammars from public. Make sure these files exist:
  // /public/grammars/tree-sitter-javascript.wasm
  // /public/grammars/tree-sitter-typescript.wasm
  const [jsWasm, tsWasm] = await Promise.all([
    fetch('/grammars/tree-sitter-javascript.wasm').then(r => {
      if (!r.ok) throw new Error('Missing grammar: tree-sitter-javascript.wasm')
      return r.arrayBuffer()
    }),
    fetch('/grammars/tree-sitter-typescript.wasm').then(r => {
      if (!r.ok) throw new Error('Missing grammar: tree-sitter-typescript.wasm')
      return r.arrayBuffer()
    }),
  ])
  jsLang = await WTS.Language.load(jsWasm)
  tsLang = await WTS.Language.load(tsWasm)
  initialized = true
}

function serialize(node: any): any {
  // Keep only named children to keep payload small
  const children = node.namedChildren
  return {
    type: node.type,
    start: node.startPosition,
    end: node.endPosition,
    children: children.map(serialize),
  }
}

function countNodes(node: any): number {
  let n = 1
  if (node.children) for (const c of node.children) n += countNodes(c)
  return n
}

ctx.onmessage = async (e: MessageEvent<InMsg>) => {
  try {
    await init()
    const { code, language } = e.data
    parser.setLanguage(language === 'typescript' ? (tsLang as any) : (jsLang as any))
    const tree = parser.parse(code || '')
    const json = serialize(tree.rootNode)
    const stats = { nodeCount: countNodes(json) }
    ctx.postMessage({ type: 'ok', tree: json, stats } as Ok)
  } catch (err: any) {
    ctx.postMessage({ type: 'error', error: String(err?.message || err) } as Err)
  }
}

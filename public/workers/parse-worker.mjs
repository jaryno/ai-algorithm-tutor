// Module Worker that uses the ES module build of web-tree-sitter.
// It imports the ESM directly from your public vendor folder (no CDN).
// Required files (served from your app origin):
//   - /vendor/web-tree-sitter/web-tree-sitter.js (ESM)
//   - /vendor/web-tree-sitter/web-tree-sitter.wasm (runtime wasm)
//   - /grammars/tree-sitter-javascript.wasm (language wasm)
//   - (optional) /grammars/tree-sitter-typescript.wasm

/* eslint-disable no-restricted-globals */

// Import the ESM build from your public vendor folder.
import * as WTS from '/vendor/web-tree-sitter/web-tree-sitter.js'
const Parser = WTS.Parser
const Language = (WTS.Language || (Parser && Parser.Language))

let initialized = false
let parser /** @type {import('/vendor/web-tree-sitter/tree-sitter.js').Parser} */
let jsLang = null
let tsLang = null

async function init() {
  if (initialized) return
  if (!Parser) throw new Error('web-tree-sitter: Parser not found in ESM (/vendor/web-tree-sitter/web-tree-sitter.js)')
  // Always use the self-hosted runtime wasm
  await Parser.init({ locateFile: () => '/vendor/web-tree-sitter/web-tree-sitter.wasm' })
  parser = new Parser()
  initialized = true
}

function serialize(node) {
  const children = node.namedChildren || []
  return {
    type: node.type,
    start: node.startPosition,
    end: node.endPosition,
    children: children.map(serialize),
  }
}

function countNodes(n) {
  let c = 1
  if (n.children) for (const ch of n.children) c += countNodes(ch)
  return c
}

self.onmessage = async (e) => {
  const data = e && e.data
  if (!data || data.type !== 'parse') return
  try {
    await init()
    const wantTs = data.language === 'typescript'
    if (wantTs) {
      if (!tsLang) {
        if (!Language && !(Parser && Parser.Language)) throw new Error('web-tree-sitter: Language API unavailable')
        // Load grammar directly by URL so the runtime performs the fetch; avoids ArrayBuffer → URL coercion bugs
        tsLang = await (Language || Parser.Language).load('/grammars/tree-sitter-typescript.wasm')
      }
      parser.setLanguage(tsLang)
    } else {
      if (!jsLang) {
        if (!Language && !(Parser && Parser.Language)) throw new Error('web-tree-sitter: Language API unavailable')
        // Load grammar directly by URL so the runtime performs the fetch; avoids ArrayBuffer → URL coercion bugs
        jsLang = await (Language || Parser.Language).load('/grammars/tree-sitter-javascript.wasm')
      }
      parser.setLanguage(jsLang)
    }
    const code = typeof data.code === 'string' ? data.code : ''
    const tree = parser.parse(code)
    const json = serialize(tree.rootNode)
    const stats = { nodeCount: countNodes(json) }
    self.postMessage({ type: 'ok', tree: json, stats })
  } catch (err) {
    self.postMessage({ type: 'error', error: String(err && err.message || err) })
  }
}

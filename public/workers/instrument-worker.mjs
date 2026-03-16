// Module Worker: auto-instrument JS user code with tracer.* calls using Tree-sitter
// Self-hosted ESM runtime and grammar WASMs
// Requires:
//   /vendor/web-tree-sitter/web-tree-sitter.js
//   /vendor/web-tree-sitter/web-tree-sitter.wasm
//   /grammars/tree-sitter-javascript.wasm

/* eslint-disable no-restricted-globals */

import * as WTS from '/vendor/web-tree-sitter/web-tree-sitter.js'
const Parser = WTS.Parser
const Language = (WTS.Language || (Parser && Parser.Language))

let initialized = false
let parser
let jsLang = null
let primaryArrayName = 'arr'
// Track inserted comparison emits to avoid duplicates for the same node/parent span
const insertedCompareKeys = new Set()

function detectAlgoSignature(src, root) {
  // Find function_declaration with name 'algo'
  let fn = null
  traverse(root, (node) => {
    if (node.type === 'function_declaration') {
      const nameNode = node.child(1) // function keyword (0), name (1)
      if (nameNode && nameNode.type === 'identifier') {
        const name = src.slice(nameNode.startIndex, nameNode.endIndex)
        if (name === 'algo') fn = node
      }
    }
  })
  if (!fn) return { fn: null, arrParam: 'arr', hasTracerParam: false }
  // parameters are in child field 'parameters'
  const params = child(fn, 'parameters')
  let arrParam = 'arr'
  let hasTracerParam = false
  if (params) {
    // parameters node like: ( parameters (identifier) (identifier) )
    const ids = []
    for (let i = 0; i < params.namedChildCount; i++) {
      const p = params.namedChild(i)
      if (p && p.type === 'identifier') ids.push(src.slice(p.startIndex, p.endIndex))
    }
    if (ids.length > 0) arrParam = ids[0]
    hasTracerParam = ids.includes('tracer')
  }
  return { fn, arrParam, hasTracerParam }
}

async function init() {
  if (initialized) return
  if (!Parser) throw new Error('web-tree-sitter: Parser not found in ESM (/vendor/web-tree-sitter/web-tree-sitter.js)')
  await Parser.init({ locateFile: () => '/vendor/web-tree-sitter/web-tree-sitter.wasm' })
  parser = new Parser()
  jsLang = await (Language || Parser.Language).load('/grammars/tree-sitter-javascript.wasm')
  initialized = true
}

// Utilities to work with node ranges on the original source text
function textSlice(src, node) {
  return src.slice(node.startIndex, node.endIndex)
}

function isType(node, type) { return node && node.type === type }

function child(node, field) {
  return node && typeof node.childForFieldName === 'function' ? node.childForFieldName(field) : null
}

function posLiteral(node) {
  const s = node.startPosition || { row: 0, column: 0 }
  const e = node.endPosition || { row: 0, column: 0 }
  return `{ start: { row: ${s.row}, column: ${s.column} }, end: { row: ${e.row}, column: ${e.column} } }`
}

// Collect edits as simple insertions { pos, text }
function applyEdits(src, edits) {
  // sort descending by position to keep offsets stable
  const sorted = edits.sort((a, b) => b.pos - a.pos)
  let out = src
  for (const e of sorted) {
    out = out.slice(0, e.pos) + e.text + out.slice(e.pos)
  }
  return out
}

// Simple walker
function traverse(node, visit) {
  visit(node)
  const n = node.namedChildCount
  for (let i = 0; i < n; i++) traverse(node.namedChild(i), visit)
}

function findParent(node, predicate) {
  let p = node.parent
  while (p) {
    if (predicate(p)) return p
    p = p.parent
  }
  return null
}

// Detect binary comparisons of two array subscripts on the same array identifier (assumes array is named 'arr')
function instrumentComparisons(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'binary_expression') return
    const left = child(node, 'left')
    const right = child(node, 'right')
    if (!isType(left, 'subscript_expression') || !isType(right, 'subscript_expression')) return
    const leftObj = child(left, 'object')
    const rightObj = child(right, 'object')
    if (!leftObj || !rightObj) return
    const arrNameL = textSlice(src, leftObj)
    const arrNameR = textSlice(src, rightObj)
    if (arrNameL !== arrNameR) return
    if (arrNameL !== arrName) return
    const leftIdx = child(left, 'index')
    const rightIdx = child(right, 'index')
    if (!leftIdx || !rightIdx) return
    // crude operator check (between left and right tokens)
    const opText = src.slice(left.endIndex, right.startIndex).trim()
    if (!/[<>!=]=?|===|!==/.test(opText)) return
    const iExpr = textSlice(src, leftIdx)
    const jExpr = textSlice(src, rightIdx)
    // Only insert before an if/while where this node is the condition, to avoid injecting inside expressions
    const parentIf = findParent(node, (p) => p.type === 'if_statement')
    if (parentIf) {
      const cond = child(parentIf, 'condition')
      if (cond && node.startIndex >= cond.startIndex && node.endIndex <= cond.endIndex) {
        const key = `if:${parentIf.startIndex}:${node.startIndex}-${node.endIndex}`
        if (insertedCompareKeys.has(key)) return
        const insert = `/*inst-compare*/ tracer.compare((${iExpr}), (${jExpr}), ${arrNameL}, ${posLiteral(node)});\n`
        edits.push({ pos: parentIf.startIndex, text: insert })
        insertedCompareKeys.add(key)
      }
      return
    }
    const parentWhile = findParent(node, (p) => p.type === 'while_statement')
    if (parentWhile) {
      const cond = child(parentWhile, 'condition')
      if (cond && node.startIndex >= cond.startIndex && node.endIndex <= cond.endIndex) {
        const key = `while:${parentWhile.startIndex}:${node.startIndex}-${node.endIndex}`
        if (insertedCompareKeys.has(key)) return
        const insert = `/*inst-compare*/ tracer.compare((${iExpr}), (${jExpr}), ${arrNameL}, ${posLiteral(node)});\n`
        edits.push({ pos: parentWhile.startIndex, text: insert })
        insertedCompareKeys.add(key)
      }
      return
    }
  })
}

// Instrument assignments to arr[index] with tracer.set(...)
function instrumentSets(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'assignment_expression') return
    const left = child(node, 'left')
    if (!isType(left, 'subscript_expression')) return
    // Only statements like: a[i] = ...; (expression_statement)
    if (!node.parent || node.parent.type !== 'expression_statement') return
    const obj = child(left, 'object')
    const idx = child(left, 'index')
    if (!obj || !idx) return
    const objName = textSlice(src, obj)
    if (objName !== arrName) return
    const iExpr = textSlice(src, idx)
    // Emit after assignment: tracer.set(i, arr[i], arr)
    const after = `; /*inst-set*/ tracer.set((${iExpr}), (${objName}[(${iExpr})]), ${objName}, ${posLiteral(node)});`
    edits.push({ pos: node.endIndex, text: after })
  })
}

// Instrument for-loops to emit pointer('i', i, arr) at loop body start for simple block bodies
function instrumentPointers(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'for_statement') return
    const init = child(node, 'initializer')
    const body = child(node, 'body')
    if (!body) return
    // Only handle block bodies: { ... }
    if (body.type !== 'statement_block') return
    // Find loop variable name if declared like: for (let i = 0; ...)
    let varName = null
    if (init && init.type === 'lexical_declaration') {
      const declarator = init.namedChildCount > 0 ? init.namedChild(0) : null // variable_declarator
      const id = declarator && child(declarator, 'name')
      if (id) varName = textSlice(src, id)
    }
    if (!varName) return
    const insertAt = body.startIndex + 1 // after '{'
    const insert = `\n/*inst-pointer*/ tracer.pointer(${JSON.stringify(varName)}, (${varName}), ${arrName}, ${posLiteral(node)}); /*inst-check*/ if((__inst_budget=(__inst_budget+1)|0)>5000000){ throw new Error('Loop iteration budget exceeded') }\n`
    edits.push({ pos: insertAt, text: insert })
  })
}

// Detect simple two-statement swaps:
//   arr[i] = arr[j];\n arr[j] = arr[i];  → insert tracer.swap(i, j, arr) after the second statement
function instrumentSwaps(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'statement_block') return
    const n = node.namedChildCount
    for (let k = 0; k < n - 1; k++) {
      const s1 = node.namedChild(k)
      const s2 = node.namedChild(k + 1)
      if (!s1 || !s2) continue
      if (s1.type !== 'expression_statement' || s2.type !== 'expression_statement') continue
      const a1 = s1.namedChildCount ? s1.namedChild(0) : null
      const a2 = s2.namedChildCount ? s2.namedChild(0) : null
      if (!a1 || !a2 || a1.type !== 'assignment_expression' || a2.type !== 'assignment_expression') continue
      const l1 = child(a1, 'left'), r1 = child(a1, 'right')
      const l2 = child(a2, 'left'), r2 = child(a2, 'right')
      if (!l1 || !r1 || !l2 || !r2) continue
      if (!isType(l1, 'subscript_expression') || !isType(l2, 'subscript_expression')) continue
      if (!isType(r1, 'subscript_expression') || !isType(r2, 'subscript_expression')) continue
      const l1Obj = child(l1, 'object'), r1Obj = child(r1, 'object')
      const l2Obj = child(l2, 'object'), r2Obj = child(r2, 'object')
      if (!l1Obj || !r1Obj || !l2Obj || !r2Obj) continue
      const l1Name = textSlice(src, l1Obj)
      const r1Name = textSlice(src, r1Obj)
      const l2Name = textSlice(src, l2Obj)
      const r2Name = textSlice(src, r2Obj)
      if (l1Name !== arrName || l2Name !== arrName || r1Name !== arrName || r2Name !== arrName) continue
      const iExpr = textSlice(src, child(l1, 'index'))
      const jExpr = textSlice(src, child(l2, 'index'))
      const r1Idx = textSlice(src, child(r1, 'index'))
      const r2Idx = textSlice(src, child(r2, 'index'))
      // Expect arr[i] = arr[j]; arr[j] = arr[i];
      if (iExpr && jExpr && r1Idx === jExpr && r2Idx === iExpr) {
        const after = `; /*inst-swap*/ tracer.swap((${iExpr}), (${jExpr}), ${arrName}, ${posLiteral(s2)});`
        edits.push({ pos: s2.endIndex, text: after })
      }
    }
  })
}

// Detect temp-var three-statement swaps inside a block, e.g.:
//   t = a[i];
//   a[i] = a[j];
//   a[j] = t;
function instrumentTempVarSwaps(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'statement_block') return
    const n = node.namedChildCount
    for (let k = 0; k < n - 2; k++) {
      const s1 = node.namedChild(k)
      const s2 = node.namedChild(k + 1)
      const s3 = node.namedChild(k + 2)
      if (!s1 || !s2 || !s3) continue
      if (s1.type !== 'expression_statement' || s2.type !== 'expression_statement' || s3.type !== 'expression_statement') continue
      const a1 = s1.namedChildCount ? s1.namedChild(0) : null
      const a2 = s2.namedChildCount ? s2.namedChild(0) : null
      const a3 = s3.namedChildCount ? s3.namedChild(0) : null
      if (!a1 || !a2 || !a3) continue
      if (a1.type !== 'assignment_expression' || a2.type !== 'assignment_expression' || a3.type !== 'assignment_expression') continue

      const l1 = child(a1, 'left'), r1 = child(a1, 'right')
      const l2 = child(a2, 'left'), r2 = child(a2, 'right')
      const l3 = child(a3, 'left'), r3 = child(a3, 'right')
      if (!l1 || !r1 || !l2 || !r2 || !l3 || !r3) continue

      // First assignment: tempVar = arr[i]
      if (l1.type !== 'identifier' || r1.type !== 'subscript_expression') continue
      const tempVar = textSlice(src, l1)
      const r1Obj = child(r1, 'object')
      const r1Idx = child(r1, 'index')
      if (!r1Obj || !r1Idx) continue
      const r1Name = textSlice(src, r1Obj)
      if (r1Name !== arrName) continue
      const iExpr = textSlice(src, r1Idx)

      // Second: arr[i] = arr[j]
      if (l2.type !== 'subscript_expression' || r2.type !== 'subscript_expression') continue
      const l2Obj = child(l2, 'object'), l2Idx = child(l2, 'index')
      const r2Obj = child(r2, 'object'), r2Idx = child(r2, 'index')
      if (!l2Obj || !l2Idx || !r2Obj || !r2Idx) continue
      const l2Name = textSlice(src, l2Obj)
      const r2Name = textSlice(src, r2Obj)
      if (l2Name !== arrName || r2Name !== arrName) continue
      const i2Expr = textSlice(src, l2Idx)
      const jExpr = textSlice(src, r2Idx)
      if (i2Expr !== iExpr) continue // must write back to the same i

      // Third: arr[j] = tempVar
      if (l3.type !== 'subscript_expression' || r3.type !== 'identifier') continue
      const l3Obj = child(l3, 'object'), l3Idx = child(l3, 'index')
      if (!l3Obj || !l3Idx) continue
      const l3Name = textSlice(src, l3Obj)
      const j2Expr = textSlice(src, l3Idx)
      const r3Name = textSlice(src, r3)
      if (l3Name !== arrName) continue
      if (r3Name !== tempVar) continue
      if (j2Expr !== jExpr) continue

      // Looks like a valid temp swap; emit after the third statement
      const after = `; /*inst-swap-tmp*/ tracer.swap((${iExpr}), (${jExpr}), ${arrName}, ${posLiteral(s3)});`
      edits.push({ pos: s3.endIndex, text: after })
    }
  })
}

// Detect destructuring swaps: [a[i], a[j]] = [a[j], a[i]]
function instrumentDestructuringSwaps(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'expression_statement') return
    const a = node.namedChildCount ? node.namedChild(0) : null
    if (!a || a.type !== 'assignment_expression') return
    const left = child(a, 'left')
    const right = child(a, 'right')
    if (!left || !right) return
    if (left.type !== 'array_pattern' || right.type !== 'array') return
    // Collect two elements from each side
    const lElems = []
    for (let i = 0; i < left.namedChildCount; i++) {
      const el = left.namedChild(i)
      if (el && el.type === 'subscript_expression') lElems.push(el)
    }
    const rElems = []
    for (let i = 0; i < right.namedChildCount; i++) {
      const el = right.namedChild(i)
      if (el && el.type === 'subscript_expression') rElems.push(el)
    }
    if (lElems.length !== 2 || rElems.length !== 2) return
    const l0Obj = child(lElems[0], 'object'); const l1Obj = child(lElems[1], 'object')
    const r0Obj = child(rElems[0], 'object'); const r1Obj = child(rElems[1], 'object')
    if (!l0Obj || !l1Obj || !r0Obj || !r1Obj) return
    const l0Name = textSlice(src, l0Obj); const l1Name = textSlice(src, l1Obj)
    const r0Name = textSlice(src, r0Obj); const r1Name = textSlice(src, r1Obj)
    if (l0Name !== arrName || l1Name !== arrName || r0Name !== arrName || r1Name !== arrName) return
    const l0Idx = textSlice(src, child(lElems[0], 'index'))
    const l1Idx = textSlice(src, child(lElems[1], 'index'))
    const r0Idx = textSlice(src, child(rElems[0], 'index'))
    const r1Idx = textSlice(src, child(rElems[1], 'index'))
    if (!l0Idx || !l1Idx || !r0Idx || !r1Idx) return
    if (r0Idx === l1Idx && r1Idx === l0Idx) {
      const after = `; /*inst-swap-d*/ tracer.swap((${l0Idx}), (${l1Idx}), ${arrName}, ${posLiteral(node)});`
      edits.push({ pos: node.endIndex, text: after })
    }
  })
}

// Emit pointer at start of while-block body for a simple loop variable (e.g., j)
function instrumentWhilePointers(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'while_statement') return
    const body = child(node, 'body')
    if (!body || body.type !== 'statement_block') return
    const cond = child(node, 'condition')
    if (!cond) return
    // Find a simple identifier used in condition; prefer 'j'
    let found = null
    const ids = []
    traverse(cond, (n) => {
      if (n.type === 'identifier') ids.push(textSlice(src, n))
    })
    if (ids.includes('j')) found = 'j'; else if (ids.length > 0) found = ids[0]
    if (!found) return
    const insertAt = body.startIndex + 1
    const insert = `\n/*inst-pointer-while*/ tracer.pointer(${JSON.stringify(found)}, (${found}), ${arrName}, ${posLiteral(node)}); /*inst-check*/ if((__inst_budget=(__inst_budget+1)|0)>5000000){ throw new Error('Loop iteration budget exceeded') }\n`
    edits.push({ pos: insertAt, text: insert })
  })
}

// Selection sort helpers: emit pointer('min', minIdx) when min index variable is updated
function instrumentSelectionMinPointer(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'if_statement') return
    const cond = child(node, 'condition')
    if (!cond) return
    // Look for pattern: a[j] < a[min] (both subscript_expression on same array)
    let hasArrayCompare = false
    traverse(cond, (n) => {
      if (n.type !== 'binary_expression') return
      const L = child(n, 'left'), R = child(n, 'right')
      if (!isType(L, 'subscript_expression') || !isType(R, 'subscript_expression')) return
      const lObj = child(L, 'object'), rObj = child(R, 'object')
      if (!lObj || !rObj) return
      const lName = textSlice(src, lObj), rName = textSlice(src, rObj)
      if (lName === arrName && rName === arrName) {
        const between = src.slice(L.endIndex, R.startIndex).trim()
        if (/</.test(between)) hasArrayCompare = true
      }
    })
    if (!hasArrayCompare) return
    // Inside consequent, detect assignment: min = j;
    const cons = child(node, 'consequence')
    if (!cons) return
    let assignedName = null
    traverse(cons, (n) => {
      if (n.type === 'assignment_expression') {
        const L = child(n, 'left')
        if (L && L.type === 'identifier') {
          assignedName = textSlice(src, L)
        }
      }
    })
    if (!assignedName) return
    const insertAt = cons.startIndex + 1
    const insert = `\n/*inst-pointer-min*/ tracer.pointer('min', (${assignedName}), ${arrName}, ${posLiteral(node)});\n`
    edits.push({ pos: insertAt, text: insert })
  })
}

// Selection sort: if developer wrote a conditional `if (minIdx !== i) { ... }`
// but did not include an explicit swap inside, conservatively emit a single
// swap(i, minIdx) at the end of the consequent. We skip if we detect any
// array-element writes or known swap patterns inside the consequent to avoid duplicates.
function instrumentSelectionFinalSwap(src, root, edits, arrName) {
  traverse(root, (node) => {
    if (node.type !== 'if_statement') return
    const cond = child(node, 'condition')
    const cons = child(node, 'consequence')
    if (!cond || !cons) return

    // Match simple inequality between two identifiers, e.g., (minIdx !== i)
    let leftId = null, rightId = null
    if (cond.type === 'binary_expression') {
      const L = child(cond, 'left'), R = child(cond, 'right')
      const opText = src.slice((L ? L.endIndex : cond.startIndex), (R ? R.startIndex : cond.endIndex)).trim()
      if (L && R && L.type === 'identifier' && R.type === 'identifier' && /!==|!=/.test(opText)) {
        leftId = textSlice(src, L)
        rightId = textSlice(src, R)
      }
    }
    if (!leftId || !rightId) return

    // Heuristic: one of these should be the outer index (e.g., i), the other minIdx.
    // We don’t validate they are declared loop indices here (safe: emit only if no writes inside body).

    // If the consequent contains any subscript assignments or known swap shapes, skip (others already handle it)
    let hasWriteOrSwap = false
    traverse(cons, (n) => {
      if (hasWriteOrSwap) return
      if (n.type === 'assignment_expression') {
        const L = child(n, 'left'), R = child(n, 'right')
        if (L && L.type === 'subscript_expression') hasWriteOrSwap = true
        // simple destructuring swap pattern `[a[i], a[j]] = [a[j], a[i]]`
        if (L && L.type === 'array_pattern') hasWriteOrSwap = true
        // temp-var id = a[i]
        if (L && L.type === 'identifier' && R && R.type === 'subscript_expression') hasWriteOrSwap = true
      }
    })
    if (hasWriteOrSwap) return

    // Emit a conservative swap using the two identifiers as indices if they look like simple names
    const insertAt = cons.endIndex
    const hi = posLiteral(node)
    const text = `\n/*inst-swap-min*/ tracer.swap((${rightId}), (${leftId}), ${arrName}, ${hi});` // prefer (i, minIdx) 
    edits.push({ pos: insertAt, text })
  })
}

self.onmessage = async (e) => {
  const data = e && e.data
  if (!data || data.type !== 'instrument') return
  try {
    await init()
    const code = String(data.code || '')
    parser.setLanguage(jsLang)
    const tree = parser.parse(code)

    const sig = detectAlgoSignature(code, tree.rootNode)
    primaryArrayName = sig.arrParam || 'arr'

    const edits = []
    // If tracer is not a declared parameter of algo, expose it from arguments[1] at function start
    if (sig.fn && !sig.hasTracerParam) {
      const body = child(sig.fn, 'body')
      if (body && body.type === 'statement_block') {
        const insertAt = body.startIndex + 1
        // Also inject a simple iteration budget guard utilities
        edits.push({ pos: insertAt, text: `\n/*inst-tracer*/ const tracer = arguments[1];\n/*inst-budget-decl*/ let __inst_budget = 0; const __inst_check = () => { if((__inst_budget = (__inst_budget + 1) | 0) > 5000000) { throw new Error('Loop iteration budget exceeded') } };\n` })
      }
    }

    instrumentComparisons(code, tree.rootNode, edits, primaryArrayName)
    instrumentSets(code, tree.rootNode, edits, primaryArrayName)
    instrumentSwaps(code, tree.rootNode, edits, primaryArrayName)
    instrumentTempVarSwaps(code, tree.rootNode, edits, primaryArrayName)
    instrumentPointers(code, tree.rootNode, edits, primaryArrayName)
    instrumentDestructuringSwaps(code, tree.rootNode, edits, primaryArrayName)
    instrumentWhilePointers(code, tree.rootNode, edits, primaryArrayName)
    instrumentSelectionMinPointer(code, tree.rootNode, edits, primaryArrayName)
    instrumentSelectionFinalSwap(code, tree.rootNode, edits, primaryArrayName)

    const codeInstrumented = applyEdits(code, edits)
    self.postMessage({ type: 'ok', codeInstrumented, hints: { editCount: edits.length } })
  } catch (err) {
    self.postMessage({ type: 'error', error: String(err && err.message || err) })
  }
}

// Optional: asset health-check endpoint for reliability diagnostics
self.addEventListener('message', async (e) => {
  const data = e && e.data
  if (!data || data.type !== 'assets') return
  try {
    const urls = [
      '/vendor/web-tree-sitter/web-tree-sitter.js',
      '/vendor/web-tree-sitter/web-tree-sitter.wasm',
      '/grammars/tree-sitter-javascript.wasm'
    ]
    const missing = []
    for (const u of urls) {
      const r = await fetch(u, { method: 'HEAD' })
      if (!r.ok) missing.push(u)
    }
    if (missing.length) {
      self.postMessage({ type: 'assets', ok: false, missing })
    } else {
      self.postMessage({ type: 'assets', ok: true })
    }
  } catch (err) {
    self.postMessage({ type: 'assets', ok: false, error: String(err && err.message || err) })
  }
})

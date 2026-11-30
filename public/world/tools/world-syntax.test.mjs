import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

// Most World modules need a browser to import, so no unit test loads them; a
// syntax slip in one (a stray `else`) only showed up as a World that never
// loaded. Parse every World script here instead.
const require = createRequire(import.meta.url)
const ts = require('typescript')
const root = new URL('..', import.meta.url).pathname

function scripts(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === 'vendor' || entry.name === 'node_modules' ? [] : scripts(full)
    return /\.(m?js)$/.test(entry.name) ? [full] : []
  })
}

test('every World script parses', () => {
  const files = ['engine', 'game', 'gen', 'tools'].flatMap((dir) => fs.existsSync(path.join(root, dir)) ? scripts(path.join(root, dir)) : [])
  assert.ok(files.length > 50)
  const broken = []
  for (const file of files) {
    const result = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      fileName: file,
      reportDiagnostics: true,
      compilerOptions: { allowJs: true, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    for (const d of result.diagnostics || []) broken.push(`${path.relative(root, file)}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`)
  }
  assert.deepEqual(broken, [])
})

// TypeScript's parse misses early errors such as a name declared twice in a
// module (an import and a `let` of the same name), which stops the World
// loading just the same. Node's own module check catches those.
test('every World script is a valid module (no names declared twice)', () => {
  const files = ['engine', 'game', 'gen', 'tools'].flatMap((dir) => fs.existsSync(path.join(root, dir)) ? scripts(path.join(root, dir)) : [])
  const broken = []
  for (const file of files) {
    const run = spawnSync(process.execPath, ['--input-type=module', '--check', '-'], { input: fs.readFileSync(file, 'utf8'), encoding: 'utf8' })
    if (run.status !== 0) broken.push(`${path.relative(root, file)}: ${(run.stderr.match(/SyntaxError: .*/) || [run.stderr.trim().split('\n')[0]])[0]}`)
  }
  assert.deepEqual(broken, [])
})


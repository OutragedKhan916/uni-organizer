// Compiles the TypeScript tests and runs them with Node's built-in test runner.
import { spawnSync } from 'node:child_process'
import { globSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const out = '.test-build'
const tests = globSync('src/**/*.test.ts')
if (!tests.length) throw new Error('No test files found in src/')

await rm(out, { recursive: true, force: true })
await esbuild.build({
  entryPoints: tests,
  outdir: out,
  outbase: 'src',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  define: { GOOGLE_CLIENT_ID: '""', SUPABASE_URL: '""', SUPABASE_ANON_KEY: '""' },
})
// Node reads these arguments as glob patterns, which need forward slashes on Windows.
const compiled = globSync(`${out}/**/*.test.mjs`).map((file) => file.replaceAll('\\', '/'))
if (compiled.length !== tests.length) throw new Error('Some tests were not compiled')
const run = spawnSync(process.execPath, ['--test', ...compiled], { stdio: 'inherit' })
process.exit(run.status ?? 1)

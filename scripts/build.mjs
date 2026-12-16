// Builds the React app into dist/. Run with --serve for local development.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
if (existsSync('.env')) process.loadEnvFile('.env')

const serve = process.argv.includes('--serve')
const options = {
  entryPoints: { app: 'src/main.tsx' },
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  minify: !serve,
  sourcemap: serve,
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify(serve ? 'development' : 'production'),
    GOOGLE_CLIENT_ID: JSON.stringify(process.env.GOOGLE_CLIENT_ID ?? ''),
    SUPABASE_URL: JSON.stringify(process.env.SUPABASE_URL ?? ''),
    SUPABASE_ANON_KEY: JSON.stringify(process.env.SUPABASE_ANON_KEY ?? ''),
  },
}

await rm('dist', { recursive: true, force: true })
await mkdir('dist', { recursive: true })
await cp('public', 'dist', { recursive: true })
await cp('index.html', 'dist/index.html')

if (serve) {
  const context = await esbuild.context(options)
  await context.watch()
  // Google sign-in only accepts the exact origin you register, so keep the port fixed.
  await context.serve({ servedir: 'dist', host: 'localhost', port: 3000 })
  console.log('Open http://localhost:3000 and reload the page after saving a file.')
} else {
  await esbuild.build(options)
  // Version the file names so browsers fetch a new deploy instead of a cached one.
  let html = await readFile('dist/index.html', 'utf8')
  for (const file of ['app.js', 'app.css']) {
    const hash = createHash('sha256').update(await readFile(`dist/${file}`)).digest('hex').slice(0, 8)
    html = html.replace(`./${file}`, `./${file}?v=${hash}`)
  }
  await writeFile('dist/index.html', html)
}

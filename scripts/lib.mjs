import { execSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

export function buildDemo(dir = '.perf-dist') {
  if (!process.env.SKIP_BUILD) execSync(`npx vite build --mode demo --outDir ${dir}`, { stdio: ['ignore', 'ignore', 'inherit'] })
  const server = createServer((req, res) => {
    const path = join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'))
    if (!existsSync(path)) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(readFileSync(path))
  }).listen(0)
  return { url: `http://localhost:${server.address().port}/index.html`, close: () => server.close() }
}

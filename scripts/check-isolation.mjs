// Fails the build if the finished page could contact a server, or carries a picture that is not one of the demo's own drawings.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const folder = 'dist'
const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
const drawings = readFileSync('src/demo/pictures.ts', 'utf8')
const problems = []

for (const file of files) {
  const text = readFileSync(join(file.parentPath, file.name), 'latin1')
  if (file.name.endsWith('.js') && /\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/.test(text)) problems.push(`${file.name} contains code that can contact a server`)
  for (const [picture] of text.matchAll(/data:image\/(?:jpeg|png|webp|heic|gif|avif);base64,[A-Za-z0-9+/=]{40,}/g)) {
    if (!drawings.includes(picture)) problems.push(`${file.name} contains a picture that is not in src/demo/pictures.ts`)
  }
}

const html = readFileSync(join(folder, 'index.html'), 'utf8')
if (!/connect-src ('|&#39;|&#x27;|&apos;)none/.test(html)) problems.push('index.html allows network connections')

if (problems.length > 0) {
  console.error('Isolation check FAILED:\n- ' + problems.join('\n- '))
  process.exit(1)
}
console.log(`Isolation check passed (${files.length} files).`)

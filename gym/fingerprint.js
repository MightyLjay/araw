// A short mark of everything the built files are made from.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'

export function fingerprint() {
  const root = new URL('./', import.meta.url)
  const files = readdirSync(new URL('src/', root), { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && !file.name.endsWith('.test.ts'))
    .map((file) => `${file.parentPath}/${file.name}`.replaceAll('\\', '/').split('/gym/src/').at(-1))
    .sort()
  const hash = createHash('sha256')
  for (const file of [...files.map((name) => `src/${name}`), 'package.json', 'vite.config.js']) {
    // Git can store line ends differently on another computer.
    hash.update(`${file}\n${readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n')}\n`)
  }
  return hash.digest('hex').slice(0, 16)
}

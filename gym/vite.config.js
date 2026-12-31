import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fingerprint } from './fingerprint.js'

/** Notes which source the built files came from, so Araw's tests can tell when they are out of date. */
const sourceNote = {
  name: 'source-note',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'source.txt', source: `${fingerprint()}\n` })
  },
}

export default defineConfig({
  plugins: [react(), sourceNote],
  // Every address is worked out from where the script itself is, so the page works in any folder.
  base: './',
  build: {
    outDir: '../public/gym-app',
    emptyOutDir: true,
    modulePreload: false,
    // three.js is most of it. It is a file of its own that loads after the rest of the page.
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: 'src/main.tsx',
      preserveEntrySignatures: 'strict',
      // Fixed names: gym.html asks for them, and sw.js always looks for the newest copy.
      output: { entryFileNames: 'gym.js', chunkFileNames: '[name].js', assetFileNames: 'gym[extname]' },
    },
  },
  test: { include: ['src/**/*.test.ts'] },
})

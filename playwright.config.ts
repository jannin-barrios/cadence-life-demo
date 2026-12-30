import { defineConfig } from '@playwright/test'

// Reduce Motion is on, so tests never wait for an animation. motion.spec.ts turns it off again.
// Runs the finished demo build, the same files visitors would get.
/** A visitor who already chose Explore demo. demo.spec.ts begins at the welcome instead. */
const INSIDE = { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'cadence-demo:inside', value: 'yes' }] }] }

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4173', channel: 'chrome', contextOptions: { reducedMotion: 'reduce' }, storageState: INSIDE },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173 },
})

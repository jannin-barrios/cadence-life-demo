import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { brand } from './src/brand.ts'

export default defineConfig({
  plugins: [
    react(),
    { name: 'app-name', transformIndexHtml: (html: string) => html.replace('__APP_NAME__', brand.name) },
    contentSecurityPolicy(),
    introduced(),
  ],
  // The app needs no settings. With this prefix, an environment variable set by mistake never reaches the page.
  envPrefix: 'DEMO_ONLY_',
  test: { include: ['tests/unit/**/*.test.ts'] },
})

/** What a search engine or a shared link says about the demo. */
function introduced(): Plugin {
  const about = `${brand.name}. ${brand.tagline} An interactive demo of a life planner, with fictional data.`
  return {
    name: 'introduced',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { name: 'description', content: about }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:title', content: `${brand.name}, interactive demo` }, injectTo: 'head' },
      { tag: 'meta', attrs: { property: 'og:description', content: about }, injectTo: 'head' },
    ],
  }
}

/** Tells the browser that the finished page may not contact any server, not even its own. */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "connect-src 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:", // Vite inlines very small font files as data
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')

  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
    ],
  }
}

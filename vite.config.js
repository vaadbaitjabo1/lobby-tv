import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Old smart-TV browsers can't run ES modules / modern syntax and show a blank page.
// Ship one classic script, down-levelled to old Chromium.
const classicScript = () => ({
  name: 'classic-script',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: html => html.replace(/<script type="module" crossorigin/g, '<script defer'),
  },
})

export default defineConfig({
  plugins: [react(), classicScript()],
  base: '/lobby-tv/',
  build: {
    target: 'chrome56',
    cssTarget: 'chrome56',
    modulePreload: false,
    rollupOptions: {
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
})

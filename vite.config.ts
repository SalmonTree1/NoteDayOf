import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
    },
    // Wrangler constantly writes local D1 / observability SQLite files;
    // watching them causes endless full-page reloads in the browser.
    watch: {
      ignored: ['**/.wrangler/**'],
    },
  },
})

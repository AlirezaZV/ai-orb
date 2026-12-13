import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // relative asset URLs, so the build works from any folder or sub-path (e.g. GitHub Pages)
  base: './',
  server: { port: 5199 },
  preview: { port: 5199 },
})

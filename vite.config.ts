import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // the code is public anyway; maps make production errors readable
  build: { sourcemap: true },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'demo' ? './' : '/',
  resolve: {
    alias:
      mode === 'demo'
        ? [{ find: /^\.\.\/lib\/api$/, replacement: fileURLToPath(new URL('./src/lib/apiDemo.js', import.meta.url)) }]
        : [],
  },
}))

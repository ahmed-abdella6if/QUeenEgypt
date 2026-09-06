import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // React/React DOM/Router change far less often than app code — a
        // dedicated vendor chunk lets browsers cache it across deploys
        // instead of re-downloading it whenever any app file changes.
        // This Vite version's bundler (rolldown) requires a function form,
        // not the classic Rollup { vendor: [...] } object map.
        manualChunks(id) {
          if (id.includes('node_modules') && /\/(react|react-dom|react-router-dom|react-router)\//.test(id)) {
            return 'vendor';
          }
        },
      },
    },
  },
})

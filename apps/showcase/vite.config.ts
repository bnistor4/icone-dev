import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /\/node_modules\// },
            { name: 'brands', test: /\/packages\/brands\/dist\// },
            { name: 'icons', test: /\/packages\/icons\/dist\// },
          ],
        },
      },
    },
  },
})

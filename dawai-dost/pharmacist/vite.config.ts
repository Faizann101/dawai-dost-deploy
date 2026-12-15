import { defineConfig } from 'vite'

export default defineConfig({
  // Always 5173: the patient app uses 5174 and the caregiver app 5175.
  server: { port: 5173, strictPort: true },
  esbuild: {
    jsx: 'automatic',
  },
})

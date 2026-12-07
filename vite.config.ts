import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Set VITE_BASE=/yaobertsonyums/ for GitHub project Pages; default `/` for root hosts.
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  plugins: [react()],
  base,
})

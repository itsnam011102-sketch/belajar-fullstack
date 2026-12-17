// Konfigurasi Vite (tool yang menjalankan server development dan build frontend).
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Plugin react mengaktifkan dukungan JSX dan Fast Refresh (hot reload).
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
})

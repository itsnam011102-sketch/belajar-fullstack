// Titik masuk (entry point) aplikasi React di browser.
// File ini mengambil elemen <div id="root"> di index.html lalu merender
// komponen utama <App /> ke dalamnya.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  // StrictMode: mode ketat React untuk membantu menemukan bug saat development.
  <StrictMode>
    <App />
  </StrictMode>,
)

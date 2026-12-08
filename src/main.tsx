import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL || '/'
    const swUrl = `${base}sw.js`.replace(/\/{2,}/g, '/')
    // Scope must stay under /yaobertsonyums/ on Pages — never the domain root
    navigator.serviceWorker.register(swUrl, { scope: base }).catch(() => {
      /* offline install optional — ignore failures in local/dev quirks */
    })
  })
}

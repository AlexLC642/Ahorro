import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { ProveedorAdmin } from './lib/contexto'
import { pedirAlmacenamientoPersistente } from './db'
import './lib/instalar' // atrapa el aviso de "instalar app" apenas carga

// Instala el "service worker" para que la app abra sin internet
registerSW({ immediate: true })
pedirAlmacenamientoPersistente()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorAdmin>
        <App />
      </ProveedorAdmin>
    </BrowserRouter>
  </StrictMode>,
)

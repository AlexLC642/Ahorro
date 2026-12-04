import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { ProveedorSesion } from './lib/contexto'
import { PuertaNube } from './pages/Conectar'
import { pedirAlmacenamientoPersistente } from './db'
import './lib/instalar' // atrapa el aviso de "instalar app" apenas carga

// Instala el "service worker" para que la app abra sin internet
// Busca versión nueva al abrir y luego cada minuto; si hay, se actualiza sola
registerSW({
  immediate: true,
  onRegisteredSW(_url, registro) {
    if (registro) setInterval(() => registro.update().catch(() => {}), 60_000)
  },
})
pedirAlmacenamientoPersistente()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PuertaNube>
        <ProveedorSesion>
          <App />
        </ProveedorSesion>
      </PuertaNube>
    </BrowserRouter>
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/300.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/inter/800.css'
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles'
import { adminTheme } from './adminTheme'
import './index.css'
import './i18n'
import { initMobileZoomLock } from './lib/mobileZoomLock'
import App from './App.tsx'

initMobileZoomLock()
import { RootErrorBoundary } from './components/RootErrorBoundary'

// Bitácora global: cualquier error de runtime o promesa rechazada que NO
// quede atrapada por un ErrorBoundary se registra acá, para poder ver en
// consola la causa exacta (aunque nunca deje pantalla en blanco).
window.addEventListener('error', (event) => {
  console.error('[GlobalError]', event.error ?? event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  console.error('[UnhandledRejection]', event.reason);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <StyledEngineProvider injectFirst>
        <ThemeProvider theme={adminTheme}>
          <App />
        </ThemeProvider>
      </StyledEngineProvider>
    </RootErrorBoundary>
  </StrictMode>,
)

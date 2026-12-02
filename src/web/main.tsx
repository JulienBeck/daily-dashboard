import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.js'
import './index.css'

const MapPage = lazy(() => import('./map/MapPage.js'))
const view = new URLSearchParams(window.location.search).get('view')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {view === 'map' ? (
      <Suspense fallback={null}>
        <MapPage />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)

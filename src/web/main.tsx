import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.js'
import { Localized } from './Localized.js'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Localized>
      <App />
    </Localized>
  </StrictMode>,
)

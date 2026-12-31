import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Puerta } from './Puerta'

// iPhone solo aplica :active si la página escucha el toque.
document.addEventListener('touchstart', () => {}, { passive: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Puerta />
  </StrictMode>,
)

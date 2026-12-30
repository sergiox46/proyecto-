import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'

export const entry = { path: '/' }
/** La página de la demo no puede cambiar su dirección, así que las rutas viven en memoria. */
export const BrowserRouter = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[entry.path]}>{children}</MemoryRouter>

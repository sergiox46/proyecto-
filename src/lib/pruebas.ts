/** Solo en desarrollo o al compilar con VITE_DEMO=1. Permite cuentas simuladas si no hay servidor configurado; la versión publicada nunca. */
export const PRUEBAS = import.meta.env.DEV || import.meta.env.VITE_DEMO === '1'

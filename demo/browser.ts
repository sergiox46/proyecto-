/** La página puede abrirse en un marco sin almacenamiento: se usa uno en memoria para que la app no falle. */
for (const name of ['localStorage', 'sessionStorage'] as const) {
  try {
    window[name].setItem('canchaya:test', '1')
    window[name].removeItem('canchaya:test')
  } catch {
    const data = new Map<string, string>()
    Object.defineProperty(window, name, {
      value: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, String(value)),
        removeItem: (key: string) => void data.delete(key),
        clear: () => data.clear(),
      },
    })
  }
}
// CanchaYa es nocturna; el tema claro solo aparece si la persona lo elige.
document.documentElement.classList.toggle('dark', localStorage.getItem('canchaya:theme') !== 'light')

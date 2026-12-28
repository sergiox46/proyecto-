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
// Mismo tema que el visor, salvo que la persona haya elegido otro.
const paint = () => {
  const saved = localStorage.getItem('canchaya:theme')
  const wanted = saved ?? document.documentElement.dataset.theme
  document.documentElement.classList.toggle('dark', wanted ? wanted === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
}
paint()
new MutationObserver(paint).observe(document.documentElement, { attributeFilter: ['data-theme'] })

// Se ejecuta antes de pintar para evitar el destello del tema equivocado.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('canchaya:theme')
  } catch (e) {}
  // CanchaYa es nocturna; el tema claro solo aparece si la persona lo elige.
  var dark = saved !== 'light'
  document.documentElement.classList.toggle('dark', dark)
})()

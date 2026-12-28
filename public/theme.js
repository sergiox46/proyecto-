// Se ejecuta antes de pintar para evitar el destello del tema equivocado.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('canchero:theme')
  } catch (e) {}
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.classList.toggle('dark', dark)
})()

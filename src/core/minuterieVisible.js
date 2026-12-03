// Relecture périodique seulement quand l'onglet est affiché : un onglet resté ouvert en arrière-plan ne relit plus la
// base (cloche, bandeau, réponses aux retours). Au retour sur l'onglet, la relecture part tout de suite si l'intervalle
// est dépassé. Lancement immédiat à la mise en place. Rend la fonction d'arrêt.
export function relireSiVisible(fn, ms) {
  let dernier = 0
  const lancer = () => { dernier = Date.now(); fn() }
  const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible'
  lancer()
  const t = setInterval(() => { if (visible()) lancer() }, ms)
  const auRetour = () => { if (visible() && Date.now() - dernier >= ms) lancer() }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', auRetour)
  return () => {
    clearInterval(t)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', auRetour)
  }
}

import toast from 'react-hot-toast'

// Corbeille instantanée (retour de Léandra du 03/12, cadre de H : « pour l'instantané », tous les documents) :
// un document retiré par erreur se remet d'un clic, sans tout regénérer. Le document disparaît tout de suite ;
// un bandeau « Remettre » reste quelques secondes ; passé ce délai, la suite éventuelle (apres) est jouée.
export const DUREE_ANNULATION = 8000

export function retirerAvecAnnulation({ libelle, remettre, apres = null, duree = DUREE_ANNULATION }) {
  let annule = false
  const id = toast((t) => (
    <span className="flex items-center gap-3">
      <span className="min-w-0 truncate">{libelle ? `« ${libelle} » retiré` : 'Document retiré'}</span>
      <button type="button" className="font-semibold text-[rgb(var(--c-info))] underline whitespace-nowrap"
        onClick={() => { annule = true; toast.dismiss(t.id); remettre() }}>
        Remettre
      </button>
    </span>
  ), { duration: duree })
  if (apres) setTimeout(() => { if (!annule) apres() }, duree)
  return id
}

// Retire l'élément d'une liste gardée dans un état React et propose de le remettre à sa place.
// liste : valeur actuelle ; setListe : son setter ; estLui(element) : reconnaît l'élément à retirer.
export function retirerDeListe(liste, setListe, estLui, libelle) {
  const index = (liste || []).findIndex(estLui)
  if (index < 0) return
  const element = liste[index]
  setListe((prev) => prev.filter((x) => x !== element))
  retirerAvecAnnulation({
    libelle: libelle ?? element?.name ?? element?.filename ?? element?.file_name ?? null,
    remettre: () => setListe((prev) => (prev.includes(element) ? prev : [...prev.slice(0, index), element, ...prev.slice(index)])),
  })
}

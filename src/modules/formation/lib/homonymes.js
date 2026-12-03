// Doublons de stagiaires : même prénom et même nom chez la même entreprise.
// Comparaison sans casse, sans accents et sans espaces superflus (« Aurélie  Lanfernini » = « AURELIE LANFERNINI »).

export function cleNom(prenom, nom) {
  const net = (v) => String(v ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[\s-]+/g, ' ').trim()
  return `${net(prenom)}|${net(nom)}`
}

// Fiches de la liste qui portent le même prénom et le même nom (la liste est déjà limitée à l'entreprise)
export function homonymes(fiches, prenom, nom) {
  const cle = cleNom(prenom, nom)
  if (cle === '|') return []
  return (fiches || []).filter((f) => cleNom(f.first_name, f.last_name) === cle)
}

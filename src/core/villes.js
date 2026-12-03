// Villes d'un code postal (retour de Léandra du 03/12 : « quand on met 29000, que les villes se proposent »).
// Source officielle : API Découpage administratif (API Géo, DINUM), sans clé ni compte, données ouvertes.
// Aucune donnée personnelle n'est envoyée : seulement le code postal saisi.
// Hors ligne ou réponse refusée : liste vide, la saisie libre de la ville reste possible.

import { useEffect, useState } from 'react'

const memo = new Map()

export const codePostalComplet = (cp) => /^\d{5}$/.test(String(cp || '').trim())

// Noms des communes du code postal, triés, sans doublon ; [] si le code n'est pas complet ou si l'API ne répond pas
export async function villesDuCodePostal(cp, { fetcher = globalThis.fetch } = {}) {
  const code = String(cp || '').trim()
  if (!codePostalComplet(code)) return []
  if (memo.has(code)) return memo.get(code)
  try {
    const r = await fetcher(`https://geo.api.gouv.fr/communes?codePostal=${code}&fields=nom&format=json`)
    if (!r?.ok) return []
    const data = await r.json()
    const noms = [...new Set((Array.isArray(data) ? data : []).map((c) => String(c?.nom || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'fr'))
    memo.set(code, noms)
    return noms
  } catch {
    return []
  }
}

// Villes proposées pour le code postal en cours de saisie. Une seule commune et ville vide : elle est remplie seule.
export function useVillesDuCodePostal(cp, ville, remplir) {
  const [villes, setVilles] = useState([])
  useEffect(() => {
    let actif = true
    if (!codePostalComplet(cp)) { setVilles([]); return undefined }
    villesDuCodePostal(cp).then((noms) => {
      if (!actif) return
      setVilles(noms)
      if (noms.length === 1 && !String(ville || '').trim() && remplir) remplir(noms[0])
    })
    return () => { actif = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp])
  return villes
}

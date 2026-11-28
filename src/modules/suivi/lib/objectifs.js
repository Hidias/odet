// Objectifs de la formation ↔ compétences du suivi formatif (B127 b, décision de H du 28/11).
// La correspondance (courses.objective_competences, migration 0529) sert à PROPOSER la validation des objectifs
// dans l'onglet Objectifs : le formateur relit et confirme. Rien n'est coché sans son clic.
//
// Règle d'une compétence pour un stagiaire :
//   - on regarde les séquences de la session qui portent ce code, dans l'ordre ;
//   - la compétence est acquise si la dernière séquence notée (note individuelle, sinon note du groupe)
//     est « Acquis » ET qu'aucun « À revoir » individuel n'est resté sans reprise individuelle « Acquis » ensuite
//     (même règle que la couverture : une note de groupe ne lève pas un « À revoir » individuel).
// Règle d'un objectif : toutes ses compétences acquises. « certifie » : case « candidat certifié » de la fiche SST.

import { effectiveStatus, indexEvaluations, statusOf } from './sfData'

export const CERTIFIE = 'certifie'

/** Liste des objectifs d'une formation (une ligne = un objectif), même découpage que l'onglet Objectifs */
export function objectivesOf(course) {
  return String(course?.objectives || '').split('\n').map((o) => o.trim()).filter(Boolean)
}

/** Correspondance propre : un tableau par objectif (codes en majuscules, sans doublon), [] si rien */
export function normaliserCorrespondance(raw, nbObjectifs) {
  const src = Array.isArray(raw) ? raw : []
  return Array.from({ length: nbObjectifs }, (_, i) => {
    const cell = Array.isArray(src[i]) ? src[i] : []
    const out = []
    for (const c of cell) {
      const v = String(c || '').trim()
      if (!v) continue
      const code = v.toLowerCase() === CERTIFIE ? CERTIFIE : v.toUpperCase()
      if (!out.includes(code)) out.push(code)
    }
    return out
  })
}

/** Vrai si au moins un objectif a une correspondance */
export function aUneCorrespondance(raw) {
  return Array.isArray(raw) && raw.some((cell) => Array.isArray(cell) && cell.some((c) => String(c || '').trim()))
}

/** « C1, C2 ; C3 » ↔ tableau (saisie de la fiche formation) */
export function texteVersCodes(texte) {
  return String(texte || '').split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean)
    .map((s) => (s.toLowerCase() === CERTIFIE ? CERTIFIE : s.toUpperCase()))
}
export const codesVersTexte = (codes) => (codes || []).join(', ')

/** Libellé d'un code pour l'écran */
export const libelleCode = (code) => (code === CERTIFIE ? 'candidat certifié (fiche SST)' : code)

/**
 * État d'une compétence pour un stagiaire.
 * @returns {{ acquise: boolean, raison: string|null }} raison = pourquoi elle ne l'est pas (texte court)
 */
export function etatCompetence(code, sequences, idx, traineeId) {
  const seqs = (sequences || []).filter((s) => (s.competences || []).includes(code))
  if (!seqs.length) return { acquise: false, raison: `${code} : aucune séquence` }
  let derniere = null
  let revoirEnSuspens = false
  for (const s of seqs) {
    const row = idx.get(`${s.id}|${traineeId}`)
    const st = effectiveStatus(s, row)
    if (st.key) derniere = st.key
    if (row?.status === 'a_revoir') revoirEnSuspens = true
    else if (row?.status === 'acquis') revoirEnSuspens = false
  }
  if (!derniere) return { acquise: false, raison: `${code} non noté` }
  if (revoirEnSuspens) return { acquise: false, raison: `${code} à revoir sans reprise` }
  if (derniere !== 'acquis') return { acquise: false, raison: `${code} ${statusOf(derniere)?.label.toLowerCase() || 'non acquis'}` }
  return { acquise: true, raison: null }
}

/**
 * Proposition de validation des objectifs.
 * @param {object} p
 * @param {string[]} p.objectives objectifs de la formation
 * @param {Array} p.correspondance courses.objective_competences
 * @param {Array} p.sequences session_sequences
 * @param {Array} p.evaluations formative_evaluations
 * @param {string[]} p.traineeIds stagiaires concernés
 * @param {Set<string>} [p.certifies] stagiaires « candidat certifié » (fiche SST)
 * @returns {Map<string, Array<{ index: number, codes: string[], acquis: boolean|null, manque: string[] }>>}
 *   acquis null : pas de correspondance pour cet objectif (reste à la main)
 */
export function proposerObjectifs({ objectives = [], correspondance = null, sequences = [], evaluations = [], traineeIds = [], certifies = new Set() }) {
  const map = normaliserCorrespondance(correspondance, objectives.length)
  const idx = indexEvaluations(evaluations)
  const out = new Map()
  for (const tid of traineeIds) {
    out.set(tid, map.map((codes, index) => {
      if (!codes.length) return { index, codes, acquis: null, manque: [] }
      const manque = []
      for (const code of codes) {
        if (code === CERTIFIE) {
          if (!certifies.has(tid)) manque.push('pas encore certifié (fiche SST)')
          continue
        }
        const e = etatCompetence(code, sequences, idx, tid)
        if (!e.acquise) manque.push(e.raison)
      }
      return { index, codes, acquis: manque.length === 0, manque }
    }))
  }
  return out
}

/**
 * Lignes à écrire après confirmation : seulement les objectifs proposés « acquis » et pas encore validés,
 * pour les stagiaires autorisés (présence complète). On ne décoche jamais : un objectif validé à la main reste.
 * @returns {Array<{ traineeId: string, index: number }>}
 */
export function aValider(proposition, dejaValides, autorises) {
  const deja = new Set((dejaValides || []).filter((o) => o.validated).map((o) => `${o.trainee_id}|${o.objective_index}`))
  const res = []
  for (const [tid, lignes] of proposition) {
    if (autorises && !autorises.has(tid)) continue
    for (const l of lignes) if (l.acquis === true && !deja.has(`${tid}|${l.index}`)) res.push({ traineeId: tid, index: l.index })
  }
  return res
}

// ── Contrôle de la fiche formation : méthode d'évaluation annoncée sans séquence (écart n° 9) ──────────────

const METHODES_OBSERVEES = [
  { motif: /grille d['’]observation/i, libelle: 'une grille d\'observation' },
  { motif: /mise[s]? en situation/i, libelle: 'des mises en situation' },
  { motif: /exercices? pratiques?/i, libelle: 'des exercices pratiques' },
  { motif: /[ée]preuves? de conduite/i, libelle: 'une épreuve de conduite' },
  { motif: /atelier pratique/i, libelle: 'un atelier pratique' },
]

/**
 * La fiche annonce-t-elle une évaluation observée que le suivi formatif ne porte pas ?
 * @returns {string|null} message à afficher, ou null si rien à signaler
 */
export function methodeSansSequence(course, nbSequences) {
  const texte = String(course?.evaluation_methods || '')
  const trouvees = METHODES_OBSERVEES.filter((m) => m.motif.test(texte)).map((m) => m.libelle)
  if (!trouvees.length) return null
  if (nbSequences > 0 && course?.formative_enabled) return null
  const quoi = trouvees.join(', ')
  return nbSequences > 0
    ? `La fiche annonce ${quoi}, mais le suivi formatif de cette formation est désactivé : aucune trace ne sera produite par session.`
    : `La fiche annonce ${quoi}, mais aucune séquence de suivi formatif n'est définie : l'évaluation annoncée ne laissera aucune trace par stagiaire.`
}

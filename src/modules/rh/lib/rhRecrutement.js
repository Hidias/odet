// Recrutement (0539, choix de H du 04/12) : offres, candidatures, entretiens, propositions d'embauche. La RH suit
// (« rh.recrutement.suivre »), la direction décide (« rh.recrutement.decider » : publier une offre, valider une
// proposition). Rien n'est envoyé par l'outil : une proposition validée part par la personne, l'envoi est noté.
// Contrôles du texte d'une offre (sources lues le 04/12/2026) : Code du travail L5331-2 (pas de limite d'âge), L5331-4
// (français), L1132-1 (pas de mention discriminatoire) ; repères France Travail et DREETS.

import { supabase } from '../../../core/supabase'
import { enregistrerOuLever } from '../../../core/enregistrer'

const must = ({ data, error }) => { if (error) throw error; return data }

export const ETAPES = [
  { id: 'recue', label: 'Reçues' },
  { id: 'a_appeler', label: 'À appeler' },
  { id: 'entretien', label: 'Entretien' },
  { id: 'proposition', label: 'Proposition' },
  { id: 'embauche', label: 'Embauchés' },
  { id: 'refusee', label: 'Non retenues' },
]
// Étapes qu'on choisit à la main (proposition et embauche passent par la proposition)
export const ETAPES_MANUELLES = ['recue', 'a_appeler', 'entretien', 'refusee']

export const CONTRATS = { cdi: 'CDI', cdd: 'CDD', apprentissage: 'Apprentissage', professionnalisation: 'Contrat de professionnalisation', stage: 'Stage', interim: 'Intérim' }
export const STATUTS_OFFRE = { brouillon: 'Brouillon', publiee: 'Publiée', pourvue: 'Pourvue', fermee: 'Fermée' }
export const AVIS = { favorable: 'Favorable', reserve: 'Réservé', defavorable: 'Défavorable' }
export const FORMES = {
  offre: { label: 'Offre de contrat de travail', aide: 'L\'employeur peut la retirer tant que le candidat n\'a pas répondu (après un délai raisonnable, voir l\'expert).' },
  promesse: { label: 'Promesse unilatérale de contrat', aide: 'Elle vaut contrat de travail : une fois envoyée, pas de retrait avant la fin du délai de réponse.' },
}
export const STATUTS_PROPOSITION = {
  a_valider: 'À valider par la direction', validee: 'Validée, à envoyer', refusee_direction: 'Refusée par la direction',
  envoyee: 'Envoyée, réponse attendue', acceptee: 'Acceptée', declinee: 'Déclinée par le candidat', retiree: 'Retirée',
}

/**
 * Contrôles d'une offre avant publication : erreurs (bloquent) et points d'attention (n'empêchent pas). Le texte reste
 * relu par une personne : ces contrôles repèrent les formulations les plus courantes, ils ne valent pas avis juridique.
 */
export function controlerOffre(o) {
  const erreurs = []
  const attention = []
  const titre = String(o?.title || '').trim()
  const tout = [o?.title, o?.missions, o?.profile, o?.conditions, o?.salary, o?.working_time].filter(Boolean).join('\n')
  const bas = tout.toLowerCase()
  if (titre.length < 3) erreurs.push('Intitulé du poste trop court')
  if (!String(o?.missions || '').trim()) erreurs.push('Missions à décrire')
  // L5331-2 : pas de limite d'âge supérieure
  if (/\b(moins|plus) de \d{2} ?ans\b|\b\d{2} ?ans (maximum|max|au plus)\b|(^|[\s,;(])âge (maximum|max|limite)\b|\bjeune (homme|femme|diplômée?)\b|\bjunior de moins\b/i.test(tout)) {
    erreurs.push('Limite d\'âge ou critère d\'âge : interdit dans une offre (Code du travail, L5331-2)')
  }
  // L1132-1 : critères discriminatoires les plus fréquents
  if (/\b(nationalité française|de nationalité|origine|sans enfants?|célibataire|non[- ]?fumeur|bonne présentation|physique agréable|catholique|musulman|religion)\b/i.test(tout)) {
    erreurs.push('Critère discriminatoire repéré (Code du travail, L1132-1) : à retirer')
  }
  if (titre && !/\b(h\s*\/\s*f|f\s*\/\s*h)\b/i.test(titre)) attention.push('Ajoutez « (H/F) » à l\'intitulé pour viser les femmes et les hommes')
  // L5331-4 : offre en français ; quelques anglicismes courants à expliquer
  const anglais = ['manager', 'process', 'skills', 'job', 'team', 'reporting', 'full time', 'part time'].filter((m) => new RegExp(`\\b${m}\\b`, 'i').test(bas))
  if (anglais.length) attention.push(`Offre à rédiger en français (L5331-4) : ${anglais.join(', ')}`)
  if (!String(o?.salary || '').trim()) attention.push('Rémunération non indiquée : les candidats la cherchent souvent')
  return { erreurs, attention }
}

/** Personne lisible d'une candidature */
export const nomCandidat = (a) => [a?.first_name, String(a?.last_name || '').toUpperCase()].filter(Boolean).join(' ')

/** Candidatures rangées par étape (ordre des colonnes), les plus récentes d'abord */
export function parEtape(candidatures = []) {
  const out = Object.fromEntries(ETAPES.map((e) => [e.id, []]))
  for (const a of candidatures) (out[a.stage] || (out[a.stage] = [])).push(a)
  for (const k of Object.keys(out)) out[k].sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))
  return out
}

/**
 * Conservation d'une candidature (référentiel CNIL du 02/04/2026) : active le temps de la procédure ; vivier accepté :
 * active jusqu'à 2 ans après le dernier contact ; puis archive à accès restreint 5 ans après le poste pourvu (preuve,
 * Code du travail L1134-5), effacée ensuite par la purge validée par une personne.
 */
export function texteConservation(a, offre = null) {
  if (a?.archived_at) {
    const depart = offre?.status === 'pourvue' && offre?.closed_at ? offre.closed_at : a.archived_at
    return `Archivée (accès réservé à la direction) : effaçable à partir du ${finConservation(depart)}, 5 ans après ${offre?.status === 'pourvue' ? 'le poste pourvu' : 'l\'archivage'}.`
  }
  if (a?.talent_pool) return `Gardée pour d'autres postes jusqu'au ${finVivier(a)} au plus (2 ans après le dernier contact), puis archivée 5 ans.`
  return 'Active le temps du recrutement, puis archivée 5 ans à accès restreint (preuve en cas de litige), puis effacée.'
}
const dateFrCourte = (d) => new Date(d).toLocaleDateString('fr-FR')
function plusMois(d, mois) { const x = new Date(d); x.setMonth(x.getMonth() + mois); return x }
export const finVivier = (a) => dateFrCourte(plusMois(a?.last_contact_at || a?.created_at || Date.now(), 24))
export const finConservation = (depart) => dateFrCourte(plusMois(depart, 60))

/** Erreurs d'une proposition avant enregistrement */
export function controlerProposition(p, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const e = []
  if (!String(p?.job_title || '').trim()) e.push('Poste à indiquer')
  if (!p?.start_on) e.push('Date d\'entrée à indiquer')
  if (!String(p?.salary || '').trim()) e.push('Rémunération à indiquer')
  if (!p?.reply_by) e.push('Délai de réponse obligatoire')
  else if (p.reply_by < aujourdhui) e.push('Le délai de réponse est déjà passé')
  if (p?.contract_type === 'cdd' && !p?.end_on) e.push('Date de fin du CDD à indiquer')
  if (p?.end_on && p?.start_on && p.end_on < p.start_on) e.push('La fin est avant le début')
  return e
}

// Fichiers acceptés pour un CV (contrôlés aussi par la base sur les premiers octets)
export const TYPES_CV = {
  'application/pdf': 'PDF', 'image/jpeg': 'JPEG', 'image/png': 'PNG',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
}
export const CV_MAX = 3 * 1024 * 1024

export function erreurFichierCv(f) {
  if (!f) return null
  if (!TYPES_CV[f.type]) return 'Fichier PDF, image JPEG ou PNG, ou document Word seulement'
  if (f.size > CV_MAX) return 'Fichier trop lourd : 3 Mo au plus'
  if (!f.size) return 'Fichier vide'
  return null
}

/** Contenu d'un fichier en base64 (sans l'entête « data: ») */
export function fichierEnBase64(f) {
  return new Promise((ok, ko) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] || '')
    r.onerror = () => ko(new Error('Fichier illisible'))
    r.readAsDataURL(f)
  })
}

// ── Données ──
export const chargerOffres = async () => must(await supabase.from('hr_job_offers')
  .select('id, job_id, title, contract_type, location, working_time, salary, missions, profile, conditions, start_on, status, published_at, closed_at, created_at')
  .order('created_at', { ascending: false }))

export async function enregistrerOffre(o) {
  const ligne = {
    job_id: o.job_id || null, title: String(o.title || '').trim(), contract_type: o.contract_type || 'cdi',
    location: String(o.location || '').trim() || null, working_time: String(o.working_time || '').trim() || null,
    salary: String(o.salary || '').trim() || null, missions: String(o.missions || '').trim(),
    profile: String(o.profile || '').trim() || null, conditions: String(o.conditions || '').trim() || null,
    start_on: o.start_on || null,
  }
  if (o.id) return (await enregistrerOuLever(supabase.from('hr_job_offers').update(ligne).eq('id', o.id)))[0]
  return must(await supabase.from('hr_job_offers').insert(ligne).select('id').single())
}
export const changerStatutOffre = async (id, status) => enregistrerOuLever(supabase.from('hr_job_offers').update({ status }).eq('id', id))
export const publierOffre = async (id) => must(await supabase.rpc('hr_offre_publier', { p_id: id }))
export const supprimerOffre = async (id) => enregistrerOuLever(supabase.from('hr_job_offers').delete().eq('id', id))

export const chargerCandidatures = async () => must(await supabase.from('hr_applications')
  .select('id, offer_id, first_name, last_name, email, phone, message, talent_pool, source, stage, stage_changed_at, last_contact_at, refusal_note, notes, person_id, archived_at, created_at, hr_application_files(id, file_name, mime_type, size_bytes)')
  .order('created_at', { ascending: false }))

export async function ajouterCandidature(a) {
  return must(await supabase.from('hr_applications').insert({
    offer_id: a.offer_id || null, first_name: String(a.first_name || '').trim(), last_name: String(a.last_name || '').trim(),
    email: String(a.email || '').trim().toLowerCase() || null, phone: String(a.phone || '').trim() || null,
    message: String(a.message || '').trim() || null, talent_pool: !!a.talent_pool,
  }).select('id').single())
}
export const modifierCandidature = async (id, champs) => enregistrerOuLever(supabase.from('hr_applications').update(champs).eq('id', id))
export const supprimerCandidature = async (id) => enregistrerOuLever(supabase.from('hr_applications').delete().eq('id', id))

export async function deposerCv(applicationId, f) {
  const base64 = await fichierEnBase64(f)
  return must(await supabase.rpc('hr_candidature_deposer_cv', { p_application: applicationId, p_name: String(f.name || 'cv').slice(0, 200), p_mime: f.type, p_base64: base64 }))
}
export const supprimerCv = async (id) => enregistrerOuLever(supabase.from('hr_application_files').delete().eq('id', id))

export async function ouvrirCv(id) {
  const d = must(await supabase.rpc('hr_candidature_fichier', { p_id: id }))
  if (!d) throw new Error('Fichier introuvable')
  const bin = atob(d.base64)
  const blob = new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: d.mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = d.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export const chargerEntretiens = async (applicationId) => must(await supabase.from('hr_interviews')
  .select('id, application_id, planned_at, place, interviewers, questions, notes, opinion, done_at, created_at')
  .eq('application_id', applicationId).order('planned_at', { ascending: true, nullsFirst: false }))

export async function enregistrerEntretien(e) {
  const ligne = {
    planned_at: e.planned_at ? new Date(e.planned_at).toISOString() : null, place: String(e.place || '').trim() || null,
    interviewers: String(e.interviewers || '').trim() || null,
    questions: (e.questions || []).filter((q) => String(q.q || '').trim()).map((q) => ({ q: String(q.q).trim(), note: String(q.note || '').trim() })),
    notes: String(e.notes || '').trim() || null, opinion: e.opinion || null, done_at: e.fait ? (e.done_at || new Date().toISOString()) : null,
  }
  if (e.id) return (await enregistrerOuLever(supabase.from('hr_interviews').update(ligne).eq('id', e.id)))[0]
  return must(await supabase.from('hr_interviews').insert({ ...ligne, application_id: e.application_id }).select('id').single())
}
export const supprimerEntretien = async (id) => enregistrerOuLever(supabase.from('hr_interviews').delete().eq('id', id))

export const chargerPropositions = async (applicationId) => must(await supabase.from('hr_hiring_proposals')
  .select('id, application_id, form, contract_type, job_id, job_title, start_on, end_on, weekly_hours, salary, work_place, trial_period, reply_by, status, proposed_by, decided_by, decided_at, decision_note, sent_on, answered_on, person_id, employment_id, created_at')
  .eq('application_id', applicationId).order('created_at', { ascending: false }))

/** Propositions qui attendent la direction (tableau du recrutement) */
export const chargerPropositionsAValider = async () => must(await supabase.from('hr_hiring_proposals')
  .select('id, application_id, job_title, created_at').eq('status', 'a_valider'))

export async function enregistrerProposition(p) {
  const ligne = {
    form: p.form, contract_type: p.contract_type, job_id: p.job_id || null, job_title: String(p.job_title || '').trim(),
    start_on: p.start_on, end_on: p.end_on || null, weekly_hours: p.weekly_hours ? Number(p.weekly_hours) : null,
    salary: String(p.salary || '').trim(), work_place: String(p.work_place || '').trim() || null,
    trial_period: String(p.trial_period || '').trim() || null, reply_by: p.reply_by,
  }
  if (p.id) return (await enregistrerOuLever(supabase.from('hr_hiring_proposals').update(ligne).eq('id', p.id)))[0]
  return must(await supabase.from('hr_hiring_proposals').insert({ ...ligne, application_id: p.application_id }).select('id').single())
}
export const supprimerProposition = async (id) => enregistrerOuLever(supabase.from('hr_hiring_proposals').delete().eq('id', id))
export const deciderProposition = async (id, decision, note = null) => must(await supabase.rpc('hr_proposition_decider', { p_id: id, p_decision: decision, p_note: note }))
export const suivreProposition = async (id, action, date = null, note = null) => must(await supabase.rpc('hr_proposition_suivi', { p_id: id, p_action: action, p_date: date, p_note: note }))

export async function chargerReglagesRecrutement() {
  const rows = must(await supabase.from('hr_settings').select('company_id, recrutement_public, recrutement_spontane, recrutement_contact').limit(1))
  return rows?.[0] || { recrutement_public: false, recrutement_spontane: true, recrutement_contact: '' }
}
export const enregistrerReglagesRecrutement = async (r) => must(await supabase.from('hr_settings').upsert({
  recrutement_public: !!r.recrutement_public, recrutement_spontane: !!r.recrutement_spontane,
  recrutement_contact: String(r.recrutement_contact || '').trim() || null, updated_at: new Date().toISOString(),
}, { onConflict: 'company_id' }))

export const chargerQuestionsPostes = async () => must(await supabase.from('hr_jobs').select('id, interview_questions'))

export async function enregistrerQuestionsPoste(jobId, questions) {
  const q = (questions || []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 30)
  return enregistrerOuLever(supabase.from('hr_jobs').update({ interview_questions: q }).eq('id', jobId))
}

// Module RH, documents et santé au travail (chantier 12, 0301). Droits contrôlés en base :
//   - documents dans le bucket PRIVÉ « rh », chemin <société>/<personne>/<fichier>, servis par liens signés courts ;
//   - ouverture par hr_document_ouvrir(), qui vérifie les droits et journalise la consultation d'un document
//     restreint ou privé par quelqu'un d'autre que la personne ;
//   - suivi de santé administratif seulement : aucune donnée médicale.

import { supabase } from '../../../core/supabase'
import { enregistrerOuLever } from '../../../core/enregistrer'

const must = ({ data, error }) => { if (error) throw error; return data }
const BUCKET = 'rh'

// Catégorie : libellé et confidentialité imposée (null = au choix, « normal » ou « restreint »)
export const CATEGORIES_DOC = {
  // Contrat et avenant : rémunération, donc restreints (« Voir les contrats de travail », choix de H du 18/11, 0525)
  contrat: { label: 'Contrat de travail', conf: 'restreint' },
  avenant: { label: 'Avenant', conf: 'restreint' },
  fiche_poste: { label: 'Fiche de poste', conf: 'normal' },
  attestation: { label: 'Attestation', conf: 'normal' },
  titre: { label: 'Titre, diplôme, permis', conf: 'normal' },
  justificatif: { label: 'Justificatif d\'absence', conf: 'restreint' },
  sante: { label: 'Santé au travail (avis, convocation)', conf: 'restreint' },
  bulletin: { label: 'Bulletin de paie', conf: 'prive' },
  dpae: { label: 'DPAE (accusé de réception)', conf: 'restreint' },
  autre: { label: 'Autre document', conf: null },
}
export const CONFIDENTIALITES = {
  normal: { label: 'Dossier', badge: 'badge-neutral', aide: 'Visible de qui voit les dossiers du personnel' },
  restreint: { label: 'Restreint', badge: 'badge-warning', aide: 'Visible de la personne et de la RH seulement ; consultation notée au journal' },
  prive: { label: 'Privé', badge: 'badge-danger', aide: 'Visible de la personne et de la RH seulement ; consultation notée au journal' },
}

export const TYPES_HABILITATION = {
  habilitation_electrique: 'Habilitation électrique',
  autorisation_conduite: 'Autorisation de conduite',
  sst: 'Sauveteur secouriste du travail',
  incendie: 'Sécurité incendie',
  apsad: 'Certification APSAD',
  permis: 'Permis de conduire',
  autre: 'Autre titre',
}

export const TYPES_VISITE = {
  information_prevention: 'Visite d\'information et de prévention',
  embauche: 'Visite d\'embauche',
  periodique: 'Visite périodique',
  reprise: 'Visite de reprise',
  prereprise: 'Visite de préreprise',
  mi_carriere: 'Visite de mi-carrière',
  demande: 'Visite à la demande',
  non_contre_indication: 'Attestation de non contre-indication (5 ans)',
}

// Symboles d'habilitation électrique (NF C18-510) et catégories de conduite (recommandations CNAM R489, R486, R482)
export const SYMBOLES_HABILITATION = ['B0', 'H0', 'H0V', 'BF', 'HF', 'BS', 'BE manœuvre', 'HE manœuvre', 'BR', 'B1', 'B1V', 'B2', 'B2V', 'BC', 'HC', 'H1', 'H1V', 'H2', 'H2V', 'BE essai', 'BE mesurage', 'BE vérification', 'BP']
export const CATEGORIES_CONDUITE = ['R489 1A', 'R489 1B', 'R489 2A', 'R489 2B', 'R489 3', 'R489 4', 'R489 5', 'R489 6', 'R489 7', 'R485 1', 'R485 2', 'R486 A', 'R486 B', 'R486 C', 'R482 A', 'R482 B1', 'R482 C1', 'R482 F']

// Consignes de travail du service de santé au travail, sans motif médical (0386)
export const TYPES_CONSIGNE = {
  hauteur: 'Pas de travail en hauteur',
  charges: 'Pas de port de charges lourdes',
  electrique: 'Pas de travaux électriques',
  conduite: 'Pas de conduite (engins, véhicules)',
  travail_isole: 'Pas de travail isolé',
  nuit: 'Pas de travail de nuit',
  autre: 'Autre consigne',
}
export const ISSUES_INAPTITUDE = { reclassement: 'Reclassement', licenciement: 'Licenciement', reprise_salaire: 'Reprise du salaire', autre: 'Autre' }

export const chargerConsignes = async (personId) => must(await supabase.from('hr_work_restrictions')
  .select('*').eq('person_id', personId).order('starts_on', { ascending: false }))
export async function enregistrerConsigne(c) {
  const { id, ...reste } = c
  const ligne = { ...reste, label: reste.label?.trim() || null, ends_on: reste.ends_on || null, starts_on: reste.starts_on || new Date().toISOString().slice(0, 10) }
  if (id) return enregistrerOuLever(supabase.from('hr_work_restrictions').update(ligne).eq('id', id))
  return must(await supabase.from('hr_work_restrictions').insert(ligne))
}
export const supprimerConsigne = async (id) => enregistrerOuLever(supabase.from('hr_work_restrictions').delete().eq('id', id))
export async function chargerVigilance() {
  const { data, error } = await supabase.from('v_hr_vigilance').select('*').order('echeance')
  if (error) return []
  return data || []
}
export const CONCLUSIONS = {
  apte: { label: 'Apte', badge: 'badge-success' },
  apte_amenagements: { label: 'Apte avec aménagements', badge: 'badge-warning' },
  inapte: { label: 'Inapte', badge: 'badge-danger' },
  sans_avis: { label: 'Sans avis', badge: 'badge-neutral' },
}

export const TYPES_FICHIER = 'application/pdf,image/jpeg,image/png,image/webp'
export const TAILLE_MAX = 15 * 1024 * 1024

/** Échéance : expirée, proche (moins de 60 jours) ou lointaine */
export function etatEcheance(iso, aujourdhui = new Date().toISOString().slice(0, 10)) {
  if (!iso) return null
  const jours = Math.round((new Date(`${iso}T12:00:00`) - new Date(`${aujourdhui}T12:00:00`)) / 86400000)
  if (jours < 0) return { badge: 'badge-danger', label: 'Dépassée', jours }
  if (jours <= 60) return { badge: 'badge-warning', label: jours === 0 ? 'Aujourd\'hui' : `Dans ${jours} j`, jours }
  return { badge: 'badge-success', label: 'À jour', jours }
}

/** Nom de fichier sans accent ni caractère spécial (chemin de stockage) */
export function nomFichierSur(nom) {
  const base = String(nom || 'document').normalize('NFD').replace(/[̀-ͯ]/g, '')
  return base.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(-80) || 'document'
}

// ─── Documents ───
// Durées de conservation sourcées (lues le 04/12/2026). Seules les catégories dont la durée est fixée par un texte ont
// une date proposée ; les autres se règlent à la main (« À conserver jusqu'au »), à voir avec l'expert : le référentiel
// CNIL du 02/04/2026 garde le dossier pendant la relation de travail, puis dans la limite du délai de prescription.
export const CONSERVATION = {
  bulletin: { ans: 5, source: 'Code du travail, L3243-4 : double du bulletin de paie conservé cinq ans' },
}
/** Date de fin de conservation proposée (AAAA-MM-JJ) à partir de la date du document, ou null */
export function finConservationDoc(category, docDate, aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })) {
  const r = CONSERVATION[category]
  if (!r) return null
  const d = new Date(`${String(docDate || aujourdhui).slice(0, 10)}T12:00:00`)
  d.setFullYear(d.getFullYear() + r.ans)
  return d.toLocaleDateString('sv-SE')
}
export const chargerDocuments = async (personId) => must(await supabase.from('hr_documents')
  .select('id, person_id, company_id, category, confidentiality, title, doc_date, retention_until, file_name, mime_type, size_bytes, created_at')
  .eq('person_id', personId).order('doc_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }))

/** Dépose le fichier puis enregistre le document ; en cas de refus de la base, le fichier est retiré */
export async function deposerDocument({ companyId, personId, file, category, confidentiality, title, docDate = null, employmentId = null, generatedFrom = null, contentSha256 = null, retentionUntil = undefined }) {
  if (!file) throw new Error('Choisissez un fichier')
  if (file.size > TAILLE_MAX) throw new Error('Fichier trop lourd (15 Mo au plus)')
  const id = crypto.randomUUID()
  const path = `${companyId}/${personId}/${id}-${nomFichierSur(file.name)}`
  must(await supabase.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type || undefined }))
  const { data, error } = await supabase.from('hr_documents').insert({
    id, company_id: companyId, person_id: personId, employment_id: employmentId, category, confidentiality,
    title: title?.trim() || CATEGORIES_DOC[category]?.label || file.name, doc_date: docDate || null,
    // Fin de conservation : saisie, sinon proposée pour les catégories à durée fixée par un texte
    retention_until: retentionUntil === undefined ? finConservationDoc(category, docDate) : (retentionUntil || null),
    file_path: path, file_name: file.name, mime_type: file.type || null, size_bytes: file.size,
    // Contrat ou avenant généré (0525) : modèle d'origine et empreinte du PDF
    ...(generatedFrom ? { generated_from: generatedFrom, content_sha256: contentSha256 } : {}),
  }).select('id').single()
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]).catch(() => {})
    throw error
  }
  return data
}

/** Ouvre un document dans un nouvel onglet (lien signé de 2 minutes, consultation journalisée par la base) */
export async function ouvrirDocument(id) {
  const fenetre = window.open('', '_blank')
  try {
    const path = must(await supabase.rpc('hr_document_ouvrir', { p_doc: id }))
    const { signedUrl } = must(await supabase.storage.from(BUCKET).createSignedUrl(path, 120))
    if (fenetre) fenetre.location.href = signedUrl
    else window.location.href = signedUrl
  } catch (e) {
    if (fenetre) fenetre.close()
    throw e
  }
}

export const modifierConservation = async (id, date) => enregistrerOuLever(supabase.from('hr_documents').update({ retention_until: date || null }).eq('id', id))
/** Documents dont la fin de conservation est passée (lus selon les droits de chacun) */
export const chargerDocumentsAEffacer = async (aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })) => must(await supabase.from('hr_documents')
  .select('id, person_id, category, title, doc_date, retention_until, file_name').lte('retention_until', aujourdhui).order('retention_until'))

/** Efface le fichier puis la ligne : le stockage ne laisse effacer un fichier que tant que sa ligne est lisible (0303) */
export async function supprimerDocument(doc) {
  const path = must(await supabase.from('hr_documents').select('file_path').eq('id', doc.id).single()).file_path
  // Avenant signé (0525) : son scan ne s'efface pas (vérifié avant de toucher au fichier)
  if (must(await supabase.rpc('hr_document_protege', { p_doc: doc.id }))) throw new Error('Ce document est l\'avenant signé : il ne se supprime pas')
  const { data: effaces, error } = await supabase.storage.from(BUCKET).remove([path])
  if (error) throw error
  if (!effaces?.length) throw new Error('Le fichier n\'a pas pu être effacé : document conservé')
  await enregistrerOuLever(supabase.from('hr_documents').delete().eq('id', doc.id), { message: 'Fichier effacé, mais la fiche du document n\'a pas pu être supprimée : rechargez la page et réessayez.' })
}

// ─── Habilitations ───
export const chargerHabilitations = async (personId) => must(await supabase.from('hr_qualifications')
  .select('*').eq('person_id', personId).is('archived_at', null).order('expires_on', { ascending: true, nullsFirst: false }))

export async function enregistrerHabilitation(h) {
  const { id, ...reste } = h
  const ligne = {
    ...reste,
    label: reste.label?.trim(),
    issuer: reste.issuer?.trim() || null,
    notes: reste.notes?.trim() || null,
    obtained_on: reste.obtained_on || null,
    expires_on: reste.expires_on || null,
    document_id: reste.document_id || null,
    symbols: Array.isArray(reste.symbols) && reste.symbols.length ? reste.symbols : null,
    scope: reste.scope?.trim() || null,
  }
  if (id) return enregistrerOuLever(supabase.from('hr_qualifications').update(ligne).eq('id', id))
  return must(await supabase.from('hr_qualifications').insert(ligne))
}
export const archiverHabilitation = async (id) => enregistrerOuLever(supabase.from('hr_qualifications').update({ archived_at: new Date().toISOString() }).eq('id', id))

// ─── Suivi de santé au travail (administratif) ───
export const chargerSuivisSante = async (personId) => must(await supabase.from('hr_medical_followups')
  .select('*').eq('person_id', personId).order('visit_on', { ascending: false, nullsFirst: true }))

export async function enregistrerSuiviSante(s) {
  const { id, ...reste } = s
  const ligne = {
    ...reste,
    visit_on: reste.visit_on || null,
    next_due_on: reste.next_due_on || null,
    conclusion: reste.conclusion || null,
    accommodation: reste.accommodation?.trim() || null,
    document_id: reste.document_id || null,
    nci_scope: reste.visit_type === 'non_contre_indication' && Array.isArray(reste.nci_scope) && reste.nci_scope.length ? reste.nci_scope : null,
    inaptitude_outcome: reste.conclusion === 'inapte' ? (reste.inaptitude_outcome || null) : null,
    inaptitude_closed_on: reste.conclusion === 'inapte' ? (reste.inaptitude_closed_on || null) : null,
  }
  if (id) return enregistrerOuLever(supabase.from('hr_medical_followups').update(ligne).eq('id', id))
  return must(await supabase.from('hr_medical_followups').insert(ligne))
}
export const supprimerSuiviSante = async (id) => enregistrerOuLever(supabase.from('hr_medical_followups').delete().eq('id', id))

// ─── Échéances (vue aux droits du lecteur) ───
export const chargerEcheances = async ({ personId = null, jusquAu = null } = {}) => {
  let q = supabase.from('v_hr_echeances').select('*').order('due_on')
  if (personId) q = q.eq('person_id', personId)
  if (jusquAu) q = q.lte('due_on', jusquAu)
  return must(await q)
}

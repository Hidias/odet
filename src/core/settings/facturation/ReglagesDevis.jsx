import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { supabase } from '../../supabase'
import { enregistrer } from '../../enregistrer'
import { Field } from '../shared'
import { METIERS } from '../../../modules/commercial/lib/metierDevis'

// Paramètres › Banque et facturation › Devis (0443) :
//   - objets proposés par métier (liste dans le devis, texte libre gardé) ;
//   - pièces de l'entreprise jointes aux devis selon le métier (attestations d'assurance responsabilité civile
//     professionnelle et décennale pour l'installation et les travaux), avec leur validité.
// Les conditions générales de chaque métier sont dans Qualité › Documents › Conditions commerciales.

const KINDS = [
  ['rc_pro', 'Attestation responsabilité civile professionnelle'],
  ['decennale', 'Attestation décennale'],
  ['kbis', 'Extrait Kbis'],
  ['autre', 'Autre pièce'],
]
const libelleKind = (k) => KINDS.find(([id]) => id === k)?.[1] || k
// Mentions des devis (0444) : textes réglables, champs entre accolades remplis par l'outil
const MENTIONS = [
  ['cgv', 'Acceptation des conditions générales', 'Près de la signature, sur tout devis qui joint des conditions générales'],
  ['distance', 'Devis établi à distance', 'Champs {date} et {infos}. Imprimée quand la case est cochée sur le devis'],
  ['materiel', 'Prix du matériel', 'Devis de vente de matériel, ou de travaux avec du matériel'],
  ['acompte', 'Acompte à la commande', 'Champ {pct}. Imprimée quand un acompte est saisi (vente, installation)'],
  ['delai', 'Délai de livraison ou d\'intervention', 'Champ {delai}'],
  ['eco', 'Éco-participation', 'Champ {montant} : total compris dans les lignes de matériel'],
  ['retractation', 'Rétractation (particulier)', 'Contrat conclu hors établissement ou à distance ; le formulaire type est joint'],
  ['garanties', 'Garanties légales (particulier)', 'Vente de matériel à un particulier'],
  ['tva_reduite', 'Taux réduit de TVA (particulier)', 'Attestation du client près de la signature, travaux à 10 % ou 5,5 %. À valider par l\'expert-comptable'],
  ['rc_pro', 'Assurance responsabilité civile professionnelle', 'Champs {assureur}, {contrat}, {couverture} repris de la pièce valable ci-dessous (installation et travaux)'],
  ['decennale', 'Assurance décennale', 'Mêmes champs, depuis l\'attestation décennale valable (installation et travaux)'],
  ['dechets', 'Déchets de chantier', 'Champ {dechets} saisi sur le devis de travaux'],
]
const vide = { kind: 'rc_pro', label: '', insurer: '', policy_number: '', coverage: '', valid_from: '', valid_until: '' }
const frDate = (d) => (d ? d.split('-').reverse().join('/') : '')

// Fichier du stockage privé « documents » : lien signé de 5 minutes (fenêtre ouverte avant, pour ne pas être bloquée)
async function voirPiece(path) {
  const w = window.open('', '_blank')
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 300)
  if (error || !data?.signedUrl) { if (w) w.close(); toast.error('Fichier introuvable ou accès refusé'); return }
  if (w) w.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

export default function ReglagesDevis() {
  const [r, setR] = useState(null)
  const [textes, setTextes] = useState({})
  const [mentions, setMentions] = useState({})
  const [occupe, setOccupe] = useState(false)
  const [pieces, setPieces] = useState([])
  const [nouvelle, setNouvelle] = useState(vide)
  const [fichier, setFichier] = useState(null)

  const chargerPieces = () => supabase.from('company_papers').select('*').order('kind').order('valid_until', { ascending: false })
    .then(({ data }) => setPieces(data || []), () => setPieces([]))

  useEffect(() => {
    supabase.from('billing_settings').select('company_id, objets_devis, mentions_devis').limit(1).maybeSingle().then(({ data, error }) => {
      if (error) {
        // Avant 0444 : seuls les objets
        supabase.from('billing_settings').select('company_id, objets_devis').limit(1).maybeSingle().then(({ data: d2 }) => {
          if (!d2 || !('objets_devis' in d2)) return
          setR(d2)
          setTextes(Object.fromEntries(METIERS.map((m) => [m.id, (d2.objets_devis?.[m.id] || []).join('\n')])))
        })
        return
      }
      if (!data || !('objets_devis' in data)) return
      setR(data)
      setMentions(data.mentions_devis || {})
      setTextes(Object.fromEntries(METIERS.map((m) => [m.id, (data.objets_devis?.[m.id] || []).join('\n')])))
    })
    chargerPieces()
  }, [])
  if (!r) return null

  const enregistrerObjets = async () => {
    setOccupe(true)
    const objets = Object.fromEntries(METIERS.map((m) => [m.id, [...new Set(String(textes[m.id] || '').split('\n').map((l) => l.trim()).filter(Boolean))].slice(0, 40)]))
    const { error } = await enregistrer(supabase.from('billing_settings').update({ objets_devis: objets, updated_at: new Date().toISOString() }).eq('company_id', r.company_id), { colonnes: 'company_id' })
    setOccupe(false)
    if (error) return toast.error(error.message)
    toast.success('Objets des devis enregistrés')
  }

  const enregistrerMentions = async () => {
    setOccupe(true)
    const m = Object.fromEntries(MENTIONS.map(([k]) => [k, String(mentions[k] || '').trim()]))
    // Réglage HT seul gardé avec les mentions (même ligne de réglages, pas de colonne de plus)
    m.ht_seul_pros = mentions.ht_seul_pros === 'oui' ? 'oui' : ''
    const { error } = await enregistrer(supabase.from('billing_settings').update({ mentions_devis: m, updated_at: new Date().toISOString() }).eq('company_id', r.company_id), { colonnes: 'company_id' })
    setOccupe(false)
    if (error) return toast.error(error.message)
    toast.success('Mentions des devis enregistrées')
  }

  const ajouterPiece = async () => {
    if (!nouvelle.label.trim()) return toast.error('Donnez un nom à la pièce')
    if (!fichier) return toast.error('Choisissez le fichier PDF de la pièce')
    if (fichier.type !== 'application/pdf') return toast.error('La pièce doit être un PDF')
    if (fichier.size > 5 * 1024 * 1024) return toast.error('Fichier trop lourd (5 Mo au plus)')
    if (nouvelle.valid_from && nouvelle.valid_until && nouvelle.valid_until < nouvelle.valid_from) return toast.error('La fin de validité précède son début')
    setOccupe(true)
    try {
      const nom = fichier.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80)
      const path = `entreprise/${r.company_id}/pieces/${Date.now()}-${nom}`
      const { error: eUp } = await supabase.storage.from('documents').upload(path, fichier, { contentType: 'application/pdf', upsert: false })
      if (eUp) throw eUp
      const { error } = await supabase.from('company_papers').insert({
        kind: nouvelle.kind, label: nouvelle.label.trim(), insurer: nouvelle.insurer.trim() || null,
        policy_number: nouvelle.policy_number.trim() || null, coverage: nouvelle.coverage.trim() || null,
        valid_from: nouvelle.valid_from || null, valid_until: nouvelle.valid_until || null, file_path: path, file_name: nom,
      })
      if (error) throw error
      toast.success('Pièce ajoutée')
      setNouvelle(vide); setFichier(null)
      chargerPieces()
    } catch (e) {
      toast.error(e.message || 'Ajout impossible')
    }
    setOccupe(false)
  }

  const retirerPiece = async (pc) => {
    const { error } = await enregistrer(supabase.from('company_papers').delete().eq('id', pc.id))
    if (error) return toast.error(error.message)
    toast.success('Pièce retirée des devis')
    chargerPieces()
  }

  const jour = new Date().toISOString().slice(0, 10)
  return (
    <>
      <h2 className="section-title">Devis : objets proposés par métier</h2>
      <p className="text-ui-sm text-gray-500">Un objet par ligne. Le devis les propose selon son métier ; on peut toujours écrire un objet libre.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {METIERS.map((m) => (
          <Field key={m.id} label={m.label}>
            <textarea className="input" rows={4} value={textes[m.id] || ''} onChange={(e) => setTextes({ ...textes, [m.id]: e.target.value })} />
          </Field>
        ))}
      </div>
      <div><button type="button" className="btn btn-secondary" disabled={occupe} onClick={enregistrerObjets}>Enregistrer les objets</button></div>

      {'mentions_devis' in r && (
        <>
          <h2 className="section-title">Devis : mentions</h2>
          <p className="text-ui-sm text-gray-500">Imprimées selon le métier du devis et le client. Un texte vide n'est pas imprimé. Les conditions générales jointes sont celles validées dans Qualité › Documents.</p>
          {/* HT seul (demande de Hubert du 16/11) : jamais pour un particulier, qui doit voir la somme TTC */}
          <label className="flex items-start gap-2 text-ui text-gray-700 cursor-pointer">
            <input type="checkbox" className="mt-1" checked={mentions.ht_seul_pros === 'oui'} onChange={(e) => setMentions({ ...mentions, ht_seul_pros: e.target.checked ? 'oui' : '' })} />
            <span>Devis aux professionnels : montrer seulement le HT (taux de TVA rappelé, « en sus »). Un devis à un particulier garde toujours le total TTC.</span>
          </label>
          <div className="grid grid-cols-1 gap-4">
            {MENTIONS.map(([k, label, hint]) => (
              <Field key={k} label={label} hint={hint}>
                <textarea className="input" rows={2} value={mentions[k] || ''} onChange={(e) => setMentions({ ...mentions, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
          <div><button type="button" className="btn btn-secondary" disabled={occupe} onClick={enregistrerMentions}>Enregistrer les mentions</button></div>
        </>
      )}

      <h2 className="section-title">Devis : pièces de l'entreprise</h2>
      <p className="text-ui-sm text-gray-500">Jointes toutes seules aux devis d'installation et de travaux (responsabilité civile professionnelle, décennale) tant qu'elles sont valables. Les conditions générales de chaque métier se rédigent dans Qualité › Documents › Conditions commerciales.</p>
      {pieces.length > 0 && (
        <ul className="divide-y border rounded-ui-sm">
          {pieces.map((pc) => {
            const echue = pc.valid_until && pc.valid_until < jour
            return (
              <li key={pc.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{pc.label}</p>
                  <p className="text-ui-sm text-gray-500">{libelleKind(pc.kind)}{pc.insurer ? ` · ${pc.insurer}` : ''}{pc.policy_number ? `, contrat ${pc.policy_number}` : ''}{pc.coverage ? ` · ${pc.coverage}` : ''}</p>
                  <p className={`text-ui-sm ${echue ? 'text-[rgb(var(--c-danger))] font-semibold' : 'text-gray-500'}`}>{pc.valid_until ? `${echue ? 'Échue le' : 'Valable jusqu\'au'} ${frDate(pc.valid_until)}` : 'Sans date de fin'}</p>
                </div>
                <div className="flex gap-2">
                  {pc.file_path && <button type="button" className="btn btn-sm btn-secondary" onClick={() => voirPiece(pc.file_path)}>Voir</button>}
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => retirerPiece(pc)}>Retirer</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Type de pièce">
          <select className="select" value={nouvelle.kind} onChange={(e) => setNouvelle({ ...nouvelle, kind: e.target.value })}>
            {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Nom de la pièce"><input className="input" value={nouvelle.label} onChange={(e) => setNouvelle({ ...nouvelle, label: e.target.value })} placeholder="Ex : Attestation décennale 2027" /></Field>
        <Field label="Assureur"><input className="input" value={nouvelle.insurer} onChange={(e) => setNouvelle({ ...nouvelle, insurer: e.target.value })} /></Field>
        <Field label="Numéro de contrat"><input className="input" value={nouvelle.policy_number} onChange={(e) => setNouvelle({ ...nouvelle, policy_number: e.target.value })} /></Field>
        <Field label="Couverture géographique" hint="Repris dans les mentions des devis de travaux"><input className="input" value={nouvelle.coverage} onChange={(e) => setNouvelle({ ...nouvelle, coverage: e.target.value })} placeholder="Ex : France métropolitaine" /></Field>
        <Field label="Fichier (PDF)"><input className="input" type="file" accept="application/pdf" onChange={(e) => setFichier(e.target.files?.[0] || null)} /></Field>
        <Field label="Valable à partir du"><input className="input" type="date" value={nouvelle.valid_from} onChange={(e) => setNouvelle({ ...nouvelle, valid_from: e.target.value })} /></Field>
        <Field label="Valable jusqu'au"><input className="input" type="date" value={nouvelle.valid_until} onChange={(e) => setNouvelle({ ...nouvelle, valid_until: e.target.value })} /></Field>
      </div>
      <div><button type="button" className="btn btn-secondary" disabled={occupe} onClick={ajouterPiece}>Ajouter la pièce</button></div>
    </>
  )
}

// Recrutement (0539, choix de H du 04/12) : la RH suit les candidatures par étapes, la direction publie les offres et
// valide les propositions d'embauche. Une proposition acceptée crée la fiche du personnel et le contrat brouillon (les
// échéances DPAE, contrat à remettre et accueil sécurité suivent). Rien n'est envoyé par l'outil.

import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Briefcase, CalendarPlus, ExternalLink, FileDown, FileText, Mail, Plus, Trash2, UserPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, Spinner } from '../../../ui/EmptyState'
import { Sheet } from '../../../ui/Sheet'
import { confirmer } from '../../../ui/Confirm'
import { enVueGroupe, societeActive } from '../../../core/company/societes'
import { useAuthStore } from '../../../core/store'
import { useBranding } from '../../../core/branding/BrandingProvider'
import { chargerPostes } from '../lib/rhPostes'
import {
  ETAPES, ETAPES_MANUELLES, CONTRATS, STATUTS_OFFRE, AVIS, FORMES, STATUTS_PROPOSITION,
  controlerOffre, controlerProposition, nomCandidat, parEtape, texteConservation, erreurFichierCv,
  chargerOffres, enregistrerOffre, changerStatutOffre, publierOffre, supprimerOffre,
  chargerCandidatures, ajouterCandidature, modifierCandidature, supprimerCandidature, deposerCv, supprimerCv, ouvrirCv,
  chargerEntretiens, enregistrerEntretien, supprimerEntretien,
  chargerPropositions, chargerPropositionsAValider, enregistrerProposition, supprimerProposition, deciderProposition, suivreProposition,
  chargerReglagesRecrutement, enregistrerReglagesRecrutement, enregistrerQuestionsPoste, chargerQuestionsPostes,
  preparerProposition, telechargerPropositionPDF, messageCandidat, lienMail, telechargerIcsEntretien,
} from '../lib/rhRecrutement'

const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
const dateFr = (d) => (d ? new Date(String(d).length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR') : '')
const dateHeureFr = (d) => (d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '')
const versSaisie = (d) => {
  if (!d) return ''
  const x = new Date(d)
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function Champ({ label, children, className = '' }) {
  return <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>
}

// ── Offre ──
function OffreSheet({ offre, postes, onClose, onSaved }) {
  const [v, setV] = useState(() => ({
    id: offre?.id, job_id: offre?.job_id || '', title: offre?.title || '', contract_type: offre?.contract_type || 'cdi',
    location: offre?.location || '', working_time: offre?.working_time || '', salary: offre?.salary || '',
    missions: offre?.missions || '', profile: offre?.profile || '', conditions: offre?.conditions || '', start_on: offre?.start_on || '',
  }))
  const [busy, setBusy] = useState(false)
  const c = controlerOffre(v)
  const choisirPoste = (id) => {
    const p = postes.find((x) => x.id === id)
    setV({ ...v, job_id: id, title: v.title || (p ? `${p.name} (H/F)` : '') })
  }
  const enregistrer = async (e) => {
    e.preventDefault()
    if (c.erreurs.length) { toast.error(c.erreurs[0]); return }
    setBusy(true)
    try { await enregistrerOffre(v); toast.success('Offre enregistrée'); onSaved() } catch (er) { toast.error(er.message) }
    setBusy(false)
  }
  return (
    <Sheet title={offre?.id ? 'Modifier l\'offre' : 'Nouvelle offre d\'emploi'} onClose={onClose} size="lg">
      <form onSubmit={enregistrer} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Champ label="Poste (reprend ses exigences et ses questions d'entretien)">
            <select className="select" value={v.job_id} onChange={(e) => choisirPoste(e.target.value)}>
              <option value="">Aucun</option>
              {postes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Champ>
          <Champ label="Intitulé de l'offre"><input className="input" required maxLength={150} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="Technicien de maintenance (H/F)" /></Champ>
          <Champ label="Contrat">
            <select className="select" value={v.contract_type} onChange={(e) => setV({ ...v, contract_type: e.target.value })}>
              {Object.entries(CONTRATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Champ>
          <Champ label="Lieu"><input className="input" maxLength={200} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} /></Champ>
          <Champ label="Temps de travail"><input className="input" maxLength={200} value={v.working_time} onChange={(e) => setV({ ...v, working_time: e.target.value })} placeholder="Temps plein, 35 h" /></Champ>
          <Champ label="Rémunération (facultatif)"><input className="input" maxLength={200} value={v.salary} onChange={(e) => setV({ ...v, salary: e.target.value })} /></Champ>
          <Champ label="Début souhaité"><input className="input" type="date" value={v.start_on} onChange={(e) => setV({ ...v, start_on: e.target.value })} /></Champ>
        </div>
        <Champ label="Missions"><textarea className="input" rows={4} required maxLength={5000} value={v.missions} onChange={(e) => setV({ ...v, missions: e.target.value })} /></Champ>
        <Champ label="Profil recherché"><textarea className="input" rows={3} maxLength={5000} value={v.profile} onChange={(e) => setV({ ...v, profile: e.target.value })} /></Champ>
        <Champ label="Conditions (horaires, véhicule, avantages)"><textarea className="input" rows={2} maxLength={3000} value={v.conditions} onChange={(e) => setV({ ...v, conditions: e.target.value })} /></Champ>
        {(c.erreurs.length > 0 || c.attention.length > 0) && (
          <div className="rounded-ui-sm border border-amber-300 bg-amber-50 p-3 text-ui-sm text-amber-900 space-y-1" role="status">
            {c.erreurs.map((x) => <p key={x}><strong>À corriger :</strong> {x}</p>)}
            {c.attention.map((x) => <p key={x}>{x}</p>)}
          </div>
        )}
        <p className="text-ui-sm text-gray-600">L'offre est enregistrée en brouillon. La direction la relit et la publie sur la page « Nous recrutons ».</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary min-h-[44px]" disabled={busy}>Enregistrer</button>
          <button type="button" className="btn btn-ghost min-h-[44px]" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  )
}

// ── Candidature ajoutée à la main (reçue par mail, papier, téléphone) ──
function NouvelleCandidature({ offres, onClose, onSaved }) {
  const [v, setV] = useState({ offer_id: '', first_name: '', last_name: '', email: '', phone: '', message: '', talent_pool: false })
  const [cv, setCv] = useState(null)
  const [busy, setBusy] = useState(false)
  const enregistrer = async (e) => {
    e.preventDefault()
    if (!v.email.trim() && !v.phone.trim()) { toast.error('Un téléphone ou une adresse mail est requis'); return }
    const ef = erreurFichierCv(cv)
    if (ef) { toast.error(ef); return }
    setBusy(true)
    try {
      const a = await ajouterCandidature(v)
      if (cv) await deposerCv(a.id, cv)
      toast.success('Candidature ajoutée')
      onSaved()
    } catch (er) { toast.error(er.message) }
    setBusy(false)
  }
  return (
    <Sheet title="Ajouter une candidature" onClose={onClose}>
      <form onSubmit={enregistrer} className="space-y-3">
        <Champ label="Offre">
          <select className="select" value={v.offer_id} onChange={(e) => setV({ ...v, offer_id: e.target.value })}>
            <option value="">Candidature spontanée</option>
            {offres.filter((o) => o.status !== 'brouillon').map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
        </Champ>
        <div className="grid gap-3 sm:grid-cols-2">
          <Champ label="Prénom"><input className="input" required maxLength={80} value={v.first_name} onChange={(e) => setV({ ...v, first_name: e.target.value })} /></Champ>
          <Champ label="Nom"><input className="input" required maxLength={80} value={v.last_name} onChange={(e) => setV({ ...v, last_name: e.target.value })} /></Champ>
          <Champ label="Téléphone"><input className="input" type="tel" maxLength={40} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Champ>
          <Champ label="Adresse mail"><input className="input" type="email" maxLength={200} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Champ>
        </div>
        <Champ label="CV (PDF, image ou Word, 3 Mo au plus)"><input className="input" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => setCv(e.target.files?.[0] || null)} /></Champ>
        <Champ label="Message ou note"><textarea className="input" rows={3} maxLength={3000} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} /></Champ>
        <label className="flex items-start gap-2 min-h-[44px] text-ui"><input type="checkbox" className="mt-1" checked={v.talent_pool} onChange={(e) => setV({ ...v, talent_pool: e.target.checked })} />Le candidat accepte qu'on garde sa candidature pour d'autres postes (2 ans au plus)</label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary min-h-[44px]" disabled={busy}>Ajouter</button>
          <button type="button" className="btn btn-ghost min-h-[44px]" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </Sheet>
  )
}

// ── Entretien ──
function EntretienForm({ candidature, entretien, questionsPoste, onSaved, onCancel }) {
  const [v, setV] = useState(() => ({
    id: entretien?.id, application_id: candidature.id, planned_at: versSaisie(entretien?.planned_at), place: entretien?.place || '',
    interviewers: entretien?.interviewers || '', notes: entretien?.notes || '', opinion: entretien?.opinion || '',
    fait: !!entretien?.done_at, done_at: entretien?.done_at || null,
    questions: entretien?.questions?.length ? entretien.questions : (questionsPoste || []).map((q) => ({ q, note: '' })),
  }))
  const [busy, setBusy] = useState(false)
  const setQ = (i, champ, val) => setV({ ...v, questions: v.questions.map((q, j) => (j === i ? { ...q, [champ]: val } : q)) })
  const enregistrer = async (e) => {
    e.preventDefault()
    setBusy(true)
    try { await enregistrerEntretien(v); toast.success('Entretien enregistré'); onSaved() } catch (er) { toast.error(er.message) }
    setBusy(false)
  }
  return (
    <form onSubmit={enregistrer} className="space-y-3 rounded-ui-sm border border-gray-200 p-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Champ label="Date et heure"><input className="input" type="datetime-local" value={v.planned_at} onChange={(e) => setV({ ...v, planned_at: e.target.value })} /></Champ>
        <Champ label="Lieu"><input className="input" maxLength={200} value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} /></Champ>
        <Champ label="Avec"><input className="input" maxLength={300} value={v.interviewers} onChange={(e) => setV({ ...v, interviewers: e.target.value })} /></Champ>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-ui-sm font-semibold">Questions et réponses notées</legend>
        <p className="text-ui-sm text-gray-600">À ne jamais demander : âge, situation de famille, projet d'enfant, santé, origine, religion, opinions, appartenance syndicale.</p>
        {v.questions.map((q, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-2">
            <input className="input" aria-label={`Question ${i + 1}`} maxLength={300} value={q.q} onChange={(e) => setQ(i, 'q', e.target.value)} />
            <input className="input" aria-label={`Réponse notée ${i + 1}`} maxLength={1000} value={q.note} onChange={(e) => setQ(i, 'note', e.target.value)} placeholder="Réponse notée" />
          </div>
        ))}
        {v.questions.length < 40 && <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={() => setV({ ...v, questions: [...v.questions, { q: '', note: '' }] })}><Plus className="w-4 h-4" />Ajouter une question</button>}
      </fieldset>
      <Champ label="Notes"><textarea className="input" rows={3} maxLength={5000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Champ>
      <div className="grid gap-3 sm:grid-cols-2 items-end">
        <Champ label="Avis">
          <select className="select" value={v.opinion} onChange={(e) => setV({ ...v, opinion: e.target.value })}>
            <option value="">Pas encore d'avis</option>
            {Object.entries(AVIS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Champ>
        <label className="flex items-center gap-2 min-h-[44px] text-ui"><input type="checkbox" checked={v.fait} onChange={(e) => setV({ ...v, fait: e.target.checked })} />Entretien fait</label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-[44px]" disabled={busy}>Enregistrer</button>
        <button type="button" className="btn btn-ghost min-h-[44px]" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  )
}

// ── Proposition ──
function PropositionForm({ candidature, offre, postes, onSaved, onCancel }) {
  const poste = postes.find((p) => p.id === offre?.job_id)
  const [v, setV] = useState({
    application_id: candidature.id, form: 'offre', contract_type: offre?.contract_type || 'cdi', job_id: offre?.job_id || '',
    job_title: poste?.name || String(offre?.title || '').replace(/\s*\((h\s*\/\s*f|f\s*\/\s*h)\)\s*$/i, ''),
    start_on: offre?.start_on || '', end_on: '', weekly_hours: '', salary: offre?.salary || '', work_place: offre?.location || '',
    trial_period: '', reply_by: '', qualification: '', candidate_address: '', notice_period: '',
  })
  const [busy, setBusy] = useState(false)
  const erreurs = controlerProposition(v, aujourdhui())
  const enregistrer = async (e) => {
    e.preventDefault()
    if (erreurs.length) { toast.error(erreurs[0]); return }
    setBusy(true)
    try { await enregistrerProposition(v); toast.success('Proposition envoyée à la direction pour validation'); onSaved() } catch (er) { toast.error(er.message) }
    setBusy(false)
  }
  return (
    <form onSubmit={enregistrer} className="space-y-3 rounded-ui-sm border border-gray-200 p-3">
      <fieldset className="space-y-1">
        <legend className="text-ui-sm font-semibold">Forme du document</legend>
        {Object.entries(FORMES).map(([k, f]) => (
          <label key={k} className="flex items-start gap-2 min-h-[44px] text-ui">
            <input type="radio" name="forme" className="mt-1" checked={v.form === k} onChange={() => setV({ ...v, form: k })} />
            <span><strong>{f.label}</strong><br /><span className="text-ui-sm text-gray-600">{f.aide}</span></span>
          </label>
        ))}
        <p className="text-ui-sm text-gray-600">Le choix entre les deux et le texte envoyé sont à faire relire par l'expert.</p>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Champ label="Poste"><input className="input" required maxLength={150} value={v.job_title} onChange={(e) => setV({ ...v, job_title: e.target.value })} /></Champ>
        <Champ label="Contrat">
          <select className="select" value={v.contract_type} onChange={(e) => setV({ ...v, contract_type: e.target.value })}>
            {Object.entries(CONTRATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Champ>
        <Champ label="Date d'entrée"><input className="input" type="date" required value={v.start_on} onChange={(e) => setV({ ...v, start_on: e.target.value })} /></Champ>
        {v.contract_type === 'cdd' && <Champ label="Fin du contrat"><input className="input" type="date" required value={v.end_on} onChange={(e) => setV({ ...v, end_on: e.target.value })} /></Champ>}
        <Champ label="Rémunération"><input className="input" required maxLength={200} value={v.salary} onChange={(e) => setV({ ...v, salary: e.target.value })} placeholder="Montant brut mensuel" /></Champ>
        <Champ label="Heures par semaine"><input className="input" type="number" min="1" max="60" step="0.5" value={v.weekly_hours} onChange={(e) => setV({ ...v, weekly_hours: e.target.value })} /></Champ>
        <Champ label="Lieu de travail"><input className="input" maxLength={300} value={v.work_place} onChange={(e) => setV({ ...v, work_place: e.target.value })} /></Champ>
        <Champ label="Période d'essai"><input className="input" maxLength={200} value={v.trial_period} onChange={(e) => setV({ ...v, trial_period: e.target.value })} /></Champ>
        <Champ label="Qualification ou catégorie"><input className="input" maxLength={200} value={v.qualification} onChange={(e) => setV({ ...v, qualification: e.target.value })} /></Champ>
        <Champ label="Préavis"><input className="input" maxLength={200} value={v.notice_period} onChange={(e) => setV({ ...v, notice_period: e.target.value })} placeholder="Selon la convention collective" /></Champ>
        <Champ label="Adresse du candidat" className="sm:col-span-2"><input className="input" maxLength={300} value={v.candidate_address} onChange={(e) => setV({ ...v, candidate_address: e.target.value })} /></Champ>
        <Champ label="Réponse attendue avant le"><input className="input" type="date" required min={aujourdhui()} value={v.reply_by} onChange={(e) => setV({ ...v, reply_by: e.target.value })} /></Champ>
      </div>
      {erreurs.length > 0 && <p className="text-ui-sm text-amber-900" role="status">{erreurs.join(' · ')}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-[44px]" disabled={busy}>Proposer à la direction</button>
        <button type="button" className="btn btn-ghost min-h-[44px]" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  )
}

function PropositionCarte({ p, candidature, peutSuivre, peutDecider, onChange }) {
  const [busy, setBusy] = useState(false)
  const companyId = societeActive(useAuthStore((st) => st.societes))
  const pdf = async () => {
    setBusy(true)
    try {
      const prep = await preparerProposition({ p, candidature, companyId })
      if (prep.erreur) toast.error(prep.erreur)
      else if (prep.manque.length) toast.error(`À compléter : ${prep.manque.join(', ')}`)
      else {
        const r = await telechargerPropositionPDF(prep)
        if (r.projet) toast('PDF « PROJET » : modèle pas encore validé par l\'expert, ne pas l\'envoyer', { duration: 6000 })
      }
    } catch (er) { toast.error(er.message) }
    setBusy(false)
  }
  const faire = async (fn, ok) => {
    setBusy(true)
    try { await fn(); if (ok) toast.success(ok); onChange() } catch (er) { toast.error(er.message) }
    setBusy(false)
  }
  const decider = async (decision) => {
    const note = decision === 'refuser' ? window.prompt('Motif du refus (facultatif)') : null
    if (note === null && decision === 'refuser') return
    faire(() => deciderProposition(p.id, decision, note), decision === 'valider' ? 'Proposition validée' : 'Proposition refusée')
  }
  const suivre = async (action, question, ok) => {
    if (question && !(await confirmer(question))) return
    faire(() => suivreProposition(p.id, action), ok)
  }
  return (
    <div className="rounded-ui-sm border border-gray-200 p-3 space-y-2">
      <div className="flex flex-wrap justify-between gap-2">
        <strong className="text-ui">{FORMES[p.form]?.label} · {p.job_title}</strong>
        <span className="text-ui-sm text-gray-700">{STATUTS_PROPOSITION[p.status]}</span>
      </div>
      <p className="text-ui-sm text-gray-700">
        {CONTRATS[p.contract_type]}, entrée le {dateFr(p.start_on)}{p.end_on ? `, fin le ${dateFr(p.end_on)}` : ''} · {p.salary}
        {p.work_place ? ` · ${p.work_place}` : ''} · réponse avant le {dateFr(p.reply_by)}
        {p.sent_on ? ` · envoyée le ${dateFr(p.sent_on)}` : ''}{p.answered_on ? ` · réponse le ${dateFr(p.answered_on)}` : ''}
      </p>
      {p.decision_note && <p className="text-ui-sm text-gray-600">Note : {p.decision_note}</p>}
      {p.status === 'acceptee' && p.person_id && <p className="text-ui-sm"><Link to={`/collaborateurs/${p.person_id}`}>Ouvrir la fiche du personnel</Link> : contrat brouillon à compléter, DPAE et accueil sécurité à faire.</p>}
      <div className="flex flex-wrap gap-2">
        {!['refusee_direction', 'retiree'].includes(p.status) && <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" disabled={busy} onClick={pdf}><FileDown className="w-4 h-4" />PDF</button>}
        {p.status === 'a_valider' && peutDecider && <>
          <button type="button" className="btn btn-primary btn-sm min-h-[44px]" disabled={busy} onClick={() => decider('valider')}>Valider (direction)</button>
          <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" disabled={busy} onClick={() => decider('refuser')}>Refuser</button>
        </>}
        {p.status === 'a_valider' && !peutDecider && <span className="text-ui-sm text-gray-600">La direction doit la valider avant l'envoi.</span>}
        {p.status === 'validee' && peutSuivre && <button type="button" className="btn btn-primary btn-sm min-h-[44px]" disabled={busy}
          onClick={() => suivre('envoyee', 'Noter la proposition comme envoyée aujourd\'hui ? Elle part par vous (mail ou remise en main propre), l\'outil n\'envoie rien.', 'Envoi noté')}>Noter l'envoi</button>}
        {p.status === 'envoyee' && peutSuivre && <>
          <button type="button" className="btn btn-primary btn-sm min-h-[44px]" disabled={busy}
            onClick={() => suivre('acceptee', 'Le candidat a accepté ? Sa fiche du personnel et un contrat brouillon seront créés.', 'Embauche notée : fiche du personnel créée')}>Acceptée</button>
          <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" disabled={busy} onClick={() => suivre('declinee', 'Le candidat a décliné la proposition ?', 'Réponse notée')}>Déclinée</button>
        </>}
        {['a_valider', 'validee', 'envoyee'].includes(p.status) && peutSuivre && !(p.status === 'envoyee' && p.form === 'promesse' && aujourdhui() <= p.reply_by) && (
          <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" disabled={busy} onClick={() => suivre('retiree', 'Retirer cette proposition ?', 'Proposition retirée')}>Retirer</button>
        )}
        {p.status === 'envoyee' && p.form === 'promesse' && aujourdhui() <= p.reply_by && <span className="text-ui-sm text-gray-600">Promesse envoyée : pas de retrait avant le {dateFr(p.reply_by)}.</span>}
        {['a_valider', 'refusee_direction', 'retiree'].includes(p.status) && peutSuivre && (
          <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" aria-label="Supprimer la proposition" disabled={busy}
            onClick={async () => { if (await confirmer('Supprimer cette proposition ?')) faire(() => supprimerProposition(p.id), 'Proposition supprimée') }}><Trash2 className="w-4 h-4" /></button>
        )}
      </div>
    </div>
  )
}

// ── Fiche d'une candidature ──
function CandidatureSheet({ candidature: a, offres, postes, peutSuivre, peutDecider, onClose, onChange }) {
  const [entretiens, setEntretiens] = useState(null)
  const [propositions, setPropositions] = useState(null)
  const [edite, setEdite] = useState(null)
  const [nouvelleProp, setNouvelleProp] = useState(false)
  const [notes, setNotes] = useState(a.notes || '')
  const offre = offres.find((o) => o.id === a.offer_id)
  const poste = postes.find((p) => p.id === offre?.job_id)
  const { branding } = useBranding()
  // Messages préparés : la personne relit et envoie de sa boîte (l'outil n'envoie rien)
  const mail = (type, entretien = null) => lienMail(a.email, messageCandidat(type, { candidature: a, offre, entretien, societe: branding?.org_name || '' }))
  const charger = useCallback(() => {
    chargerEntretiens(a.id).then(setEntretiens).catch((e) => toast.error(e.message))
    chargerPropositions(a.id).then(setPropositions).catch((e) => toast.error(e.message))
  }, [a.id])
  useEffect(() => { charger() }, [charger])
  const maj = () => { charger(); onChange() }
  const changerEtape = async (stage) => {
    let champs = { stage }
    if (stage === 'refusee') {
      const motif = window.prompt('Motif (gardé en interne, facultatif)')
      if (motif === null) return
      champs = { stage, refusal_note: motif.trim() || null }
    }
    try { await modifierCandidature(a.id, champs); toast.success('Étape changée'); onChange() } catch (er) { toast.error(er.message) }
  }
  const enregistrerNotes = async () => {
    try { await modifierCandidature(a.id, { notes: notes.trim() || null }); toast.success('Notes enregistrées'); onChange() } catch (er) { toast.error(er.message) }
  }
  const supprimer = async () => {
    if (!(await confirmer(`Supprimer la candidature de ${nomCandidat(a)} et son CV ? (demande du candidat, ou erreur)`))) return
    try { await supprimerCandidature(a.id); toast.success('Candidature supprimée'); onClose(); onChange() } catch (er) { toast.error(er.message) }
  }
  const deposer = async (f) => {
    const ef = erreurFichierCv(f)
    if (ef) { toast.error(ef); return }
    try { await deposerCv(a.id, f); toast.success('CV déposé'); onChange() } catch (er) { toast.error(er.message) }
  }
  const enCours = (propositions || []).some((p) => ['a_valider', 'validee', 'envoyee'].includes(p.status))
  // Candidature archivée : lecture seule (et suppression par la direction, sur demande du candidat)
  const archivee = !!a.archived_at
  const ecrit = peutSuivre && !archivee
  return (
    <Sheet title={nomCandidat(a)} onClose={onClose} size="lg">
      <div className="space-y-5">
        <section className="space-y-1 text-ui">
          <p>{offre ? offre.title : 'Candidature spontanée'} · reçue le {dateFr(a.created_at)}{a.source === 'formulaire' ? ' par la page « Nous recrutons »' : ''}</p>
          <p>{a.phone && <a href={`tel:${a.phone}`}>{a.phone}</a>}{a.phone && a.email ? ' · ' : ''}{a.email && <a href={`mailto:${a.email}`}>{a.email}</a>}</p>
          {a.message && <p className="whitespace-pre-line text-gray-700 rounded-ui-sm bg-gray-50 p-2">{a.message}</p>}
          {ecrit && a.email && (
            <div className="flex flex-wrap gap-2 pt-1">
              <a className="btn btn-ghost btn-sm min-h-[44px]" href={mail('reception')}><Mail className="w-4 h-4" />Accusé de réception</a>
              {a.stage === 'refusee' && <a className="btn btn-ghost btn-sm min-h-[44px]" href={mail('refus')}><Mail className="w-4 h-4" />Réponse négative</a>}
            </div>
          )}
          {ecrit && a.email && <p className="text-ui-sm text-gray-600">Les messages s'ouvrent dans votre messagerie, préremplis : relisez-les avant de les envoyer.</p>}
          <p className="text-ui-sm text-gray-600">{texteConservation(a, offre)}</p>
        </section>

        <section className="space-y-2">
          <h3 className="section-title">CV</h3>
          {(a.hr_application_files || []).map((f) => (
            <div key={f.id} className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" onClick={() => ouvrirCv(f.id).catch((e) => toast.error(e.message))}><FileText className="w-4 h-4" />{f.file_name}</button>
              {ecrit && <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" aria-label={`Supprimer ${f.file_name}`}
                onClick={async () => { if (await confirmer('Supprimer ce fichier ?')) { try { await supprimerCv(f.id); onChange() } catch (er) { toast.error(er.message) } } }}><Trash2 className="w-4 h-4" /></button>}
            </div>
          ))}
          {!(a.hr_application_files || []).length && <p className="text-ui-sm text-gray-600">Aucun fichier.</p>}
          {ecrit && <Champ label="Déposer un fichier (PDF, image ou Word, 3 Mo au plus)"><input className="input" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => e.target.files?.[0] && deposer(e.target.files[0])} /></Champ>}
        </section>

        {ecrit && !['proposition', 'embauche'].includes(a.stage) && (
          <section className="space-y-2">
            <h3 className="section-title">Étape</h3>
            <div className="flex flex-wrap gap-2">
              {ETAPES.filter((e) => ETAPES_MANUELLES.includes(e.id)).map((e) => (
                <button key={e.id} type="button" aria-pressed={a.stage === e.id} className={`btn btn-sm min-h-[44px] ${a.stage === e.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => a.stage !== e.id && changerEtape(e.id)}>{e.label}</button>
              ))}
            </div>
            {a.stage === 'refusee' && a.refusal_note && <p className="text-ui-sm text-gray-600">Motif : {a.refusal_note}</p>}
            {a.stage === 'refusee' && <p className="text-ui-sm text-gray-600">Pensez à prévenir le candidat : la réponse part par vous.</p>}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="section-title">Entretiens</h3>
          {entretiens === null ? <Spinner inline /> : entretiens.map((e) => (edite === e.id ? (
            <EntretienForm key={e.id} candidature={a} entretien={e} questionsPoste={poste?.interview_questions} onSaved={() => { setEdite(null); maj() }} onCancel={() => setEdite(null)} />
          ) : (
            <div key={e.id} className="rounded-ui-sm border border-gray-200 p-3 text-ui space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{e.planned_at ? dateHeureFr(e.planned_at) : 'Date à fixer'}{e.place ? `, ${e.place}` : ''}</strong>
                <span className="text-ui-sm text-gray-700">{e.done_at ? `Fait${e.opinion ? ` · avis ${AVIS[e.opinion].toLowerCase()}` : ''}` : 'Prévu'}</span>
              </div>
              {e.interviewers && <p className="text-ui-sm text-gray-600">Avec {e.interviewers}</p>}
              {e.notes && <p className="text-ui-sm whitespace-pre-line">{e.notes}</p>}
              {ecrit && <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={() => setEdite(e.id)}>Ouvrir</button>
                {e.planned_at && !e.done_at && a.email && <a className="btn btn-ghost btn-sm min-h-[44px]" href={mail('convocation', e)}><Mail className="w-4 h-4" />Convocation</a>}
                {e.planned_at && !e.done_at && <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={() => { try { telechargerIcsEntretien(e, { candidature: a, offre }) } catch (er) { toast.error(er.message) } }}><CalendarPlus className="w-4 h-4" />Agenda</button>}
                <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" aria-label="Supprimer l'entretien"
                  onClick={async () => { if (await confirmer('Supprimer cet entretien ?')) { try { await supprimerEntretien(e.id); maj() } catch (er) { toast.error(er.message) } } }}><Trash2 className="w-4 h-4" /></button>
              </div>}
            </div>
          )))}
          {ecrit && edite === 'nouveau' && <EntretienForm candidature={a} questionsPoste={poste?.interview_questions} onSaved={() => { setEdite(null); if (['recue', 'a_appeler'].includes(a.stage)) modifierCandidature(a.id, { stage: 'entretien' }).finally(maj); else maj() }} onCancel={() => setEdite(null)} />}
          {ecrit && edite === null && !['embauche'].includes(a.stage) && <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" onClick={() => setEdite('nouveau')}><Plus className="w-4 h-4" />Prévoir un entretien</button>}
        </section>

        <section className="space-y-2">
          <h3 className="section-title">Proposition d'embauche</h3>
          {propositions === null ? <Spinner inline /> : propositions.map((p) => <PropositionCarte key={p.id} p={p} candidature={a} peutSuivre={ecrit} peutDecider={peutDecider && !archivee} onChange={maj} />)}
          {propositions && !propositions.length && !nouvelleProp && <p className="text-ui-sm text-gray-600">Aucune proposition.</p>}
          {ecrit && nouvelleProp && <PropositionForm candidature={a} offre={offre} postes={postes} onSaved={() => { setNouvelleProp(false); maj() }} onCancel={() => setNouvelleProp(false)} />}
          {ecrit && !nouvelleProp && !enCours && !['embauche', 'refusee'].includes(a.stage) && (
            <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" onClick={() => setNouvelleProp(true)}><UserPlus className="w-4 h-4" />Préparer une proposition</button>
          )}
        </section>

        {archivee && peutDecider && (
          <section className="space-y-2">
            <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={supprimer}><Trash2 className="w-4 h-4" />Supprimer la candidature (demande du candidat)</button>
          </section>
        )}
        {ecrit && (
          <section className="space-y-2">
            <h3 className="section-title">Notes internes</h3>
            <textarea className="input" rows={3} maxLength={5000} aria-label="Notes internes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" onClick={enregistrerNotes} disabled={notes === (a.notes || '')}>Enregistrer les notes</button>
              <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={supprimer}><Trash2 className="w-4 h-4" />Supprimer la candidature</button>
            </div>
          </section>
        )}
      </div>
    </Sheet>
  )
}

// ── Réglages de la page publique et questions d'entretien par poste ──
function Reglages({ postes, onPostes }) {
  const [r, setR] = useState(null)
  const [poste, setPoste] = useState('')
  const [questions, setQuestions] = useState('')
  useEffect(() => { chargerReglagesRecrutement().then((x) => setR({ ...x, recrutement_contact: x.recrutement_contact || '' })).catch((e) => toast.error(e.message)) }, [])
  const lien = `${window.location.origin}/#/recrutement`
  const enregistrer = async (e) => {
    e.preventDefault()
    try { await enregistrerReglagesRecrutement(r); toast.success('Réglages enregistrés') } catch (er) { toast.error(er.message) }
  }
  const choisirPoste = (id) => {
    setPoste(id)
    setQuestions((postes.find((p) => p.id === id)?.interview_questions || []).join('\n'))
  }
  const enregistrerQuestions = async (e) => {
    e.preventDefault()
    try { await enregistrerQuestionsPoste(poste, questions.split('\n')); toast.success('Questions enregistrées'); onPostes() } catch (er) { toast.error(er.message) }
  }
  if (!r) return <Spinner />
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={enregistrer} className="card space-y-3">
        <h2 className="section-title">Page « Nous recrutons »</h2>
        <label className="flex items-center gap-2 min-h-[44px] text-ui"><input type="checkbox" checked={r.recrutement_public} onChange={(e) => setR({ ...r, recrutement_public: e.target.checked })} />Page ouverte au public</label>
        <label className="flex items-center gap-2 min-h-[44px] text-ui"><input type="checkbox" checked={r.recrutement_spontane} onChange={(e) => setR({ ...r, recrutement_spontane: e.target.checked })} />Accepter les candidatures spontanées</label>
        <Champ label="Adresse donnée aux candidats pour leurs données (vide : adresse de la société)"><input className="input" type="email" maxLength={200} value={r.recrutement_contact} onChange={(e) => setR({ ...r, recrutement_contact: e.target.value })} /></Champ>
        <p className="text-ui-sm text-gray-700">Adresse de la page, à mettre en lien sur le site : <a href={lien} target="_blank" rel="noreferrer">{lien} <ExternalLink className="inline w-3 h-3" aria-hidden="true" /></a></p>
        <button type="submit" className="btn btn-primary min-h-[44px]">Enregistrer</button>
      </form>
      <form onSubmit={enregistrerQuestions} className="card space-y-3">
        <h2 className="section-title">Questions d'entretien par poste</h2>
        <Champ label="Poste">
          <select className="select" value={poste} onChange={(e) => choisirPoste(e.target.value)}>
            <option value="">Choisir un poste</option>
            {postes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Champ>
        {poste && <>
          <Champ label="Une question par ligne (30 au plus), reprises à chaque entretien"><textarea className="input" rows={6} value={questions} onChange={(e) => setQuestions(e.target.value)} /></Champ>
          <button type="submit" className="btn btn-primary min-h-[44px]">Enregistrer les questions</button>
        </>}
        {!postes.length && <p className="text-ui-sm text-gray-600">Aucun poste : créez-les dans « Postes et titres ».</p>}
      </form>
    </div>
  )
}

export default function Recrutement({ peutSuivre, peutDecider, peutConfigurer }) {
  const [offres, setOffres] = useState(null)
  const [candidatures, setCandidatures] = useState([])
  const [postes, setPostes] = useState([])
  const [aValider, setAValider] = useState([])
  const [filtre, setFiltre] = useState('toutes')
  const [vue, setVue] = useState('suivi')
  const [offreOuverte, setOffreOuverte] = useState(null)
  const [ajout, setAjout] = useState(false)
  const [ouverte, setOuverte] = useState(null)
  const charger = useCallback(() => {
    Promise.all([chargerOffres(), chargerCandidatures(), chargerPropositionsAValider()])
      .then(([o, c, v]) => { setOffres(o || []); setCandidatures(c || []); setAValider(v || []) })
      .catch((e) => { setOffres([]); toast.error(e.message) })
  }, [])
  const chargerLesPostes = useCallback(() => {
    // Questions d'entretien (0539) lues à part : la liste des postes reste celle de rhPostes
    Promise.all([chargerPostes(), chargerQuestionsPostes()]).then(([p, qs]) => {
      const q = Object.fromEntries((qs || []).map((x) => [x.id, x.interview_questions || []]))
      setPostes((p || []).map((x) => ({ ...x, interview_questions: q[x.id] || [] })))
    }).catch(() => setPostes([]))
  }, [])
  useEffect(() => { charger(); chargerLesPostes() }, [charger, chargerLesPostes])
  const actives = useMemo(() => candidatures.filter((a) => !a.archived_at), [candidatures])
  const archives = useMemo(() => candidatures.filter((a) => a.archived_at), [candidatures])
  const liste = useMemo(() => actives.filter((a) => filtre === 'toutes' || (filtre === 'spontanees' ? !a.offer_id : a.offer_id === filtre)), [actives, filtre])
  const colonnes = useMemo(() => parEtape(liste), [liste])
  const candidatureOuverte = candidatures.find((a) => a.id === ouverte)

  if (enVueGroupe()) return <EmptyState icon={Briefcase} title="Choisissez une société" compact>Le recrutement se tient société par société.</EmptyState>
  if (!offres) return <Spinner />

  const publier = async (o) => {
    const c = controlerOffre(o)
    if (c.erreurs.length) { toast.error(c.erreurs[0]); return }
    const msg = ['Publier cette offre sur la page « Nous recrutons » ?', ...c.attention].join('\n')
    if (!(await confirmer(msg))) return
    try { await publierOffre(o.id); toast.success('Offre publiée'); charger() } catch (er) { toast.error(er.message) }
  }
  const statut = async (o, s, q) => {
    if (q && !(await confirmer(q))) return
    try { await changerStatutOffre(o.id, s); charger() } catch (er) { toast.error(er.message) }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Vue du recrutement">
          {[['suivi', 'Candidatures'], ['offres', 'Offres'], ...(peutDecider ? [['archives', 'Archives']] : []), ...(peutConfigurer ? [['reglages', 'Page publique et questions']] : [])].map(([id, l]) => (
            <button key={id} type="button" role="tab" aria-selected={vue === id} className={`btn btn-sm min-h-[44px] ${vue === id ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setVue(id)}>{l}</button>
          ))}
        </div>
        {peutSuivre && <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => setAjout(true)}><UserPlus className="w-4 h-4" />Ajouter une candidature</button>
          <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => setOffreOuverte({})}><Plus className="w-4 h-4" />Nouvelle offre</button>
        </div>}
      </div>

      {aValider.length > 0 && (
        <div className="rounded-ui-sm border border-amber-300 bg-amber-50 p-3 text-ui text-amber-900" role="status">
          {aValider.length} proposition{aValider.length > 1 ? 's' : ''} d'embauche attend{aValider.length > 1 ? 'ent' : ''} la décision de la direction.
          {aValider.map((p) => { const c = candidatures.find((x) => x.id === p.application_id); return c ? <button key={p.id} type="button" className="btn btn-ghost btn-sm min-h-[44px] ml-1" onClick={() => { setVue('suivi'); setOuverte(c.id) }}>{nomCandidat(c)}</button> : null })}
        </div>
      )}

      {vue === 'suivi' && <>
        <Champ label="Offre" className="max-w-md">
          <select className="select" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
            <option value="toutes">Toutes les candidatures</option>
            <option value="spontanees">Candidatures spontanées</option>
            {offres.map((o) => <option key={o.id} value={o.id}>{o.title} ({STATUTS_OFFRE[o.status].toLowerCase()})</option>)}
          </select>
        </Champ>
        {!liste.length ? (
          <EmptyState icon={Briefcase} title="Aucune candidature" compact>Les candidatures arrivent par la page « Nous recrutons » ou s'ajoutent à la main.</EmptyState>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="grid gap-3 min-w-[1100px]" style={{ gridTemplateColumns: `repeat(${ETAPES.length}, minmax(0, 1fr))` }}>
              {ETAPES.map((e) => (
                <section key={e.id} aria-label={e.label} className="rounded-ui bg-gray-100 p-2 space-y-2">
                  <h2 className="text-ui-sm font-semibold flex justify-between px-1">{e.label}<span className="text-gray-600">{colonnes[e.id]?.length || 0}</span></h2>
                  {(colonnes[e.id] || []).map((a) => {
                    const o = offres.find((x) => x.id === a.offer_id)
                    return (
                      <button key={a.id} type="button" onClick={() => setOuverte(a.id)}
                        className="w-full text-left rounded-ui-sm bg-white border border-gray-200 p-2 space-y-1 min-h-[44px] hover:border-gray-400">
                        <span className="block text-ui font-semibold">{nomCandidat(a)}</span>
                        <span className="block text-ui-sm text-gray-600">{o ? o.title : 'Spontanée'} · {dateFr(a.created_at)}</span>
                        {!!a.hr_application_files?.length && <span className="block text-ui-sm text-gray-600">CV joint</span>}
                      </button>
                    )
                  })}
                </section>
              ))}
            </div>
          </div>
        )}
      </>}

      {vue === 'offres' && (
        !offres.length ? <EmptyState icon={Briefcase} title="Aucune offre" compact>Créez une offre : elle reste en brouillon jusqu'à sa publication par la direction.</EmptyState> : (
          <ul className="card divide-y divide-gray-100">
            {offres.map((o) => {
              const n = candidatures.filter((a) => a.offer_id === o.id).length
              return (
                <li key={o.id} className="py-3 flex flex-wrap items-center gap-2 justify-between">
                  <div className="min-w-0">
                    <p className="text-ui font-semibold">{o.title}</p>
                    <p className="text-ui-sm text-gray-600">{STATUTS_OFFRE[o.status]}{o.published_at ? ` le ${dateFr(o.published_at)}` : ''} · {CONTRATS[o.contract_type]}{o.location ? ` · ${o.location}` : ''} · {n} candidature{n > 1 ? 's' : ''}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(peutSuivre || peutDecider) && (o.status !== 'publiee' || peutDecider) && !['pourvue'].includes(o.status) && <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={() => setOffreOuverte(o)}>Modifier</button>}
                    {peutDecider && ['brouillon', 'fermee'].includes(o.status) && <button type="button" className="btn btn-primary btn-sm min-h-[44px]" onClick={() => publier(o)}>Publier</button>}
                    {!peutDecider && o.status === 'brouillon' && <span className="text-ui-sm text-gray-600 self-center">À publier par la direction</span>}
                    {o.status === 'publiee' && (peutSuivre || peutDecider) && <>
                      <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" onClick={() => statut(o, 'pourvue', 'Le poste est pourvu ? L\'offre disparaît de la page publique.')}>Pourvue</button>
                      <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" onClick={() => statut(o, 'fermee', 'Fermer l\'offre ? Elle disparaît de la page publique.')}>Fermer</button>
                    </>}
                    {o.status === 'brouillon' && (peutSuivre || peutDecider) && <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" aria-label={`Supprimer ${o.title}`}
                      onClick={async () => { if (await confirmer('Supprimer ce brouillon ?')) { try { await supprimerOffre(o.id); charger() } catch (er) { toast.error(er.message) } } }}><Trash2 className="w-4 h-4" /></button>}
                  </div>
                </li>
              )
            })}
          </ul>
        )
      )}

      {vue === 'archives' && peutDecider && (
        <section className="card space-y-2">
          <p className="text-ui-sm text-gray-600">Candidatures non retenues, procédure close : gardées 5 ans après le poste pourvu, pour la preuve en cas de litige (référentiel CNIL du 02/04/2026), accès réservé à la direction. La purge RGPD les propose ensuite à l'effacement.</p>
          {!archives.length ? <p className="text-ui-sm text-gray-600">Aucune archive.</p> : (
            <ul className="divide-y divide-gray-100">
              {archives.map((a) => {
                const o = offres.find((x) => x.id === a.offer_id)
                return (
                  <li key={a.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-ui">{nomCandidat(a)} · {o ? o.title : 'Spontanée'} · archivée le {dateFr(a.archived_at)}</span>
                    <button type="button" className="btn btn-ghost btn-sm min-h-[44px]" onClick={() => setOuverte(a.id)}>Ouvrir</button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {vue === 'reglages' && peutConfigurer && <Reglages postes={postes} onPostes={chargerLesPostes} />}

      {offreOuverte && <OffreSheet offre={offreOuverte.id ? offreOuverte : null} postes={postes} onClose={() => setOffreOuverte(null)} onSaved={() => { setOffreOuverte(null); charger() }} />}
      {ajout && <NouvelleCandidature offres={offres} onClose={() => setAjout(false)} onSaved={() => { setAjout(false); charger() }} />}
      {candidatureOuverte && <CandidatureSheet candidature={candidatureOuverte} offres={offres} postes={postes} peutSuivre={peutSuivre} peutDecider={peutDecider}
        onClose={() => setOuverte(null)} onChange={charger} />}
    </div>
  )
}

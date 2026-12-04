// Page publique « Nous recrutons » (0539, choix de H du 04/12) : offres publiées par la direction, candidature en ligne
// avec CV (3 Mo au plus), candidature spontanée si la société l'accepte. Aucun compte. L'information sur l'usage des
// données remplace une case « J'accepte » (règle du 17/10) ; la case « vivier » est facultative et séparée (CNIL).

import { useEffect, useState } from 'react'
import { Briefcase, CheckCircle2, Loader2, MapPin } from 'lucide-react'
import { supabase } from '../../../core/supabase'
import PublicLayout from '../../../app/PublicLayout'
import { CONTRATS, erreurFichierCv, fichierEnBase64 } from '../../rh/lib/rhRecrutement'

const dateFr = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR') : '')

function Formulaire({ societe, offre, onEnvoye, onAnnule }) {
  const [v, setV] = useState({ prenom: '', nom: '', telephone: '', email: '', message: '', vivier: false, site: '' })
  const [cv, setCv] = useState(null)
  const [erreur, setErreur] = useState('')
  const [busy, setBusy] = useState(false)
  const envoyer = async (e) => {
    e.preventDefault()
    setErreur('')
    if (v.site) return // champ piège : invisible pour une personne
    if (!v.telephone.trim() && !v.email.trim()) { setErreur('Indiquez un téléphone ou une adresse mail.'); return }
    const ef = erreurFichierCv(cv)
    if (ef) { setErreur(ef); return }
    setBusy(true)
    try {
      const fichier = cv ? { name: cv.name, mime: cv.type, base64: await fichierEnBase64(cv) } : null
      const { error } = await supabase.rpc('public_postuler', {
        p_company: societe.company_id, p_offre: offre?.id || null,
        p_candidature: { prenom: v.prenom, nom: v.nom, telephone: v.telephone, email: v.email, message: v.message, vivier: v.vivier },
        p_fichier: fichier,
      })
      if (error) throw error
      onEnvoye()
    } catch (er) {
      setErreur(er.message || 'Envoi impossible pour le moment, réessayez plus tard.')
    }
    setBusy(false)
  }
  return (
    <form onSubmit={envoyer} className="card space-y-3" aria-label="Postuler">
      <h2 className="section-title">{offre ? `Postuler : ${offre.titre}` : 'Candidature spontanée'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">Prénom</span><input className="input" required maxLength={80} autoComplete="given-name" value={v.prenom} onChange={(e) => setV({ ...v, prenom: e.target.value })} /></label>
        <label className="block"><span className="label">Nom</span><input className="input" required maxLength={80} autoComplete="family-name" value={v.nom} onChange={(e) => setV({ ...v, nom: e.target.value })} /></label>
        <label className="block"><span className="label">Téléphone</span><input className="input" type="tel" maxLength={40} autoComplete="tel" value={v.telephone} onChange={(e) => setV({ ...v, telephone: e.target.value })} /></label>
        <label className="block"><span className="label">Adresse mail</span><input className="input" type="email" maxLength={200} autoComplete="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></label>
      </div>
      <label className="block"><span className="label">CV (facultatif : PDF, image ou Word, 3 Mo au plus)</span><input className="input" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => setCv(e.target.files?.[0] || null)} /></label>
      <label className="block"><span className="label">Message (facultatif)</span><textarea className="input" rows={4} maxLength={3000} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} /></label>
      <label className="hidden" aria-hidden="true">Site<input tabIndex={-1} autoComplete="off" value={v.site} onChange={(e) => setV({ ...v, site: e.target.value })} /></label>
      <label className="flex items-start gap-2 min-h-[44px] text-ui"><input type="checkbox" className="mt-1" checked={v.vivier} onChange={(e) => setV({ ...v, vivier: e.target.checked })} />Gardez ma candidature pour d'autres postes, 2 ans au plus.</label>
      <p className="text-ui-sm text-gray-600">
        Vos informations servent uniquement à ce recrutement. Elles sont lues par les personnes chargées du recrutement chez {societe.nom}.
        Sans suite, elles sont gardées en archive à accès restreint 5 ans après le recrutement, pour la preuve en cas de litige, puis effacées.
        Si vous cochez la case ci-dessus, votre candidature reste consultable pour d'autres postes 2 ans au plus après notre dernier échange.
        Pour les consulter, les corriger ou demander leur effacement
        {societe.contact ? <> : <a href={`mailto:${societe.contact}`}>{societe.contact}</a></> : ', contactez la société'}.
      </p>
      {erreur && <p className="text-ui-sm text-red-700" role="alert">{erreur}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-[44px]" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer ma candidature'}</button>
        <button type="button" className="btn btn-ghost min-h-[44px]" onClick={onAnnule}>Annuler</button>
      </div>
    </form>
  )
}

function Offre({ o, onPostuler }) {
  const [ouverte, setOuverte] = useState(false)
  return (
    <article className="card space-y-2">
      <h2 className="text-lg font-semibold">{o.titre}</h2>
      <p className="text-ui-sm text-gray-700 flex flex-wrap gap-x-3 gap-y-1">
        <span>{CONTRATS[o.contrat] || o.contrat}</span>
        {o.lieu && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{o.lieu}</span>}
        {o.temps && <span>{o.temps}</span>}
        {o.remuneration && <span>{o.remuneration}</span>}
        {o.debut && <span>À partir du {dateFr(o.debut)}</span>}
      </p>
      {ouverte && (
        <div className="space-y-2 text-ui">
          <div><h3 className="font-semibold">Missions</h3><p className="whitespace-pre-line">{o.missions}</p></div>
          {o.profil && <div><h3 className="font-semibold">Profil recherché</h3><p className="whitespace-pre-line">{o.profil}</p></div>}
          {o.conditions && <div><h3 className="font-semibold">Conditions</h3><p className="whitespace-pre-line">{o.conditions}</p></div>}
          <p className="text-ui-sm text-gray-600">Offre publiée le {dateFr(o.publiee_le)}.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary min-h-[44px]" aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)}>{ouverte ? 'Masquer le détail' : 'Voir le détail'}</button>
        <button type="button" className="btn btn-primary min-h-[44px]" onClick={onPostuler}>Postuler</button>
      </div>
    </article>
  )
}

export default function NousRecrutons() {
  const [societes, setSocietes] = useState(null)
  const [form, setForm] = useState(null)
  const [envoye, setEnvoye] = useState(false)
  useEffect(() => {
    supabase.rpc('public_recrutement').then(({ data, error }) => setSocietes(error ? [] : data || []))
  }, [])

  let contenu
  if (!societes) contenu = <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-gray-400" aria-label="Chargement" /></div>
  else if (!societes.length) contenu = <p className="py-12 text-center text-gray-600">Aucune offre pour le moment.</p>
  else if (envoye) contenu = (
    <div className="card text-center space-y-3 py-8" role="status">
      <CheckCircle2 className="w-10 h-10 mx-auto text-green-600" aria-hidden="true" />
      <p className="text-ui font-semibold">Votre candidature est bien arrivée.</p>
      <p className="text-ui-sm text-gray-600">Nous la lisons et revenons vers vous.</p>
      <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => { setEnvoye(false); setForm(null) }}>Revenir aux offres</button>
    </div>
  )
  else if (form) contenu = <Formulaire societe={form.societe} offre={form.offre} onEnvoye={() => { setEnvoye(true); window.scrollTo(0, 0) }} onAnnule={() => setForm(null)} />
  else contenu = (
    <div className="space-y-6">
      {societes.map((s) => (
        <section key={s.company_id} className="space-y-3" aria-label={s.nom}>
          {societes.length > 1 && <h2 className="section-title">{s.nom}</h2>}
          {s.offres.map((o) => <Offre key={o.id} o={o} onPostuler={() => { setForm({ societe: s, offre: o }); window.scrollTo(0, 0) }} />)}
          {!s.offres.length && <p className="text-ui text-gray-600 flex items-center gap-2"><Briefcase className="w-4 h-4" aria-hidden="true" />Aucune offre ouverte en ce moment.</p>}
          {s.spontane && (
            <div className="card flex flex-wrap items-center justify-between gap-2">
              <p className="text-ui">Aucune offre ne vous correspond ? Envoyez une candidature spontanée.</p>
              <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => { setForm({ societe: s, offre: null }); window.scrollTo(0, 0) }}>Candidature spontanée</button>
            </div>
          )}
        </section>
      ))}
    </div>
  )
  return <PublicLayout title="Nous recrutons" accroche="Nos offres d'emploi : postulez en ligne en quelques minutes.">{contenu}</PublicLayout>
}

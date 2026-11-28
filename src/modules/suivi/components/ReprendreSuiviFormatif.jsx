// Onglet Objectifs : « Reprendre le suivi formatif » (B127 b, décision de H du 28/11).
// Propose la validation des objectifs à partir des compétences « Acquis », selon la correspondance de la fiche
// formation (courses.objective_competences). Le formateur relit, puis confirme : seuls les objectifs proposés
// « acquis » et pas encore validés sont cochés, pour les stagiaires à présence complète. Rien n'est décoché.

import { useState } from 'react'
import toast from 'react-hot-toast'
import { ListChecks, Loader2, CheckCircle } from 'lucide-react'
import { Sheet } from '../../../ui/Sheet'
import { loadSessionSummary, loadCertifies } from '../lib/sfData'
import { CERTIFIE, aUneCorrespondance, normaliserCorrespondance, objectivesOf, proposerObjectifs, aValider, libelleCode } from '../lib/objectifs'

const nom = (t) => `${t.first_name || ''} ${(t.last_name || '').toUpperCase()}`.trim()

/** Le bouton n'apparaît que si la formation a une correspondance */
export function peutReprendre(course) {
  return aUneCorrespondance(course?.objective_competences) && objectivesOf(course).length > 0
}

export default function ReprendreSuiviFormatif({ session, trainees, objectivesData, presenceComplete, onConfirm, disabled = false }) {
  const [etat, setEtat] = useState(null) // { proposition, aEcrire }
  const [chargement, setChargement] = useState(false)
  const [ecriture, setEcriture] = useState(false)
  const course = session?.courses
  const objectives = objectivesOf(course)

  const ouvrir = async () => {
    setChargement(true)
    try {
      const resume = await loadSessionSummary(session.id)
      if (!resume?.sequences?.length) { toast.error('Aucune séquence de suivi formatif dans cette session (onglet Suivi formatif).'); return }
      const correspondance = normaliserCorrespondance(course.objective_competences, objectives.length)
      const certifies = correspondance.some((c) => c.includes(CERTIFIE)) ? await loadCertifies(session.id) : new Set()
      const ids = trainees.map((t) => t.id)
      const proposition = proposerObjectifs({ objectives, correspondance, sequences: resume.sequences, evaluations: resume.evaluations, traineeIds: ids, certifies })
      const autorises = new Set(ids.filter((id) => presenceComplete(id)))
      setEtat({ proposition, aEcrire: aValider(proposition, objectivesData, autorises), autorises })
    } catch (e) {
      toast.error(e.message || 'Lecture du suivi formatif impossible')
    } finally {
      setChargement(false)
    }
  }

  const confirmer = async () => {
    setEcriture(true)
    try { await onConfirm(etat.aEcrire) ; setEtat(null) } finally { setEcriture(false) }
  }

  const deja = new Set((objectivesData || []).filter((o) => o.validated).map((o) => `${o.trainee_id}|${o.objective_index}`))

  return (
    <>
      <button type="button" onClick={ouvrir} disabled={disabled || chargement} className="btn btn-secondary flex items-center gap-2"
        title="Proposer la validation des objectifs à partir des compétences « Acquis » du suivi formatif">
        {chargement ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListChecks className="w-4 h-4" />}
        Reprendre le suivi formatif
      </button>
      {etat && (
        <Sheet title="Objectifs proposés par le suivi formatif" size="lg" onClose={() => !ecriture && setEtat(null)}
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setEtat(null)} disabled={ecriture}>Annuler</button>
              <button type="button" className="btn btn-primary flex items-center gap-2" onClick={confirmer} disabled={ecriture || !etat.aEcrire.length}>
                {ecriture ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                {etat.aEcrire.length ? `Valider ${etat.aEcrire.length} objectif${etat.aEcrire.length > 1 ? 's' : ''}` : 'Rien à valider'}
              </button>
            </div>
          )}>
          <div className="space-y-3">
            <p className="text-ui-sm text-gray-600">
              Un objectif est proposé quand toutes ses compétences sont « Acquis » à la dernière séquence notée, sans « À revoir » individuel resté sans reprise.
              Seuls les objectifs proposés et pas encore validés seront cochés. Rien n'est décoché.
            </p>
            <ol className="text-ui-sm text-gray-600 list-decimal list-inside">
              {objectives.map((o, i) => {
                const codes = normaliserCorrespondance(course.objective_competences, objectives.length)[i]
                return <li key={i}>{o} : {codes.length ? codes.map(libelleCode).join(', ') : <em>sans correspondance, à la main</em>}</li>
              })}
            </ol>
            <div className="overflow-x-auto">
              <table className="w-full text-ui">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="text-left py-2 px-2 font-medium">Stagiaire</th>
                    {objectives.map((o, i) => <th key={i} className="text-left py-2 px-2 font-medium" title={o}>Obj. {i + 1}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {trainees.map((t) => {
                    const lignes = etat.proposition.get(t.id) || []
                    const presence = etat.autorises.has(t.id)
                    return (
                      <tr key={t.id} className="border-b align-top">
                        <td className="py-2 px-2 font-medium">
                          {nom(t)}
                          {!presence && <div className="text-ui-sm font-normal text-[rgb(var(--c-warning))]">Présence incomplète : rien ne sera coché</div>}
                        </td>
                        {lignes.map((l) => {
                          const dejaFait = deja.has(`${t.id}|${l.index}`)
                          let texte, cls
                          if (dejaFait) { texte = 'Déjà validé'; cls = 'text-gray-500' }
                          else if (l.acquis === null) { texte = 'À la main'; cls = 'text-gray-500' }
                          else if (l.acquis) { texte = presence ? 'Sera validé' : 'Acquis (présence incomplète)'; cls = presence ? 'text-[rgb(var(--c-success))] font-medium' : 'text-gray-600' }
                          else { texte = `Manque : ${l.manque.join(' ; ')}`; cls = 'text-[rgb(var(--c-warning))]' }
                          return <td key={l.index} className={`py-2 px-2 ${cls}`}>{texte}</td>
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Sheet>
      )}
    </>
  )
}

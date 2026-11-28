// Résultats du test de fin de formation (quiz_attempts, « final ») dans la fiche session, onglet Objectifs
// (décision de H du 28/11). Lecture seule : le test est passé par le stagiaire sur son portail.

import { useEffect, useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { supabase } from '../../../core/supabase'

const nom = (t) => `${t.first_name || ''} ${(t.last_name || '').toUpperCase()}`.trim()

/** Dernière tentative terminée de chaque stagiaire (la plus récente) */
export function dernierTestParStagiaire(rows) {
  const m = new Map()
  for (const r of rows || []) {
    if (!r?.trainee_id || r.score == null || !r.max_score) continue
    const quand = r.finished_at || r.created_at || ''
    const prev = m.get(r.trainee_id)
    if (!prev || String(quand) > String(prev.finished_at || prev.created_at || '')) m.set(r.trainee_id, r)
  }
  return m
}

export const pourcentage = (r) => (r?.max_score ? Math.round((100 * r.score) / r.max_score) : null)

export default function TestFinSession({ sessionId, trainees }) {
  const [rows, setRows] = useState(null)
  const [erreur, setErreur] = useState(false)

  useEffect(() => {
    let vivant = true
    supabase.from('quiz_attempts').select('trainee_id, score, max_score, finished_at, created_at')
      .eq('session_id', sessionId).eq('purpose', 'final')
      .then(({ data, error }) => { if (!vivant) return; if (error) setErreur(true); else setRows(data || []) })
    return () => { vivant = false }
  }, [sessionId])

  if (erreur) return null
  if (rows === null) return null
  const parStagiaire = dernierTestParStagiaire(rows)
  const faits = trainees.filter((t) => parStagiaire.has(t.id))
  if (!rows.length) {
    return (
      <div className="card">
        <h3 className="font-semibold flex items-center gap-2 mb-1"><ClipboardCheck className="w-5 h-5 text-[rgb(var(--c-info))]" />Test de fin de formation</h3>
        <p className="text-ui text-gray-500">Aucun test de fin passé pour cette session.</p>
      </div>
    )
  }
  const total = faits.reduce((a, t) => a + parStagiaire.get(t.id).score, 0)
  const max = faits.reduce((a, t) => a + parStagiaire.get(t.id).max_score, 0)
  return (
    <div className="card">
      <h3 className="font-semibold flex items-center gap-2 mb-1"><ClipboardCheck className="w-5 h-5 text-[rgb(var(--c-info))]" />Test de fin de formation</h3>
      <p className="text-ui-sm text-gray-500 mb-3">
        Passé par {faits.length} stagiaire{faits.length > 1 ? 's' : ''} sur {trainees.length}
        {max ? ` · ensemble ${total} sur ${max} (${Math.round((100 * total) / max)} %)` : ''}. Dernière tentative de chaque stagiaire.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-ui">
          <thead>
            <tr className="border-b bg-gray-50">
              <th className="text-left py-2 px-2 font-medium">Stagiaire</th>
              <th className="text-center py-2 px-2 font-medium">Score</th>
              <th className="text-center py-2 px-2 font-medium">Réussite</th>
              <th className="text-center py-2 px-2 font-medium">Passé le</th>
            </tr>
          </thead>
          <tbody>
            {trainees.map((t) => {
              const r = parStagiaire.get(t.id)
              return (
                <tr key={t.id} className="border-b">
                  <td className="py-2 px-2">{nom(t)}</td>
                  {r ? (
                    <>
                      <td className="text-center py-2 px-2">{r.score} / {r.max_score}</td>
                      <td className="text-center py-2 px-2">{pourcentage(r)} %</td>
                      <td className="text-center py-2 px-2">{r.finished_at ? new Date(r.finished_at).toLocaleDateString('fr-FR') : ''}</td>
                    </>
                  ) : (
                    <td colSpan={3} className="text-center py-2 px-2 text-gray-500">Pas passé</td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

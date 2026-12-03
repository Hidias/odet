import { describe, it, expect } from 'vitest'
import { villesDuCodePostal, codePostalComplet } from '../src/core/villes.js'
import { positionnementsEnAttente } from '../src/modules/dashboard/lib/accueil.js'

describe('villes du code postal (retour de Léandra du 03/12)', () => {
  const rep = (data, ok = true) => async () => ({ ok, json: async () => data })
  it('code incomplet : aucun appel, liste vide', async () => {
    let appels = 0
    const r = await villesDuCodePostal('2900', { fetcher: async () => { appels += 1; return { ok: true, json: async () => [] } } })
    expect(r).toEqual([])
    expect(appels).toBe(0)
    expect(codePostalComplet('29000')).toBe(true)
    expect(codePostalComplet('29 000')).toBe(false)
  })
  it('communes triées, sans doublon', async () => {
    expect(await villesDuCodePostal('29170', { fetcher: rep([{ nom: 'Pleuven' }, { nom: 'Fouesnant' }, { nom: 'Fouesnant' }]) }))
      .toEqual(['Fouesnant', 'Pleuven'])
  })
  it('API indisponible : liste vide, la saisie libre reste possible', async () => {
    expect(await villesDuCodePostal('29999', { fetcher: rep(null, false) })).toEqual([])
    expect(await villesDuCodePostal('29998', { fetcher: async () => { throw new Error('hors ligne') } })).toEqual([])
  })
})

describe('positionnements en attente (tableau de bord)', () => {
  const courses = [{ id: 'c1', theme_id: 't-sst' }, { id: 'c2', theme_id: 't-sans' }, { id: 'c3', positioning_questions: [{ q: 1 }] }]
  const st = (fait, absent = false) => ({ positioning_test_completed: fait, absent })
  const sessions = [
    { status: 'planned', course_id: 'c1', session_trainees: [st(false), st(false), st(true), st(false, true)] },
    { status: 'planned', course_id: 'c2', session_trainees: [st(false)] },
    { status: 'completed', course_id: 'c1', session_trainees: [st(false)] },
    { status: 'in_progress', course_id: 'c3', session_trainees: [st(false)] },
  ]
  it('compte les tests du thème de la formation (cas GLD : 0 affiché au lieu de 9)', () => {
    expect(positionnementsEnAttente(sessions, courses, new Set(['t-sst']))).toBe(3)
  })
  it('sans question nulle part : rien à compter', () => {
    expect(positionnementsEnAttente(sessions, courses, new Set())).toBe(1)
  })
})

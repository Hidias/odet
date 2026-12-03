import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { cleNom, homonymes } from '../src/modules/formation/lib/homonymes'

describe('Doublons de stagiaires', () => {
  it('ignore la casse, les accents et les espaces', () => {
    expect(cleNom('Aurélie', 'LANFERNINI')).toBe(cleNom(' aurelie ', 'Lanfernini'))
    expect(cleNom('Patrick', 'DER  MESROBIAN')).toBe(cleNom('patrick', 'der mesrobian'))
    expect(cleNom('Jean-Paul', 'MARTIN')).toBe(cleNom('Jean Paul', 'Martin'))
  })

  it('trouve la fiche existante et rien quand le nom diffère', () => {
    const fiches = [
      { id: 1, first_name: 'Aurélie', last_name: 'LANFERNINI' },
      { id: 2, first_name: 'Willy', last_name: 'MORIN' },
    ]
    expect(homonymes(fiches, 'aurelie', 'Lanfernini').map((f) => f.id)).toEqual([1])
    expect(homonymes(fiches, 'Pierre', 'FAYOLLE')).toEqual([])
    expect(homonymes(fiches, '', '')).toEqual([])
    expect(homonymes(null, 'Willy', 'MORIN')).toEqual([])
  })

  it('la création depuis la session est protégée contre le double clic et les doublons', () => {
    const src = readFileSync('src/modules/formation/pages/SessionDetail.jsx', 'utf8')
    const bloc = src.slice(src.indexOf('const handleCreateNewTrainee'), src.indexOf('const copyAttendanceLink'))
    expect(bloc).toMatch(/creationStagiaireRef\.current\) return/)
    expect(bloc).toMatch(/homonymes\(/)
    expect(bloc).toMatch(/finally/)
    expect(src).toMatch(/disabled=\{creationStagiaire\}/)
  })
})

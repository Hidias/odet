import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { relireSiVisible } from '../src/core/minuterieVisible'

describe('Moins d’appels répétés (V99)', () => {
  it('plus aucun appel direct à getUser dans l’application', () => {
    const r = execSync("grep -rl 'auth.getUser()' src || true").toString().trim()
    expect(r).toBe('')
    expect(readFileSync('src/core/session/utilisateur.js', 'utf8')).toMatch(/auth\.getSession\(\)/)
  })
  it('relecture seulement onglet affiché, et au retour sur l’onglet si l’intervalle est dépassé', () => {
    vi.useFakeTimers()
    let etat = 'visible'
    const ecouteurs = []
    globalThis.document = { get visibilityState() { return etat }, addEventListener: (_, f) => ecouteurs.push(f), removeEventListener: () => {} }
    const fn = vi.fn()
    const arret = relireSiVisible(fn, 1000)
    expect(fn).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000); expect(fn).toHaveBeenCalledTimes(2)
    etat = 'hidden'; vi.advanceTimersByTime(3000); expect(fn).toHaveBeenCalledTimes(2)
    etat = 'visible'; ecouteurs.forEach((f) => f()); expect(fn).toHaveBeenCalledTimes(3)
    arret(); vi.advanceTimersByTime(5000); expect(fn).toHaveBeenCalledTimes(3)
    delete globalThis.document
    vi.useRealTimers()
  })
})

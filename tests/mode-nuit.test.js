import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { normalizeUiPrefs, THEMES } from '../src/core/branding/presets'

describe('Mode nuit par personne (retour 7ad5da6d)', () => {
  it('réglage normalisé : jour par défaut, nuit gardée', () => {
    expect(THEMES).toEqual(['jour', 'nuit'])
    expect(normalizeUiPrefs({}).theme).toBe('jour')
    expect(normalizeUiPrefs({ theme: 'nuit' }).theme).toBe('nuit')
    expect(normalizeUiPrefs({ theme: 'noir' }).theme).toBe('jour')
  })
  it('jour inchangé : les variables de jour reprennent le gris de Tailwind', () => {
    const css = readFileSync('src/app/index.css', 'utf8')
    for (const jeu of ['fond', 'texte', 'trait']) {
      expect(css).toContain(`--${jeu}-900: 17 24 39;`)
      expect(css).toContain(`--${jeu}-50: 249 250 251;`)
    }
    expect(css).toMatch(/html\[data-theme='nuit'\] \{/)
  })
  it('posé par le cadre de l’application seulement, jamais avec le contraste renforcé', () => {
    const src = readFileSync('src/app/Layout.jsx', 'utf8')
    expect(src).toMatch(/const nuit = prefs\.theme === 'nuit' && !prefs\.adapte\?\.contraste/)
    expect(readFileSync('src/core/branding/presets.js', 'utf8')).not.toMatch(/dataset\.theme/)
  })
})

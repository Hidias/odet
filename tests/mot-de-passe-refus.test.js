import { describe, it, expect } from 'vitest'
import { messageMotDePasse } from '../src/core/auth/messageMotDePasse.js'

describe('Refus d\'un mot de passe par Supabase Auth, en français', () => {
  it('mot de passe présent dans des fuites connues', () => {
    expect(messageMotDePasse({ code: 'weak_password', reasons: ['pwned'], message: 'Password is known to be weak and easy to guess, please choose a different one.' }))
      .toBe('Ce mot de passe figure dans des fuites de données connues : choisissez-en un autre.')
  })
  it('trop court, trop simple, faible sans raison', () => {
    expect(messageMotDePasse({ code: 'weak_password', reasons: ['length'] })).toMatch(/trop court/)
    expect(messageMotDePasse({ code: 'weak_password', reasons: ['characters'] })).toMatch(/trop simple/)
    expect(messageMotDePasse({ code: 'weak_password' })).toMatch(/trop faible/)
  })
  it('même mot de passe que l\'ancien', () => {
    expect(messageMotDePasse({ code: 'same_password', message: 'New password should be different' })).toMatch(/différent/)
  })
  it('autre erreur : message gardé ; aucune erreur : vide', () => {
    expect(messageMotDePasse({ message: 'Réseau indisponible' })).toBe('Réseau indisponible')
    expect(messageMotDePasse({}, 'Compte non créé')).toBe('Compte non créé')
    expect(messageMotDePasse(null)).toBe('')
  })
})

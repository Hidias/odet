import { describe, it, expect, vi, beforeEach } from 'vitest'

const toasts = []
vi.mock('react-hot-toast', () => {
  const t = (render, opts) => { const id = String(toasts.length); toasts.push({ render, opts, id }); return id }
  t.dismiss = () => {}
  return { default: t }
})

// État React simulé : setListe accepte une valeur ou une fonction
function etat(initial) {
  const e = { v: initial }
  e.set = (x) => { e.v = typeof x === 'function' ? x(e.v) : x }
  return e
}

describe('corbeille instantanée des pièces (fb844bd9)', () => {
  beforeEach(() => { toasts.length = 0 })

  it('retire la pièce puis la remet à sa place', async () => {
    const { retirerDeListe } = await import('../src/ui/retirerAvecAnnulation')
    const a = { id: 'a', name: 'Convention.pdf' }, b = { id: 'b', name: 'Programme.pdf' }, c = { id: 'c', name: 'Convocation.pdf' }
    const s = etat([a, b, c])
    retirerDeListe(s.v, s.set, (f) => f.id === 'b')
    expect(s.v).toEqual([a, c])
    expect(toasts).toHaveLength(1)
    expect(toasts[0].opts.duration).toBeGreaterThanOrEqual(5000)
    // Clic sur « Remettre » : on rejoue le rendu du bandeau et on clique le bouton
    const el = toasts[0].render({ id: '0' })
    el.props.children[1].props.onClick()
    expect(s.v).toEqual([a, b, c])
    // Un second clic ne duplique pas
    el.props.children[1].props.onClick()
    expect(s.v).toEqual([a, b, c])
  })

  it('par position, et rien si introuvable', async () => {
    const { retirerDeListe } = await import('../src/ui/retirerAvecAnnulation')
    const s = etat([{ filename: 'x.pdf' }, { filename: 'y.pdf' }])
    retirerDeListe(s.v, s.set, (_, i) => i === 0)
    expect(s.v.map((f) => f.filename)).toEqual(['y.pdf'])
    retirerDeListe(s.v, s.set, () => false)
    expect(toasts).toHaveLength(1)
  })

  it('la suite différée n\'est pas jouée si on remet', async () => {
    vi.useFakeTimers()
    const { retirerAvecAnnulation } = await import('../src/ui/retirerAvecAnnulation')
    const apres = vi.fn()
    retirerAvecAnnulation({ libelle: 'doc', remettre: () => {}, apres, duree: 1000 })
    toasts[0].render({ id: '0' }).props.children[1].props.onClick()
    vi.advanceTimersByTime(2000)
    expect(apres).not.toHaveBeenCalled()
    retirerAvecAnnulation({ libelle: 'doc', remettre: () => {}, apres, duree: 1000 })
    vi.advanceTimersByTime(2000)
    expect(apres).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})

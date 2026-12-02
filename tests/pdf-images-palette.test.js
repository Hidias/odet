// Cachet et signature en PNG à palette 2 bits (02/12) : jsPDF les refusait sans bruit, ils sont détectés pour être
// réencodés avant la génération. Le réencodage passe par un canvas (navigateur) : vérifié en vrai sur la production.
import { it, expect } from 'vitest'
import { pngIlisiblePdf, imageLisiblePdf } from '../src/core/org/orgUtils'

// Début réel du cachet GLD : IHDR 641 x 270, profondeur 2, type 3 (palette)
const CACHET_GLD = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAoEAAAEOAgMAAACLMyW7AAAADFBMVEUaGhoaGhoaGhoaGhpTb6XLAAAABHRSTlMAWqr/q1J2EgAAFhNJREFUeNrtnV+MHMd95z'
// PNG 1 x 1 en RGBA 8 bits : lisible tel quel
const PNG_8BITS = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

it('repère le PNG à palette 2 bits du cachet', () => {
  expect(pngIlisiblePdf(CACHET_GLD)).toBe(true)
})

it('laisse passer un PNG 8 bits, un JPEG et une valeur vide', () => {
  expect(pngIlisiblePdf(PNG_8BITS)).toBe(false)
  expect(pngIlisiblePdf('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ')).toBe(false)
  expect(pngIlisiblePdf(null)).toBe(false)
  expect(pngIlisiblePdf('')).toBe(false)
})

it('hors navigateur, rend l\'image telle quelle sans planter', async () => {
  expect(await imageLisiblePdf(CACHET_GLD)).toBe(CACHET_GLD)
  expect(await imageLisiblePdf(PNG_8BITS)).toBe(PNG_8BITS)
})

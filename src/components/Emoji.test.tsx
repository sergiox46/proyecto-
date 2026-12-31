import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConEmoji, separarEmojis } from './Emoji'

describe('emojis', () => {
  it('se esconden al lector de pantalla y las palabras y números quedan', () => {
    const html = renderToStaticMarkup(<ConEmoji>⚡ RESERVAR 10 🏟️</ConEmoji>)
    expect(html.replace(/<span aria-hidden="true"[^>]*>.*?<\/span>/g, '').trim()).toBe('RESERVAR 10')
    expect(html).toContain('🏟️')
  })
  it('separa los de los extremos', () => {
    expect(separarEmojis('🔄 REPETIR ⚽ YA 🏟️')).toEqual({ inicio: '🔄', centro: 'REPETIR ⚽ YA', fin: '🏟️' })
    expect(separarEmojis('REPETIR 📅')).toEqual({ inicio: '', centro: 'REPETIR', fin: '📅' })
    expect(separarEmojis('REPETIR')).toEqual({ inicio: '', centro: 'REPETIR', fin: '' })
    expect(separarEmojis('⚽')).toEqual({ inicio: '⚽', centro: '', fin: '' })
  })
})

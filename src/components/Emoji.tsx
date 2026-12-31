const EMOJI = /((?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)+)/u
const ES_EMOJI = new RegExp(`^${EMOJI.source}$`, 'u')

/** Texto con sus emojis como adorno: se ven, pero el lector de pantalla solo lee las palabras. */
export function ConEmoji({ children }: { children: string }) {
  return children.split(EMOJI).map((t, i) => (ES_EMOJI.test(t) ? <span key={i} aria-hidden className="font-normal">{t}</span> : t))
}

/** Separa los emojis de los extremos, para mostrarlos como iconos y que no queden solos en una línea. */
export function separarEmojis(texto: string): { inicio: string; centro: string; fin: string } {
  const partes = texto.trim().split(EMOJI)
  const inicio = partes[0] === '' && partes.length > 1 ? partes.splice(0, 2)[1] : ''
  const fin = partes.at(-1) === '' && partes.length > 1 ? partes.splice(-2)[0] : ''
  return { inicio, centro: partes.join('').trim(), fin }
}

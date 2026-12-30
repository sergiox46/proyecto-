const KEY = 'canchaya:sound'
export const soundEnabled = () => localStorage.getItem(KEY) !== 'off'
export const setSoundEnabled = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off')

/** Arpegio corto y suave, generado en el momento: no descarga ningún audio. */
export function playCelebration() {
  if (!soundEnabled()) return
  try {
    const context = new AudioContext()
    if (context.state === 'suspended') return void context.close()
    ;[523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      const at = context.currentTime + index * 0.09
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'triangle'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(0.08, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(at)
      oscillator.stop(at + 0.55)
    })
    setTimeout(() => void context.close(), 1500)
  } catch {
    // Sin audio disponible la celebración sigue siendo visual.
  }
}

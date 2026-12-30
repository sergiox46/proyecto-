import './browser'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import './demo.css'
import { AnimatePresence } from 'framer-motion'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '../src/App'
import { CanchaSplash } from '../src/components/CanchaSplash'
import { Sheet } from '../src/components/Sheet'
import { Button } from '../src/components/ui'
import { formatContact } from '../src/lib/contact'
import { backend, enter, onMail, type Mail } from './backend'
import { admin, session, start } from './engine'
import { entry } from './router'

const PEOPLE = [
  { id: 'a0000000-0000-4000-8000-000000000003', name: 'Carla', role: 'Jugadora', hint: 'Lleva 9 partidos: el próximo le da una cancha gratis.' },
  { id: 'a0000000-0000-4000-8000-000000000004', name: 'Diego', role: 'Jugador', hint: 'Amigo de Carla. Verá la bienvenida de Flash y sirve para probar chats.' },
  { id: 'a0000000-0000-4000-8000-000000000002', name: 'Bruno', role: 'Anfitrión', hint: 'Dueño de La Bombonera. Confirma anticipos en Perfil.' },
  { id: 'a0000000-0000-4000-8000-000000000001', name: 'Alicia', role: 'Administradora', hint: 'Panel en Perfil. Simula la biometría y usa el PIN 262626.' },
]

function Demo() {
  const [who, setWho] = useState<string | null>(session.userId)
  const [open, setOpen] = useState(false)
  const [visit, setVisit] = useState(0)
  const [mail, setMail] = useState<Mail | null>(null)
  const [invite, setInvite] = useState<{ name: string; invite_code: string } | null>(null)
  useEffect(() => onMail(setMail), [])
  useEffect(() => backend.onUser((user) => setWho(user?.id ?? null)), [])
  useEffect(() => {
    if (open) void admin<{ name: string; invite_code: string }>('select name, invite_code from public.teams order by created_at desc limit 1').then(([team]) => setInvite(team ?? null))
  }, [open])

  async function go(id: string | null, path = '/') {
    entry.path = path
    setMail(null)
    await enter(id)
    setOpen(false)
    setVisit((count) => count + 1)
  }
  const person = PEOPLE.find((item) => item.id === who)
  return (
    <>
      <div className="sticky top-0 z-30 border-b border-line bg-raised">
        <div className="mx-auto flex h-11 max-w-md items-center justify-between gap-3 px-4 lg:max-w-4xl">
          <p className="py-2 text-sm">
            <strong>Demo.</strong> {person ? `Eres ${person.name}, ${person.role.toLowerCase()}` : who ? 'Tu cuenta de prueba' : 'Sin sesión'}
          </p>
          <button type="button" className="min-h-11 shrink-0 text-sm font-semibold underline" onClick={() => setOpen(true)}>
            Cambiar de persona
          </button>
        </div>
        {mail && (
          <p role="status" className="mx-auto max-w-md border-t border-line px-4 py-2 text-sm">
            {mail.channel === 'email' ? 'Correo' : 'SMS'} simulado para {formatContact(mail.channel, mail.value)}:{' '}
            <strong data-testid="demo-code" className="font-display text-2xl tracking-widest select-all">{mail.code}</strong>
          </p>
        )}
      </div>
      <App key={visit} backend={backend} />
      <AnimatePresence>
        {open && (
          <Sheet title="¿Con quién quieres probar?" onClose={() => setOpen(false)}>
            <ul className="space-y-2">
              {PEOPLE.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => void go(item.id)} aria-current={item.id === who} className="w-full rounded-xl border border-line p-3 text-left aria-[current=true]:border-go">
                    <strong>{item.name}</strong> · {item.role}
                    <span className="block text-sm text-muted">{item.hint}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="secondary" className="w-full" onClick={() => void go(null, '/registro')}>Crear una cuenta nueva</Button>
            {invite && who && <Button variant="secondary" className="w-full" onClick={() => void go(who, `/unirse/${invite.invite_code}`)}>Abrir la invitación a {invite.name}</Button>}
            <p className="text-sm text-muted">Los datos son de ejemplo y viven solo en esta pestaña: lo que hagas se conserva al cambiar de persona y se borra al recargar.</p>
          </Sheet>
        )}
      </AnimatePresence>
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
const splash = (text: string) => root.render(<CanchaSplash visible status={text} />)
try {
  await start(splash)
  await enter(PEOPLE[0].id)
  root.render(<Demo />)
} catch (error) {
  console.error(error)
  root.render(
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="text-4xl">No pudimos abrir la demo</h1>
      <p role="alert">Prueba con otro navegador actualizado.</p>
      <pre className="overflow-x-auto text-sm text-danger">{String(error)}</pre>
    </main>,
  )
}

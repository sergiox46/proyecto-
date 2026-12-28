import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Bot, CheckCheck, ImagePlus, LoaderCircle, SendHorizontal, Users } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/Avatar'
import { Empty, Load, Page } from '../components/blocks'
import { TeamForm } from '../components/TeamForm'
import { useGuard } from '../components/VerifiedGate'
import { Button, FailureNotice } from '../components/ui'
import { must, useAction, useData } from '../lib/data'
import { timeAgo } from '../lib/domain'
import { upload, useSignedUrl } from '../lib/media'
import { db, type Row } from '../lib/supabase'
import { useLive } from '../live/LiveProvider'

export function Chats() {
  const { chatVersion } = useLive()
  const guard = useGuard()
  const [creating, setCreating] = useState(false)
  const chats = useData('chats', () => must(db.rpc('my_conversations')))
  const { reload } = chats
  useEffect(() => void reload(), [chatVersion, reload])
  return (
    <Page title="Chat" action={<Button variant="secondary" onClick={() => guard('crear un equipo', () => setCreating(true))}><Users aria-hidden className="size-5" /> Crear equipo</Button>}>
      <Load from={chats}>
        {(list) =>
          list.length ? (
            <ul className="divide-y divide-line">
              {list.map((chat) => (
                <li key={chat.id}>
                  <Link to={`/chats/${chat.id}`} className="flex min-h-18 items-center gap-3 py-2">
                    <Avatar name={chat.title} url={chat.image_url} size={48} />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate">{chat.title}</strong>
                      <span className={`block truncate text-sm ${chat.unread ? 'text-ink' : 'text-muted'}`}>{chat.last_message ?? 'Escribe el primer mensaje'}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1 text-sm text-muted">
                      {timeAgo(chat.last_message_at)}
                      {chat.unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-amber px-1.5 text-xs font-bold text-on-amber">{chat.unread}<span className="sr-only"> sin leer</span></span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>Escribe a una cancha, a un amigo o crea un equipo para empezar un chat.</Empty>
        }
      </Load>
      <AnimatePresence>{creating && <TeamForm onClose={() => setCreating(false)} />}</AnimatePresence>
    </Page>
  )
}

function ChatImage({ path }: { path: string }) {
  const url = useSignedUrl('chat-images', path)
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Foto enviada" className="max-h-72 rounded-xl" /></a>
  ) : <span className="grid h-40 w-52 place-items-center rounded-xl bg-black/10"><LoaderCircle aria-hidden className="size-5 animate-spin" /></span>
}

export function ChatRoom() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const { chatVersion, refreshChats } = useLive()
  const navigate = useNavigate()
  const guard = useGuard()
  const { busy, failure, run } = useAction()
  const [text, setText] = useState('')
  const [creating, setCreating] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const me = user!.id
  const room = useData(`chat:${id}`, async () => {
    const [list, messages, members] = await Promise.all([
      must(db.rpc('my_conversations')),
      must(db.from('messages').select('*').eq('conversation_id', id).order('created_at', { ascending: false }).limit(100)),
      must(db.from('conversation_members').select('user_id, last_read_at').eq('conversation_id', id)),
    ])
    const cards = await must(db.from('player_cards').select('id, full_name, username').in('id', members.map((row) => row.user_id)))
    return { info: list.find((row) => row.id === id), messages: messages.reverse(), members, names: new Map(cards.map((row) => [row.id, row.full_name ?? row.username ?? 'Jugador'])) }
  })
  const { reload } = room
  const last = room.data?.messages.at(-1)

  useEffect(() => void reload(), [chatVersion, reload])
  useEffect(() => {
    if (!last || last.sender_id === me || document.visibilityState !== 'visible') return
    void db.rpc('mark_conversation_read', { p_conversation: id }).then(refreshChats)
  }, [last?.id, id, me, refreshChats])
  useLayoutEffect(() => void end.current?.scrollIntoView({ block: 'end' }), [last?.id])

  const send = (body: string, file?: File) =>
    run(file ? 'image' : 'send', async () => {
      const image = file && (await upload('chat-images', `${id}/${me}`, file))
      await must(db.rpc('send_message', { p_conversation: id, p_body: body, p_image_path: image }))
      if (!file) setText('')
      await reload()
    })
  // Leído: todos los demás abrieron el chat después del mensaje.
  const isRead = (message: Row<'messages'>, members: { user_id: string; last_read_at: string }[]) =>
    members.length > 1 && members.every((row) => row.user_id === me || row.last_read_at >= message.created_at)

  return (
    <main className="mx-auto flex h-dvh w-full max-w-md flex-col lg:max-w-3xl">
      <header className="safe-top flex items-center gap-2 border-b border-line bg-surface px-3 pb-2">
        <button type="button" aria-label="Volver a chats" onClick={() => navigate('/chats')} className="grid size-11 place-items-center"><ArrowLeft aria-hidden className="size-6" /></button>
        <h1 className="min-w-0 flex-1 truncate text-2xl">{room.data?.info?.title ?? 'Chat'}</h1>
        {room.data?.info?.team_id && <Link to={`/equipo/${room.data.info.team_id}`} className="p-3 font-semibold underline underline-offset-4">Equipo</Link>}
        {room.data?.info?.kind === 'direct' && <Button variant="secondary" onClick={() => guard('crear un equipo', () => setCreating(true))}><Users aria-hidden className="size-5" /> Crear equipo</Button>}
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-4">
        <Load from={room}>
          {({ messages, members, names, info }) => (
            <>
              {info?.kind === 'field' && <p className="rounded-xl bg-raised p-3 text-sm text-muted">Paga solo con los datos que aparecen en tu reserva. Desconfía si te piden transferir a otra cuenta por aquí.</p>}
              {messages.length === 0 && <p className="py-8 text-center text-muted">Escribe el primer mensaje.</p>}
              <ol className="space-y-2" aria-live="polite">
                {messages.map((message, index) => {
                  const mine = message.sender_id === me
                  const showName = !mine && messages[index - 1]?.sender_id !== message.sender_id && (info?.kind !== 'direct' || message.is_bot)
                  return (
                    <motion.li key={message.id} initial={index === messages.length - 1 ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      {showName && <span className="mt-1 mb-0.5 flex items-center gap-1 text-sm text-muted">{message.is_bot ? <><Bot aria-hidden className="size-4" /> Recordatorio automático</> : (names.get(message.sender_id ?? '') ?? 'Jugador')}</span>}
                      <div className={`max-w-[80%] space-y-1.5 rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap ${mine ? 'bg-turf text-chalk' : 'border border-line bg-surface'}`}>
                        {message.image_path && <ChatImage path={message.image_path} />}
                        {message.body}
                      </div>
                      <span className="flex items-center gap-1 text-xs text-muted">
                        {new Date(message.created_at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                        {mine && index === messages.length - 1 && (isRead(message, members) ? <><CheckCheck aria-hidden className="size-4 text-ok" /> Leído</> : 'Enviado')}
                      </span>
                    </motion.li>
                  )
                })}
              </ol>
            </>
          )}
        </Load>
        <div ref={end} />
      </div>
      <div className="safe-bottom space-y-2 border-t border-line bg-surface px-3 pt-3">
        <FailureNotice failure={failure} />
        <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (text.trim()) void send(text) }}>
          <label className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-xl bg-raised has-focus-visible:outline-3 has-focus-visible:outline-go">
            {busy === 'image' ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <ImagePlus aria-hidden className="size-5" />}
            <span className="sr-only">Enviar una foto</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={!!busy} className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void send('', file) }} />
          </label>
          <textarea
            aria-label="Mensaje" rows={1} maxLength={2000} value={text} placeholder="Escribe un mensaje"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }}
            className="field-sizing-content max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-xl border border-line bg-raised px-4 py-3 placeholder:text-muted"
          />
          <Button type="submit" aria-label="Enviar" disabled={!text.trim() || !!busy} busy={busy === 'send'}>{busy !== 'send' && <SendHorizontal aria-hidden className="size-5" />}</Button>
        </form>
      </div>
      <AnimatePresence>{creating && <TeamForm preselected={room.data?.info?.other_user_id ? [room.data.info.other_user_id] : []} onClose={() => setCreating(false)} />}</AnimatePresence>
    </main>
  )
}

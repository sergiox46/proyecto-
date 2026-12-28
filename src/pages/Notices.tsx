import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Empty, Page } from '../components/blocks'
import { timeAgo } from '../lib/domain'
import { useLive } from '../live/LiveProvider'

export function Notices() {
  const { notifications, readAll } = useLive()
  // Se marcan al salir, para que al entrar se distingan los nuevos.
  useEffect(() => () => void readAll(), [readAll])
  return (
    <Page title="Avisos" back>
      {notifications.length === 0 && <Empty>Cuando pase algo con tus reservas, equipos o rachas, lo verás aquí.</Empty>}
      <ul className="divide-y divide-line">
        {notifications.map((item) => {
          const content = (
            <span className="flex gap-3 py-3">
              <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${item.read_at ? 'bg-line' : 'bg-cyan'}`} />
              <span className="min-w-0 flex-1">
                <strong className="block font-semibold">{item.title}</strong>
                {item.body && <span className="block break-words text-muted">{item.body}</span>}
                <span className="text-sm text-muted">{timeAgo(item.created_at)}</span>
              </span>
            </span>
          )
          return <li key={item.id}>{item.link?.startsWith('/') ? <Link to={item.link}>{content}</Link> : content}</li>
        })}
      </ul>
    </Page>
  )
}

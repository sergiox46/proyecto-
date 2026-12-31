/** Foto del perfil o, si no hay, la inicial con el color del rol. */
export function Avatar({ nombre, url, className }: { nombre: string; url?: string; className: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center overflow-hidden rounded-full border-acento bg-relieve font-bold text-acento ${className}`}>
      {url ? <img src={url} alt="" className="size-full object-cover" /> : nombre.trim()[0]?.toUpperCase()}
    </span>
  )
}

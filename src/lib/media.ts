import { useEffect, useState } from 'react'
import { AuthFailure } from '../auth/errors'
import { toFailure } from './data'
import { db } from './supabase'

export type Bucket = 'public-media' | 'payment-proofs' | 'chat-images' | 'field-docs'

/** Reduce la foto y, al redibujarla, elimina los metadatos EXIF (incluida la ubicación GPS). */
async function toWebImage(file: File, maxSide = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new AuthFailure('No pudimos leer esa imagen. Usa JPG, PNG o WebP.', 'bad_image')
  })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new AuthFailure('No pudimos procesar la imagen.', 'bad_image')
  return blob
}

/** Sube un archivo a `{carpeta}/{uuid}` y devuelve su ruta. La carpeta la validan las políticas de Storage. */
export async function upload(bucket: Bucket, folder: string, file: File, maxSide?: number): Promise<string> {
  const isPdf = file.type === 'application/pdf'
  if (isPdf && bucket !== 'field-docs') throw new AuthFailure('Sube una imagen, no un PDF.', 'bad_image')
  if (isPdf && file.size > 10_485_760) throw new AuthFailure('El PDF supera los 10 MB.', 'too_big')
  const body = isPdf ? file : await toWebImage(file, maxSide)
  const path = `${folder}/${crypto.randomUUID()}.${isPdf ? 'pdf' : 'jpg'}`
  const { error } = await db.storage.from(bucket).upload(path, body, { contentType: isPdf ? 'application/pdf' : 'image/jpeg' })
  if (error) throw toFailure(error)
  return path
}

export async function uploadPublic(userId: string, file: File, maxSide?: number): Promise<string> {
  const path = await upload('public-media', userId, file, maxSide)
  return db.storage.from('public-media').getPublicUrl(path).data.publicUrl
}

/** Enlace temporal (10 min) a un archivo privado. */
export function useSignedUrl(bucket: Bucket, path: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    if (!path) return
    let active = true
    void db.storage.from(bucket).createSignedUrl(path, 600).then(({ data }) => active && setUrl(data?.signedUrl ?? null))
    return () => {
      active = false
    }
  }, [bucket, path])
  return url
}

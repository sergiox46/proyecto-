import { AuthFailure } from '../auth/errors'

export interface Place {
  lat: number
  lng: number
}
const KEY = 'canchaya:place'
/** Última ubicación compartida. Vive solo en esta pestaña. */
export const savedPlace = (): Place | null => JSON.parse(sessionStorage.getItem(KEY) ?? 'null')

export const locate = () =>
  new Promise<Place>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new AuthFailure('Este dispositivo no comparte su ubicación. Busca por ciudad o zona.', 'geo'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const place = { lat: coords.latitude, lng: coords.longitude }
        sessionStorage.setItem(KEY, JSON.stringify(place))
        resolve(place)
      },
      (error) =>
        reject(
          new AuthFailure(
            error.code === error.PERMISSION_DENIED
              ? 'No diste permiso de ubicación. Actívalo en el navegador o busca por ciudad o zona.'
              : 'No pudimos ubicarte. Inténtalo otra vez o busca por ciudad o zona.',
            'geo',
          ),
        ),
      { timeout: 10_000, maximumAge: 300_000 },
    )
  })

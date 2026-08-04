import { ref } from 'vue'

export interface Coordinates {
  lat: number
  lng: number
}

export type GeolocationStatus = 'idle' | 'loading' | 'success' | 'error'

function mapGeolocationError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Has denegado el permiso de ubicación. Actívalo en los ajustes del navegador para ver gasolineras cercanas.'
    case err.POSITION_UNAVAILABLE:
      return 'No se ha podido determinar tu ubicación.'
    case err.TIMEOUT:
      return 'Se ha agotado el tiempo de espera al obtener tu ubicación.'
    default:
      return 'Ha ocurrido un error al obtener tu ubicación.'
  }
}

export function useGeolocation() {
  const coords = ref<Coordinates | null>(null)
  const error = ref<string | null>(null)
  const status = ref<GeolocationStatus>('idle')

  function request(): void {
    if (!('geolocation' in navigator)) {
      error.value = 'Tu navegador no soporta geolocalización.'
      status.value = 'error'
      return
    }

    status.value = 'loading'
    error.value = null

    navigator.geolocation.getCurrentPosition(
      (position) => {
        coords.value = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }
        status.value = 'success'
      },
      (err) => {
        error.value = mapGeolocationError(err)
        status.value = 'error'
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }

  return { coords, error, status, request }
}

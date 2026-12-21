# CanchaYa · Reserva de canchas sintéticas (PWA)

Aplicación web progresiva, **mobile-first**, para encontrar y reservar canchas sintéticas de Fútbol 5, 7 y 11.
Tema oscuro con acentos verde cancha, botones grandes y tarjetas claras. Todo el texto está en español.

## Funcionalidades

| Sección | Qué incluye |
|---|---|
| **Acceso** | Correo + contraseña, teléfono con selector de país + código OTP, cuenta demo y "Explorar canchas primero" (modo invitado). |
| **Inicio** | Búsqueda, filtros (tipo / disponible ahora), tarjetas con foto, precio, calificación y estado, vista de mapa con precios y orden por cercanía. |
| **Cancha** | Selector horizontal de días (Hoy, Mañana y 7 días más), cuadrícula de horas con colores (verde libre, gris/rojo reservado, amarillo seleccionado), barra fija con el resumen y "Confirmar Reserva", ubicación con mapa y botones Google Maps / Waze. |
| **Confirmación** | Código de reserva, comprobante y envío por WhatsApp; avisa si desbloqueaste un logro. |
| **Calendario** | Disponibilidad rápida de todas las canchas para un día, filtrable por franja (mañana, tarde, noche) y tipo. |
| **Reservas** | Próximas e Historial; cancelar, repetir, compartir y cómo llegar. |
| **Perfil** | Avatar, nivel (Novato → Titular → Capitán → Leyenda), partidos jugados, horas, racha semanal, logros con progreso y canchas publicadas. |
| **Dueños** | Formulario para publicar cancha: nombre, tipo, precio, ubicación en el mapa, fotos, horarios y comodidades. |

Para reservar como invitado se pide iniciar sesión justo al confirmar; después la reserva se completa sola.

## Probar rápido

```bash
npm install
npm run dev        # http://localhost:5173
npm run build && npm run preview   # versión de producción con service worker
```

- **Cuenta demo:** botón "Entrar con cuenta demo" (trae historial y logros desbloqueados).
- **OTP en modo demo:** el código siempre es `123456`.
- Hay 5 canchas de ejemplo en Bogotá con horarios ocupados y libres generados de forma estable.
  Todos los datos del modo demo se guardan en el `localStorage` del navegador.

## Estructura

```
src/
  config.js              Moneda, locale, países, comodidades
  data/seed.js           Canchas de ejemplo, ocupación simulada, historial demo
  services/
    api.js               Elige el backend: demo (localStorage) o Supabase
    mockBackend.js       Implementación local
    supabaseBackend.js   Implementación real (misma interfaz)
  context/AppContext.jsx Sesión, canchas, reservas, toasts, "requireAuth"
  hooks/useAvailability.js
  utils/                 Fechas, formato, logros/niveles, comprobante
  components/            Tarjetas, mapa (Leaflet), selector de días, cuadrícula, barra de reserva…
  screens/               Acceso, Inicio, Cancha, Calendario, Reservas, Perfil, Publicar, Confirmación
public/
  manifest.webmanifest, sw.js, icons/
supabase/schema.sql      Tablas, RLS, funciones de reserva y datos de ejemplo
```

La UI solo habla con `getApi()`, que devuelve `auth`, `courts` y `bookings`. Cambiar de backend no toca ninguna pantalla.

## Conectar Supabase

1. Crea un proyecto en Supabase y ejecuta `supabase/schema.sql` en el editor SQL.
2. En *Authentication → Providers* activa **Email** y **Phone** (configura un proveedor de SMS como Twilio para el OTP).
3. Copia `.env.example` a `.env` y completa:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-anon-key
   ```
4. `npm run dev`. Con esas variables la app usa Supabase automáticamente (la cuenta demo se oculta).

Las reservas se crean con la función `create_booking`, que valida el horario de apertura y usa la tabla
`booking_slots` (clave única por cancha/fecha/hora) para que **nunca haya reservas dobles**, aunque dos personas
confirmen a la vez. Revisa la zona horaria (`America/Bogota`) dentro de esa función si operas en otro país.

## Notas

- Mapas: Leaflet con teselas oscuras de CARTO/OpenStreetMap (no requieren API key).
- PWA instalable: manifiesto, íconos (incluido *maskable*) y service worker con soporte offline del app shell.
  En producción sírvela por HTTPS.
- Moneda y formato regional se cambian en `src/config.js` (por defecto COP / es-CO).

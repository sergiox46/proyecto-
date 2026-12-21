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
| **Anticipo** | Ninguna reserva se confirma sin pasar por el paso de anticipo: desglose (total, anticipo hoy, saldo en cancha) y pago con **tarjeta** (aprobado/rechazado al instante) o **transferencia** (datos bancarios, referencia y foto del comprobante → "validando pago"). |
| **Admin** | Ruta `/admin` (acceso discreto desde Perfil) protegida por **rol + PIN** con teclado numérico, límite de 5 intentos y bloqueo de 60 s. Resumen (reservas del día, anticipos cobrados, transferencias por validar, ocupación), validación de transferencias y **Ajustes de Anticipo y Pagos** en vivo. |

Para reservar como invitado se pide iniciar sesión justo al confirmar; después la reserva se completa sola.

## Probar rápido

```bash
npm install
npm run dev        # http://localhost:5173
npm run build && npm run preview   # versión de producción con service worker
```

- **Cuenta demo:** botón "Entrar con cuenta demo" (trae historial, logros y es **administradora**).
- **OTP en modo demo:** el código siempre es `123456`.
- **PIN de admin:** `1234` en desarrollo (viene de `VITE_ADMIN_PIN` en `.env.development`).
- **Tarjetas de prueba:** `4242 4242 4242 4242` aprueba · `4000 0000 0000 0002` rechaza · `4000 0000 0000 9995` fondos insuficientes.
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
    payments/            Pasarela de tarjeta: mock o Stripe
  context/AppContext.jsx Sesión, canchas, reservas, toasts, "requireAuth"
  hooks/useAvailability.js
  utils/                 Fechas, formato, logros/niveles, comprobante
  components/            Tarjetas, mapa (Leaflet), selector de días, cuadrícula, barra de reserva…
  screens/               Acceso, Inicio, Cancha, Checkout, Calendario, Reservas, Perfil, Publicar, Confirmación
  screens/admin/         PIN, resumen, validación de transferencias y ajustes de anticipo
public/
  manifest.webmanifest, sw.js, icons/
supabase/schema.sql      Tablas, RLS, roles, PIN, anticipos, funciones de reserva y datos de ejemplo
supabase/functions/      Edge Functions de Stripe (crear cobro y webhook)
```

La UI solo habla con `getApi()`, que devuelve `auth`, `courts` y `bookings`. Cambiar de backend no toca ninguna pantalla.

## Variables de entorno

Todas están documentadas en `.env.example`.

| Variable | Uso |
|---|---|
| `VITE_ADMIN_PIN` | PIN del panel en modo demo (4–6 dígitos). Vacía = panel deshabilitado. |
| `VITE_PAYMENT_PROVIDER` | `mock` (pasarela simulada) o `stripe`. |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Clave pública de Stripe (`pk_...`). |
| `VITE_PAYMENTS_API_URL` | Backend que crea el PaymentIntent, p. ej. `https://<proyecto>.supabase.co/functions/v1`. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Conexión a Supabase. |

> ⚠️ Toda variable `VITE_*` queda dentro del JavaScript que descarga el navegador. `VITE_ADMIN_PIN` sirve para el
> modo demo; en producción usa Supabase, donde el PIN se guarda como hash en el servidor y se valida con
> `verify_admin_pin` (con límite de intentos). Así el PIN nunca viaja al cliente.

## Anticipo y pagos

- Los ajustes (obligatorio sí/no, porcentaje o monto fijo, métodos, datos bancarios) se editan en **Admin → Ajustes**
  y aplican de inmediato a reservas nuevas. Cada reserva guarda su propio anticipo y saldo, así que cambiar la
  regla **no altera reservas ya creadas**.
- **Tarjeta:** al pagar se aparta el horario (`pending/processing`), se cobra y se confirma. Si la pasarela rechaza,
  el horario se libera. Un apartado sin pagar vence a los 15 minutos.
- **Transferencia:** el horario queda apartado como "Validando pago" hasta que un admin lo apruebe o rechace en
  **Admin → Pagos** (rechazar libera el horario y muestra el motivo al jugador).
- La pasarela es intercambiable (`src/services/payments/`): `mockProvider.js` para pruebas y `stripeProvider.js`
  (Stripe Elements; los datos de tarjeta nunca pasan por nuestro código). Para otro proveedor (Wompi, Mercado Pago,
  ePayco…) crea un archivo con la misma interfaz (`pay`, y `mount` si usa campos alojados).

### Stripe con Supabase

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_... STRIPE_WEBHOOK_SECRET=whsec_...
supabase functions deploy create-payment-intent
supabase functions deploy stripe-webhook --no-verify-jwt
```

En Stripe, apunta un webhook a `.../functions/v1/stripe-webhook` con los eventos `payment_intent.succeeded` y
`payment_intent.payment_failed`. El monto se calcula en el servidor a partir de la reserva; la confirmación la hace
el webhook, no el navegador.

## Conectar Supabase

1. Crea un proyecto en Supabase y ejecuta `supabase/schema.sql` en el editor SQL.
2. En *Authentication → Providers* activa **Email** y **Phone** (configura un proveedor de SMS como Twilio para el OTP).
3. Copia `.env.example` a `.env` y completa:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-anon-key
   ```
4. Da rol de administrador y define el PIN (en el editor SQL):
   ```sql
   update public.profiles set role = 'admin' where id = '<uuid del usuario>';
   insert into public.admin_secrets (id, pin_hash) values (1, crypt('TU-PIN', gen_salt('bf')))
   on conflict (id) do update set pin_hash = excluded.pin_hash;
   ```
   Un trigger impide que un usuario se asigne un rol a sí mismo.
5. `npm run dev`. Con esas variables la app usa Supabase automáticamente (la cuenta demo se oculta).

Las reservas se crean con la función `create_booking`, que valida el horario de apertura y usa la tabla
`booking_slots` (clave única por cancha/fecha/hora) para que **nunca haya reservas dobles**, aunque dos personas
confirmen a la vez. Revisa la zona horaria (`America/Bogota`) dentro de esa función si operas en otro país.

## Notas

- Mapas: Leaflet con teselas oscuras de CARTO/OpenStreetMap (no requieren API key).
- PWA instalable: manifiesto, íconos (incluido *maskable*) y service worker con soporte offline del app shell.
  En producción sírvela por HTTPS.
- Moneda y formato regional se cambian en `src/config.js` (por defecto COP / es-CO).

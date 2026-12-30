# CanchaYa

PWA para reservar canchas deportivas, con Flash, un asistente que busca canchas libres. Vite, React, Tailwind CSS, Framer Motion y Supabase.

## Empezar

Necesitas Node 22 o superior.

```bash
npm install
npm run dev        # http://localhost:5173
```

Sin `.env.local` la app arranca en **modo de prueba**: cuentas simuladas en el navegador y códigos en pantalla. Nada llega a Supabase.

### Con Supabase local (Docker)

```bash
npx supabase start
cp .env.example .env.local     # URL http://127.0.0.1:54321 y la clave "publishable" que imprime el comando anterior
npm run dev
```

`npx supabase db reset` recrea la base y carga `supabase/seed.sql`: dos canchas y cuentas `admin@`, `anfitrion@`, `jugador@`, `amigo@` y `padel@canchaya.test`, todas con contraseña `cancha123`. El PIN del admin es `262626`.

- Abre la app en `localhost`, no en `127.0.0.1`: las passkeys están ligadas a ese dominio.
- Los correos aparecen en http://127.0.0.1:54324. Si el primero llega en inglés y con un enlace, pide otro: Auth arrancó antes de poder leer las plantillas.
- Teléfonos de prueba: `+593 99 000 0001` y `+593 99 000 0002`, código `123456`.

### Con Supabase en la nube

1. [docs/configurar-auth.md](docs/configurar-auth.md): correo, SMS, Google y Facebook.
2. [docs/operar-canchaya.md](docs/operar-canchaya.md): passkeys, tareas programadas, tarjetas, panel de administración y Flash.

**No ejecutes `seed.sql` ni `db push --include-seed` en la nube**: crea un admin con PIN conocido y permite simular la biometría.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm test` | Tests unitarios |
| `npm run test:db` | Seguridad de tablas, RLS y triggers (Supabase local) |
| `npm run test:otp` | Códigos por correo y SMS de punta a punta (Supabase local) |
| `npm run auth:doctor` | Revisa la configuración de Auth del proyecto conectado |
| `npm run build` | Comprueba tipos y compila |

## Seguridad

- `email_verified` y `phone_verified` se copian de `auth.users` con triggers. Ni el usuario ni el código del navegador pueden escribirlos.
- Los permisos parten de cero (sin acceso) y se conceden por tabla y por columna. Rol, XP, membresía, reservas, cupones y fichas solo cambian mediante funciones SQL que validan a quien llama.
- Las funciones que exigen cuenta verificada llaman a `private.require_verified()`. `useGuard()` en la interfaz es solo una ayuda visual. **Toda función crítica nueva debe hacer lo mismo.**
- Lo que solo puede ver un admin exige `private.admin_unlocked()`: rol + passkey + PIN en esa sesión, durante 30 minutos o hasta que se minimiza la app, se cambia de pestaña o se sale del panel.
- La clave de la IA vive en la Edge Function `flash`. Flash solo lee, con los permisos de quien pregunta.
- Nunca se guardan números de tarjeta. El pago ocurre en la página de Stripe.
- Al cambiar el esquema, regenera los tipos: `npx supabase gen types > src/lib/database.types.ts`.

## Demo sin servidor

`npm run build:demo` crea `dist-demo/`: la misma app con un Postgres completo dentro del navegador (PGlite) que ejecuta las migraciones de `supabase/migrations` y los datos de `supabase/seed.sql`. Sirve para enseñar la app sin cuentas ni proyecto de Supabase. Los datos se borran al recargar. No funcionan ahí: huella real, Google/Facebook, pago con tarjeta, la IA de Flash (responde en modo básico), ubicación ni el mapa de calles. El código está en `demo/` y no entra en la compilación normal.

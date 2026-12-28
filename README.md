# Canchero

PWA para reservar canchas deportivas. Vite, React, Tailwind CSS, Framer Motion y Supabase.
"Canchero" es un nombre provisional; se cambia en `src/config.ts`, `vite.config.ts`, `index.html` y las plantillas.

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

- Los correos aparecen en http://127.0.0.1:54324. Si el primero llega en inglés y con un enlace, pide otro: Auth arrancó antes de poder leer las plantillas.
- Teléfonos de prueba: `+593 99 000 0001` y `+593 99 000 0002`, código `123456`.

### Con Supabase en la nube

Sigue [docs/configurar-auth.md](docs/configurar-auth.md).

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
- Los clientes solo pueden modificar `full_name` y `avatar_url`. Todos se registran como `player`; solo un admin cambia roles.
- El bloqueo de acciones críticas tiene dos capas: `useGuard()` en la interfaz y `private.is_verified()` en RLS. **Cada tabla crítica nueva debe usar la segunda**:

  ```sql
  with check (player_id = (select auth.uid()) and (select private.is_verified()))
  ```

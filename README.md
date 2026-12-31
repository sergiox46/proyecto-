# Cancha

PWA de fútbol para reservar canchas, publicar retas y fichar jugadores. React, Vite, TypeScript, Tailwind CSS, Framer Motion y Lucide.

```sh
npm install
npm run dev      # desarrollo
npm test         # reglas de agenda y precios
npm run build    # revisa tipos y genera dist/ con el service worker
npm run preview  # prueba la versión final, incluida la apertura sin conexión
```

## Estado

Es un esqueleto navegable con datos de demostración (`src/data/demo.ts`): no hay servidor ni cuentas y los cambios se pierden al recargar.
Todos entran como jugador y la app no permite cambiar de rol. Con `npm run dev`, o al compilar con `VITE_DEMO=1`, `#/demo/canchero`, `#/demo/creador` y `#/demo/jugador` abren las cuentas de prueba. No publiques una versión compilada así.

El panel del creador pide el PIN de prueba y después la biometría del equipo. Necesita https o `localhost`. En la versión publicada queda cerrado hasta conectar el servidor.
El diseño y lo pendiente están en `docs/superpowers/specs/`.

## Estructura

- `src/types/app.ts`: modelos de dominio
- `src/lib/agenda.ts`: disponibilidad, turnos fijos, vencimientos y precios
- `src/lib/config.ts`: todo lo que el creador edita desde su panel, con límites y valores iniciales. Si agregas una clave, agrégala también en `supabase/config.sql`
- `src/state/`: estado de la app; cada cambio pasa por `reductor.ts`, que registra la auditoría
- `src/screens/` y `src/sheets/`: pantallas y paneles
- `public/manifest.webmanifest`: instalación en el teléfono

## Base de datos

En el editor SQL de Supabase, en este orden: `supabase/schema.sql`, `supabase/rls.sql`, `supabase/config.sql` y `supabase/membresias.sql`. Menos el primero, todos se pueden repetir; al repetir uno, repite también los que le siguen.

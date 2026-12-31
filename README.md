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
El rol se cambia desde Perfil. El diseño y lo pendiente están en `docs/superpowers/specs/`.

## Estructura

- `src/types/app.ts`: modelos de dominio
- `src/lib/agenda.ts`: disponibilidad, turnos fijos, vencimientos y precios
- `src/state/`: estado de la app; cada cambio pasa por `reductor.ts`, que registra la auditoría
- `src/screens/` y `src/sheets/`: pantallas y paneles
- `public/manifest.webmanifest`: instalación en el teléfono

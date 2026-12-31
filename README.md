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

Las cuentas son reales: nadie ve la app sin iniciar sesión. Las canchas, reservas, chats y retas todavía son de demostración (`src/data/demo.ts`) y sus cambios se pierden al recargar.
El rol sale de `profiles.rol` y la app no permite cambiarlo. Sin servidor configurado, la versión publicada no deja entrar a nadie.

Con `npm run dev`, o al compilar con `VITE_DEMO=1`, y sin servidor configurado, las cuentas son simuladas (código 123456) y, ya dentro, `#/demo/canchero`, `#/demo/creador` y `#/demo/jugador` abren las de prueba. No publiques una versión compilada así.

El panel del creador pide PIN y después la biometría del equipo. Necesita https o `localhost`. En la versión publicada los comprueba el servidor (función `panel`); en la de prueba, el teléfono, con el PIN de prueba. Lo que muestra sigue siendo de demostración.
Antes de publicar, sigue `SECURITY_CHECKLIST.md`.
El diseño y lo pendiente están en `docs/superpowers/specs/`.

## Estructura

- `src/types/app.ts`: modelos de dominio
- `src/lib/agenda.ts`: disponibilidad, turnos fijos, vencimientos y precios
- `src/lib/config.ts`: todo lo que el creador edita desde su panel, con límites y valores iniciales. Si agregas una clave, agrégala también en `supabase/config.sql`
- `src/Puerta.tsx`: decide qué se ve según la sesión; lo demás se descarga solo después de entrar (`src/Interior.tsx`)
- `src/state/sesion.ts`: sesión, perfil y formas de entrar. `src/lib/puertoSupabase.ts` habla con Supabase Auth y con las funciones
- `src/state/`: estado de la app; cada cambio pasa por `reductor.ts`, que registra la auditoría
- `src/screens/` y `src/sheets/`: pantallas y paneles
- `public/manifest.webmanifest`: instalación en el teléfono
- `public/_headers`, `public/.htaccess` y `vercel.json`: cabeceras de seguridad para cada hosting; las tres deben coincidir
- `supabase/functions/`: `entrar` (contraseña y código con límite de intentos), `enviar-whatsapp` y `panel` (PIN y huella)

## Base de datos

En el editor SQL de Supabase, en este orden: `supabase/schema.sql`, `supabase/rls.sql`, `supabase/config.sql`, `supabase/membresias.sql` y `supabase/seguridad.sql`. Menos el primero, todos se pueden repetir; al repetir uno, repite también los que le siguen. Al terminar, `supabase/verificar.sql` no debe devolver ninguna fila.

Las reservas y las membresías solo se cambian con funciones RPC. Un admin tiene permisos de admin únicamente con el panel abierto.

## Inicio de sesión

1. Instala la base (arriba). Quien ya se había registrado recibe su perfil al instalarla.
2. Copia `.env.example` como `.env.local` y pon la dirección y la clave pública del proyecto. En el hosting, las mismas variables al compilar.
3. En Supabase, **Authentication > URL Configuration**: *Site URL* con la dirección de la app y, en *Redirect URLs*, esa dirección terminada en `/`. Para desarrollo agrega `http://localhost:5173/`.
4. En **Authentication > Sign In / Providers** enciende lo que vayas a usar:
   - **Google** y **Facebook**: su Client ID y Secret. En la consola de cada uno registra como dirección de vuelta `https://<proyecto>.supabase.co/auth/v1/callback`.
   - **Phone**: enciéndelo. Los códigos salen por WhatsApp, nunca por SMS, desde la función `enviar-whatsapp`. Supabase pide un proveedor de SMS para encenderlo: pon cualquiera con datos de relleno, porque el hook lo reemplaza. Preparar WhatsApp está en `SECURITY_CHECKLIST.md`.
5. En **Authentication > Email Templates**, pon `{{ .Token }}` en *Magic link or OTP* y en *Confirm sign up* para que el correo traiga el código. Antes configura un servidor SMTP propio: en el plan gratis Supabase no deja cambiar las plantillas sin él, y sin la plantilla el correo trae un enlace y no el código.
6. Publica las Edge Functions y activa los hooks en el orden de `SECURITY_CHECKLIST.md`. Sin la función `entrar`, la app no puede entrar con contraseña ni con código.

Qué botones salen lo dicen `acceso.google`, `acceso.facebook`, `acceso.correo` y `acceso.telefono` en `app_config`. Apagarlos quita el botón; para cerrar un método del todo, apágalo también en Supabase. La base no deja apagar el último.
Mientras el panel no esté conectado a la base, se cambian desde el editor SQL de Supabase: `update app_config set value = 'false' where key = 'acceso.facebook';`.

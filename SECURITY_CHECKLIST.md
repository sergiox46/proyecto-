# Lista de seguridad antes de producción

Marca cada casilla en el proyecto real. Las tablas salen de la base instalada con los archivos de `supabase/`; si cambias el SQL, actualízalas.

## 1. Orden de activación

El orden importa: si activas `hook_entrada` antes de publicar la función `entrar`, nadie podrá entrar con contraseña ni con código.

- [ ] SQL, en el editor de Supabase: `schema.sql`, `rls.sql`, `config.sql`, `membresias.sql`, `seguridad.sql`.
- [ ] `verificar.sql` no devuelve ninguna fila.
- [ ] **Security Advisor** de Supabase sin errores.
- [ ] Secretos de las funciones puestos (sección 7).
- [ ] Funciones publicadas: `supabase functions deploy entrar`, `enviar-whatsapp` y `panel`. `config.toml` ya trae `verify_jwt = false`: cada una comprueba por su cuenta quién llama.
- [ ] **Authentication > Hooks**: *Customize Access Token* → función SQL `public.hook_entrada`.
- [ ] **Authentication > Hooks**: *Send SMS* → HTTPS, `https://<proyecto>.supabase.co/functions/v1/enviar-whatsapp`. Copia su secreto en `SEND_SMS_HOOK_SECRET`.
- [ ] Solo en plan Team o Enterprise: *Password Verification* → `public.hook_clave`.
- [ ] PIN de cada admin, desde el editor SQL: `select private.fijar_pin('usuario', '······');`. No sirve el PIN de prueba. Bórralo del historial del editor.
- [ ] Primera entrada de cada admin al panel desde su propio teléfono, para registrar su huella. Hazla enseguida: la primera huella que llegue con el PIN correcto es la que queda.

## 2. Supabase Auth

- [ ] *Confirm email* encendido y *Anonymous sign-ins* apagado.
- [ ] *Site URL* y *Redirect URLs* con la dirección exacta de la app, sin comodines (`*`). Quita `localhost` en producción.
- [ ] WhatsApp, en Meta for Developers: app con el producto WhatsApp, negocio verificado, número propio para enviar y forma de pago.
- [ ] Plantilla `codigo_acceso` en español (`es`), categoría **Autenticación**, botón **Copiar código**, aprobada por Meta.
- [ ] *Phone* encendido en Supabase. El proveedor de SMS que pide puede llevar datos de relleno. **Sin el hook *Send SMS* activo, ningún código sale.**
- [ ] Google y Facebook: dirección de vuelta `https://<proyecto>.supabase.co/auth/v1/callback` y ninguna más.
- [ ] **Rate Limits** revisados: mensajes a teléfonos por hora (Supabase los llama SMS), códigos, verificaciones y renovaciones. El tope de mensajes de todo el proyecto es lo que protege tu gasto.
- [ ] *Enable IP address forwarding* encendido. Sin esto, los límites por conexión cuentan a todos los que entran como si fueran uno solo.
- [ ] CAPTCHA: si lo enciendes, la app debe mandar su respuesta, y eso todavía no está hecho.
- [ ] *Leaked password protection* encendido (plan Pro) y contraseña mínima de 8.

| Intentos | Límite | Bloqueo |
|---|---|---|
| Contraseña, por cuenta | 5 en 15 min | 15 min, se duplica hasta 1 h |
| Código por correo o WhatsApp, por cuenta | 5 en 15 min | 15 min, se duplica hasta 1 h |
| Envío de WhatsApp, por número | 5 por hora | 1 h |
| Por conexión (IP), todas las cuentas | 60 en 15 min | 15 min |
| PIN del panel, por cuenta | `seguridad.intentos_pin` (5) | `seguridad.espera_pin`, se duplica hasta 1 h |
| Canje de QR | 5 en 15 min | 15 min |

## 3. RLS

Todas las tablas tienen RLS. Sin una política que lo permita, se niega. "Admins" siempre es con el panel abierto (PIN y huella): un admin sin panel tiene los permisos de un jugador.

| Tabla | Política | Acción | Quién |
|---|---|---|---|
| `admin_change_requests` | solicitudes de config: ver | SELECT | admins con el panel abierto |
| `app_config` | config: formas de entrar | SELECT | cualquiera, solo las 4 claves `acceso.*` (hacen falta antes de entrar) |
| `app_config` | config: ver | SELECT | con sesión: marca, precios, reglas, flash y acceso; el resto, admins con el panel abierto |
| `app_config_history` | historial de config: ver | SELECT | admins con el panel abierto |
| `app_config_votes` | votos de config: ver | SELECT | admins con el panel abierto |
| `audit_logs` | auditoria: ver | SELECT | admins con el panel abierto |
| `match_challenges` | retas: editar | UPDATE | integrantes del equipo local y admins con el panel abierto |
| `match_challenges` | retas: publicar | INSERT | integrantes de ese equipo |
| `match_challenges` | retas: ver | SELECT | con sesión |
| `membership_sales` | ventas de membresía: ver | SELECT | quien compró, el canchero de esa cancha y admins con el panel abierto |
| `memberships` | membresias: editar | UPDATE | nadie directo (sin permiso de tabla); solo `renovar_plan` y votación |
| `memberships` | membresias: otorgar | INSERT | nadie directo (sin permiso de tabla) |
| `memberships` | membresias: ver | SELECT | su canchero y admins con el panel abierto |
| `pitch_memberships` | membresías por cancha: ver | SELECT | su dueño, el canchero de esa cancha y admins con el panel abierto |
| `pitches` | canchas: crear | INSERT | un canchero, solo a su nombre, y admins con el panel abierto |
| `pitches` | canchas: editar | UPDATE | su canchero (columnas permitidas) y admins con el panel abierto |
| `pitches` | canchas: ver | SELECT | activas con plan vigente; las propias; admins con el panel abierto |
| `player_fittings` | fichajes: borrar | DELETE | su autor y admins con el panel abierto |
| `player_fittings` | fichajes: editar | UPDATE | su autor y admins con el panel abierto |
| `player_fittings` | fichajes: publicar | INSERT | uno mismo, o un equipo propio |
| `player_fittings` | fichajes: ver | SELECT | abiertos: con sesión; cerrados: su autor y admins |
| `profiles` | perfiles: editar el propio | UPDATE | uno mismo, solo nombre, usuario, foto, zona, ciudad, edad y teléfono |
| `profiles` | perfiles: ver | SELECT | con sesión, sin teléfono ni edad (columnas sin permiso; las propias salen por `perfil_completo`) |
| `promotions` | promociones: borrar | DELETE | canchero de esa cancha y admins con el panel abierto |
| `promotions` | promociones: crear | INSERT | canchero de esa cancha y admins con el panel abierto |
| `promotions` | promociones: editar | UPDATE | canchero de esa cancha y admins con el panel abierto |
| `promotions` | promociones: ver | SELECT | activas: con sesión; el resto: su canchero y admins |
| `reservations` | reservas: crear | INSERT | nadie directo (sin permiso de tabla); solo `reservar` |
| `reservations` | reservas: editar | UPDATE | nadie directo (sin permiso de tabla); solo las RPC |
| `reservations` | reservas: ver | SELECT | quien reservó, el canchero de esa cancha y admins con el panel abierto |
| `team_members` | integrantes: aceptar | UPDATE | la persona invitada |
| `team_members` | integrantes: invitar | INSERT | integrantes del equipo |
| `team_members` | integrantes: salir o sacar | DELETE | uno mismo, el equipo y admins |
| `team_members` | integrantes: ver | SELECT | con sesión |
| `teams` | equipos: borrar | DELETE | capitán y admins con el panel abierto |
| `teams` | equipos: crear | INSERT | uno mismo como capitán |
| `teams` | equipos: editar | UPDATE | capitán y admins con el panel abierto |
| `teams` | equipos: ver | SELECT | con sesión |
| `storage.objects` | comprobantes: subir | INSERT | uno mismo, en su carpeta, cancha activa, máximo 20 al día |
| `storage.objects` | comprobantes: ver con enlace temporal | SELECT | solo para crear un enlace temporal: quien lo subió, el canchero de esa cancha y admins con el panel abierto |
| `app_config_history` | inmutable: sin altas, sin cambios, sin borrar | DELETE, INSERT, UPDATE | nadie |
| `app_config_votes` | inmutable: sin altas, sin cambios, sin borrar | DELETE, INSERT, UPDATE | nadie |
| `audit_logs` | inmutable: sin altas, sin cambios, sin borrar | DELETE, INSERT, UPDATE | nadie |

`audit_logs`, `app_config_history` y `app_config_votes` tienen además triggers que rechazan `UPDATE`, `DELETE` y `TRUNCATE`, también para la clave secreta. Solo escriben en ellas las funciones y triggers de la base.

Sin ninguna política (nadie entra desde la app): `private.intentos`, `private.panel_llaves`, `private.panel_pasos`, `private.panel_pin`, `private.panel_sesiones`, `private.pases_entrada`, `private.pass_codes`, `private.pass_key`.

- [ ] Un jugador no puede cambiar su rol, nivel, XP, tokens, victorias, racha ni el estado de su membresía (sin permiso de columna o de tabla).

## 4. Funciones RPC

Las de `public` solo reenvían; la lógica con permisos altos (`SECURITY DEFINER`, `search_path` vacío) está en `private`, que la API no expone. `anon` no puede llamar ninguna.

| Función | Quién la llama | Qué protege |
|---|---|---|
| `acceso_cerrar` | solo servidor | Cierra el intento |
| `acceso_tomar` | solo servidor | Cuenta el intento antes de comprobar: 5 y bloqueo |
| `aceptar_reta` | con sesión | Toma la reta con la fila bloqueada |
| `cambiar_config` | con sesión | Lo menor se aplica; lo crítico crea una solicitud en `admin_change_requests` |
| `cambiar_reserva` | con sesión | Confirmar, cancelar, terminar. Bloquea la fila y revisa quién es y qué cambio cabe |
| `cambiar_rol` | con sesión | También pasa por votación; nadie cambia el suyo |
| `cancelar_solicitud` | con sesión | Quien la creó |
| `canjear_membresia` | solo servidor | Interna; la app usa `canjear_pase` |
| `canjear_pase` | con sesión | Canje único (`used_at` en el mismo paso) y 5 intentos |
| `comprar_membresia` | con sesión | Crea la compra pendiente |
| `configurar_membresia` | con sesión | Reglas por cancha: lo crítico crea solicitud |
| `enviar_comprobante` | con sesión | Liga el archivo a una reserva propia; el archivo debe existir, ser suyo y no estar usado |
| `hacer_check_in` | con sesión | Suma el token 10+1 una vez por turno, con la fila bloqueada |
| `hook_clave` | solo Supabase Auth | Bloqueo dentro de Auth (plan Team o Enterprise) |
| `hook_entrada` | solo Supabase Auth | Sin pase de la función `entrar` no hay sesión por contraseña ni código |
| `horarios_ocupados` | con sesión | Solo horas, sin nombres |
| `marcar_no_llego` | con sesión | Falta y castigo de membresía juntos. Solo canchero de esa cancha o admin |
| `panel_abrir` | solo servidor | Abre la sesión del panel tras comprobar la huella |
| `panel_cerrar` | con sesión | Borra la sesión del panel |
| `panel_latido` | con sesión | Alarga la sesión del panel (máximo 1 hora) |
| `panel_pin` | solo servidor | PIN con bcrypt (costo 12) y bloqueo |
| `panel_reto` | solo servidor | Entrega el reto de WebAuthn una sola vez, 2 minutos |
| `perfil_completo` | con sesión | El propio completo; los demás, solo admins con el panel abierto |
| `proponer_membresia` | con sesión | Cambio de estado de un plan por votación |
| `proponer_rol` | con sesión | Cambio de rol por votación |
| `reactivar_membresia` | con sesión | Canchero de esa cancha o admin |
| `registrar_venta_membresia` | con sesión | Venta en caja: canchero de esa cancha o admin |
| `renovar_plan` | con sesión | Fecha del plan del canchero: admin con el panel abierto |
| `reprogramar_por_lluvia` | con sesión | Solo el canchero de esa cancha o admin |
| `reservar` | con sesión | Reserva con la cancha bloqueada (`FOR NO KEY UPDATE`) y `EXCLUDE USING gist`. Precio y anticipo los calcula la base |
| `reservar_con_membresia` | con sesión | Reserva y usa la membresía en una sola transacción |
| `resolver_venta_membresia` | con sesión | Aprueba o rechaza el pago: canchero de esa cancha o admin |
| `restaurar_config` | con sesión | Igual que `cambiar_config`, con un valor anterior |
| `retirarse_de_reta` | con sesión | Solo el equipo que la aceptó |
| `usar_membresia` | con sesión | Aplica la membresía a un turno propio |
| `ver_pase_membresia` | con sesión | QR firmado con HMAC, solo para quien compró o el canchero |
| `votar_solicitud` | con sesión | Un voto por admin; aplica al llegar al quórum |

## 5. Edge Functions y archivos

| Función | Comprueba |
|---|---|
| `entrar` | Origen en `ORIGENES`, 5 intentos por cuenta, conexión real de la persona |
| `enviar-whatsapp` | Firma de Supabase (Standard Webhooks), 5 mensajes por número cada hora |
| `panel` | Origen, sesión vigente en Auth, PIN, reto de un solo uso, firma de WebAuthn con verificación de la persona |

- [ ] El bucket `comprobantes` es **privado**, máximo 5 MB, solo `image/jpeg`, `image/png`, `image/webp` y `application/pdf`. Lo crea `seguridad.sql`.
- [ ] Una dirección pública del bucket (`/object/public/comprobantes/…`) responde con error.
- [ ] Los enlaces temporales duran poco: pide 60 segundos al crearlos (`createSignedUrl(ruta, 60)`).

Storage revisa el tipo que declara el archivo. La app revisa además su contenido, pero alguien que no use la app puede subir otra cosa con un tipo permitido. Ábrelos siempre como imagen o PDF.

## 6. Cabeceras HTTP

Van en `public/_headers` (Netlify, Cloudflare Pages), `public/.htaccess` (Hostinger, Apache) y `vercel.json`. Una prueba revisa que coincidan. La versión compilada lleva también una política propia que solo permite conectarse a tu proyecto de Supabase.

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co https://*.googleusercontent.com https://platform-lookaside.fbsbx.com https://*.fbcdn.net; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; media-src 'self' blob:; manifest-src 'self'; worker-src 'self'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; upgrade-insecure-requests` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(self), publickey-credentials-get=(self), publickey-credentials-create=(self), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()` |
| `Strict-Transport-Security` | `max-age=31536000` |
| `Cross-Origin-Opener-Policy` | `same-origin` |

- [ ] `curl -sI https://tu-dominio/` muestra las siete.
- [ ] `http://` redirige a `https://`.

`style-src` necesita `'unsafe-inline'` por las animaciones. Los scripts no: `script-src 'self'`.

## 7. Variables de entorno

| Variable | Dónde | Secreta |
|---|---|---|
| `VITE_SUPABASE_URL` | Hosting, al compilar | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Hosting, al compilar (`sb_publishable_…` o la `anon` anterior) | No |
| `VITE_APP_URL` | Hosting, al compilar: direcciones a las que se puede volver desde Google y Facebook | No |
| `VITE_DEMO` | **No debe existir en producción**: abre la versión de prueba | No |
| `ORIGENES` | Edge Functions: las mismas direcciones que `VITE_APP_URL` | No |
| `SEND_SMS_HOOK_SECRET` | Edge Functions | **Sí** |
| `WHATSAPP_TOKEN` | Edge Functions: token permanente de un usuario del sistema, solo con permiso `whatsapp_business_messaging` | **Sí** |
| `WHATSAPP_PHONE_NUMBER_ID` | Edge Functions: identificador del número que envía (no es el número) | No |
| `WHATSAPP_PLANTILLA`, `WHATSAPP_IDIOMA` | Edge Functions: nombre e idioma de la plantilla. Sin ellas, `codigo_acceso` y `es` | No |
| `WHATSAPP_API_VERSION` | Edge Functions, opcional: versión de la API de Meta. Sin ella, `v24.0`; Meta retira las viejas | No |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEYS`, `SUPABASE_PUBLISHABLE_KEYS` | Las pone Supabase | **Sí** la segunda |

- [ ] La compilación se detiene si una variable `VITE_` trae una clave secreta. Pruébalo una vez.
- [ ] `grep -rE "sb_secret_[A-Za-z0-9]|whsec_[A-Za-z0-9]" dist` no encuentra nada.

## 8. Pruebas a mano en el proyecto real

- [ ] Sin sesión, `#/reservas`, `#/chat` y `#/perfil` muestran solo la entrada, y en la red no se baja nada de la app.
- [ ] Contraseña mala 5 veces: la sexta dice cuánto esperar, y la buena tampoco entra.
- [ ] Pedir la sesión directo a Auth (`/auth/v1/token?grant_type=password`) con la contraseña buena no la entrega.
- [ ] Google y Facebook vuelven a la app; con otra dirección de vuelta, Supabase usa *Site URL*.
- [ ] Dos teléfonos reservan el mismo turno a la vez: solo uno lo logra.
- [ ] El mismo QR en dos teléfonos: solo uno lo activa.
- [ ] Panel: minimizar, cambiar de pestaña y esperar sin usarlo pide PIN y huella otra vez.
- [ ] Un admin sin el panel abierto no ve `audit_logs`.

## 9. Lo que falta o no cubre

- Canchas, reservas, retas, chat y los datos del panel siguen siendo de demostración en la app. La base ya tiene las reglas, pero esas pantallas todavía no la usan.
- No hay tabla de mensajes de chat. Cuando se cree, necesita sus políticas y el mismo trigger `a_limpiar`.
- Sin plan Team o Enterprise, alguien puede probar contraseñas directo contra Auth. No obtiene sesión, pero ahí solo lo frenan los límites por conexión de Supabase.
- Bloquear por cuenta permite que alguien moleste a otra persona fallando a propósito. Esa persona puede entrar con código, Google o Facebook.
- Si un número no tiene WhatsApp, Meta acepta el envío y el código no llega. La app avisa que el número debe tener WhatsApp y deja usar otra forma de entrar.
- Quien pierda su teléfono de admin necesita `private.fijar_pin` otra vez: borra la huella anterior.
- Las funciones se probaron contra un Auth simulado y una base Postgres real, no contra un proyecto de Supabase.

# Configurar la autenticación en Supabase

La app ya implementa todo el flujo, pero los códigos solo llegan si el proyecto de Supabase tiene proveedores de envío. Los nombres de menú del Dashboard pueden variar un poco.

## Por qué no llegaba el correo de verificación

| Causa | Qué se ve | Solución |
| --- | --- | --- |
| No hay SMTP propio | El servicio incluido solo escribe a miembros de tu organización y con un cupo mínimo por hora | Paso 2 |
| La plantilla usa `{{ .ConfirmationURL }}` | Llega un enlace y la app pide un código | Paso 3 |
| El correo ya tenía cuenta | Supabase responde "ok" y no envía nada, para no revelar quién está registrado | La app lo detecta y pide iniciar sesión |
| "Confirm email" está apagado | No se envía nada y el correo queda verificado sin comprobarlo | Paso 1 |
| Se usó `signInWithOtp` con la sesión abierta | Se crea otra cuenta en vez de vincular el contacto | La app usa `updateUser` y `verifyOtp` con `phone_change` o `email_change` |

## 1. Proyecto y base de datos

1. Crea el proyecto y copia URL y clave **pública** a `.env.local` (ver `.env.example`).
2. Aplica las migraciones a un proyecto **nuevo o vacío**. `TU-REF` es la parte de la URL antes de `.supabase.co`:

   ```bash
   npx supabase login
   npx supabase link --project-ref TU-REF
   npx supabase db push --dry-run   # debe listar 6 migraciones
   npx supabase db push
   ```

   No añadas `--include-seed`: crearía un admin con PIN conocido.
3. En **Authentication > Sign In / Providers**, deja encendidos **Confirm email** y **Confirm phone**. Si están apagados, cualquiera figura como verificado.
4. En Email y Phone: longitud del código **6**, caducidad **600 s**. Contraseña mínima de 8, con letras y números.
5. En **URL Configuration**: *Site URL* con tu dominio, y en *Redirect URLs* `https://TU-DOMINIO/auth/callback` y `http://localhost:5173/auth/callback`.

## 2. Correo (SMTP)

1. Crea una cuenta en un proveedor (Resend, Brevo, SES, Postmark…) y verifica tu dominio con **SPF y DKIM**.
2. Pon host, puerto, usuario, contraseña y remitente en **Authentication > Emails > SMTP Settings**.
3. Sube el cupo en **Authentication > Rate Limits**.

## 3. Plantillas

En **Authentication > Emails > Templates**, pega el HTML de `supabase/templates/`:

| Plantilla | Archivo | Cuándo se usa |
| --- | --- | --- |
| Confirm signup | `confirmation.html` | Cuenta nueva |
| Magic Link | `magic_link.html` | Entrar con código |
| Change Email Address | `email_change.html` | Añadir correo a una cuenta creada con celular |

Las tres deben contener `{{ .Token }}`.

## 4. SMS (Twilio)

1. En **Providers > Phone**, elige Twilio y pon Account SID, Auth Token y Message Service SID.
2. En Twilio, habilita **solo** los países donde operas (*Messaging > Geo permissions*). Limita el fraude por SMS masivos.
3. Las cuentas Twilio de prueba solo envían a números verificados en Twilio.
4. Para probar sin gastar SMS: **Test Phone Numbers and OTPs**, con fecha de caducidad. Quítalos en producción.

## 5. Google y Facebook

En ambos, la URL de retorno es `https://TU-PROYECTO.supabase.co/auth/v1/callback`.

- **Google**: Google Cloud Console > credenciales OAuth > aplicación web. Copia Client ID y Secret al proveedor Google.
- **Facebook**: Meta for Developers > Facebook Login. Pide el permiso `email` y publica la app (en modo desarrollo solo entran sus testers).

La app desactiva los botones de los proveedores que estén apagados.

## 6. Comprobar

```bash
npm run auth:doctor                              # lee la configuración
npm run auth:doctor -- --email tu@correo.com     # envía un código real
npm run auth:doctor -- --phone +593991234567     # envía un SMS real
```

Prueba con un correo que **no** sea de tu organización de Supabase: es el caso que falla sin SMTP. La app no puede saber si un correo aceptado acabó en spam; eso se ve en el panel del proveedor.

## 7. Primer administrador

Regístrate en la app y ejecuta en el SQL Editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'tu@correo.com');
```

Los demás roles y membresías se gestionan en el panel `/admin`. Entra enseguida: la primera vez registras tu passkey y creas tu PIN (ver [operar-canchaya.md](operar-canchaya.md)).

## Antes de abrir al público

- **CAPTCHA**: la app aún no envía el token. No lo actives en Supabase hasta integrarlo, o nadie podrá entrar. Conviene hacerlo antes del lanzamiento, porque cada SMS cuesta dinero.
- **Cabeceras del hosting**: el build ya incluye una CSP; añade `Content-Security-Policy: frame-ancestors 'none'`, que solo funciona como cabecera HTTP.

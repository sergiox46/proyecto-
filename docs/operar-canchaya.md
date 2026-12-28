# Operar CanchaYa

## 1. Passkeys del panel de administración

En el Dashboard de Supabase, **Authentication → Passkeys** (función en beta):

- Relying Party ID: tu dominio sin `https://`, por ejemplo `canchaya.com`.
- Origins: `https://canchaya.com`.

Cambiar el Relying Party ID invalida las passkeys registradas. No uses `supabase config push`: el archivo local apunta a `localhost`.

Cada admin entra en `/admin`, registra su huella o rostro y crea su PIN. Después de 3 PIN incorrectos hay bloqueo de 1 minuto, que se duplica en cada fallo.

Límites que debes conocer:

- Supabase comprueba la firma de la passkey, pero no exige que el dispositivo haya pedido huella o rostro. La app lo pide como obligatorio; alguien con la passkey desbloqueada en su poder aún necesitaría el PIN.
- Quien robe la sesión de un admin que **todavía no creó su PIN** podría crearlo. Por eso cada admin debe entrar en cuanto recibe el rol.
- Un admin que olvida su PIN lo recupera desde el SQL Editor: `delete from private.admin_pins where user_id = '...';`

## 2. Consenso

Requieren el voto de **todos** los admins: precios, duración, anticipo por defecto, política, pagos con tarjeta, nombrar o quitar admins y eliminar usuarios. Con un solo admin se aplican al momento. Las propuestas vencen a las 48 horas.

La unanimidad incluye al admin que se quiere quitar. Si se niega o no aparece, la única salida es el SQL Editor:

```sql
update public.profiles set role = 'player' where id = '...';
```

Son inmediatos, con registro en auditoría: banners globales, funciones de gamificación, logros, verificación de canchas, rol de anfitrión y membresías.

## 3. Membresías

No hay cobro automático. El anfitrión escribe desde **Plan y banners**, tú recibes el pago y activas la membresía en **Usuarios**. Vence sola.

## 4. Tareas programadas

Las migraciones activan `pg_cron`: liberan horarios sin pagar, completan partidos ya jugados y envían los recordatorios. Compruébalo con `select jobname, schedule, active from cron.job;`.

## 5. Pagos con tarjeta (opcional)

```bash
npx supabase functions deploy card-checkout card-webhook
npx supabase secrets set APP_URL=https://canchaya.com STRIPE_SECRET_KEY=sk_... STRIPE_WEBHOOK_SECRET=whsec_...
```

En Stripe crea un webhook hacia `https://TU-PROYECTO.supabase.co/functions/v1/card-webhook` con el evento `checkout.session.completed`. Luego propone **Pagos con tarjeta** en Ajustes.

El dinero llega a **la cuenta de Stripe de la plataforma**, no a la del anfitrión. Repartirlo de forma automática requiere Stripe Connect, que no está incluido. PayPal u Onvo pueden usar la misma función SQL `confirm_card_payment()` con su propio webhook.

## 6. Mapa

Usa los servidores públicos de OpenStreetMap, pensados para poco tráfico. Si la app crece, contrata un proveedor de mapas y cambia la URL en `src/components/FieldMap.tsx`.

## 7. Flash, el asistente

Sin configurar nada funciona en **modo básico**: entiende preguntas sencillas con reglas y consulta los mismos datos. Para conectarle la IA:

1. Crea una clave en la [consola de Anthropic](https://platform.claude.com) y ponle un límite de gasto mensual.
2. En Supabase, **Edge Functions → Secrets**, guarda `ANTHROPIC_API_KEY`, `FLASH_MODEL` (el identificador del modelo) y `APP_URL` (la dirección de tu app). Nunca pongas la clave en `.env.local` ni en una variable `VITE_`: acabaría en el navegador.
3. `npx supabase functions deploy flash`

Revisa la [lista de modelos](https://platform.claude.com/docs/en/about-claude/models/overview): algunos exigen que tu cuenta conserve los datos 30 días.

Qué puede hacer:

- **Jugadores y anfitriones**: buscar canchas libres y explicar la app. La reserva la confirma la persona.
- **Administradores**, solo con el panel desbloqueado: reportes, canchas con poca actividad, votaciones y anomalías. Solo lee. Para un cambio crítico prepara un borrador; la persona lo revisa, pone su PIN y lo envía a votación.

Qué sale hacia la IA: la pregunta, el primer nombre, el rol y los resultados de la consulta. En el modo administrador eso incluye nombres de usuarios, reservas agregadas y motivos de las votaciones. No salen correos, teléfonos, direcciones IP, la ubicación exacta ni los PIN. Menciónalo en tu política de privacidad.

Límites de uso, en `private.flash_limits`: 20 preguntas por hora para cada persona, 60 para cada admin y 2000 al día en total. Cámbialos desde el SQL Editor:

```sql
update private.flash_limits set player_per_hour = 30;
```

## 8. Bloqueo automático del panel

El panel se bloquea también en el servidor al minimizar, cambiar de pestaña o salir de `/admin`. Abrir un enlace de evidencia en otra pestaña cuenta como salir. Al elegir un archivo hay 2 minutos de margen, porque en el celular el selector oculta la app.

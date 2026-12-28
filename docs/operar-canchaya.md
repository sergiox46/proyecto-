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

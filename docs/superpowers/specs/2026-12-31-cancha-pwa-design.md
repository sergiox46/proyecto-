# Cancha PWA: diseño del esqueleto

**Para qué:** que jugadores reserven cancha, encuentren rival y fichen gente, y que el canchero lleve su agenda en el mismo lugar.

**Pedido por el usuario**
- Reservas y agenda del canchero según la propuesta inicial, con la pantalla de inicio de su mockup.
- React, Vite, TypeScript, Tailwind, Framer Motion y Lucide.
- Estética "Deportivo Urbano Nocturno": fondo `#0D1117`, tarjetas `#151B26`, acento `#00FF66` controlado.
- Color por rol: jugador verde, canchero ámbar, creador morado y cian.
- Tres pestañas exactas: RESERVAS, CHAT y PERFIL.
- Primero el esqueleto navegable y el manifest, con modo lite. Sin lógica de negocio pesada.

**Enfoque:** app de una sola página con datos en memoria. Conectar un backend desde ya se descartó porque el pedido es el esqueleto. Pantallas sin interacción también, porque no permiten probar los flujos.

**Decisiones propias, por revisar**
- La pestaña Reservas cambia según el rol: inicio, agenda o panel.
- Turnos de 90 minutos.
- Reservar es un toque: aparta el horario unos minutos (5 de inicio, editable) y el jugador elige cómo pagar el anticipo. Un solo apartado por jugador a la vez.
- Tarjeta confirma al instante (simulado); transferencia espera a que el canchero revise el comprobante. Sin anticipo, el canchero acepta el turno.
- El resto se paga en la cancha y el canchero lo registra.
- "Repetir mi turno" toma el último partido jugado y busca la próxima fecha con el mismo día y hora.
- La coperacha redondea hacia arriba al centavo para que nunca falte.
- Retas y Fichajes son módulos separados: uno es equipo contra equipo, el otro es gente para un equipo. Ninguna lista mezcla los dos.
- Acta de la reta: un capitán envía el marcador y el otro lo confirma o lo corrige; corregir devuelve el turno al primero. Solo es oficial cuando validan los dos.
- Refuerzos de 1 o 2 cupos: el jugador se apunta como suplente o agente libre y el capitán acepta. Al llenarse, la vacante se cierra.
- A vacantes Infantil y Juvenil solo se une quien es de esa categoría; Libre está abierta a todos.
- Chat con tres hilos: Equipo, Reta y Canchero. Equipo y Reta llevan una barra fija con asistencia, código de check-in y respuestas de un toque; el canchero solo ve los hilos con él.
- "Confirmo" y "Llego 10 min tarde" cuentan al jugador una sola vez en la asistencia. "Falta 1" solo avisa en el hilo: publicar la vacante se hace en Fichajes.
- El código de una reta aparece al aceptarla, no antes.
- Un comprobante subido en el chat también se envía al canchero si hay un turno apartado esperando anticipo.
- El canchero ve una sola cancha, la de su membresía. Suspendida o vencida, no la puede abrir.
- Cobro, llegada, "no llegó" y cancelación se guardan por día (`Reserva.dias`): en un turno fijo cada semana va por separado.
- El código de check-in sirve desde una hora antes del turno hasta que termina, igual que en la base.
- Mover por lluvia marca la reserva original y crea otra con lo ya pagado y un código nuevo. De un turno fijo mueve solo esa semana. Si el jugador usa la app, recibe un mensaje en el chat.
- Quien no llegó no debe el resto; su anticipo cuenta como cobrado.
- Una oferta por horario: la nueva reemplaza a la anterior.
- "Por recuperar" reúne a quien faltó a su último turno o lleva 14 días sin jugar, y no tiene otro turno. El aviso sale por el menú de compartir del teléfono.
- El panel del creador tiene dos barreras: PIN (solo su hash PBKDF2, 600 000 vueltas) y WebAuthn con verificación de la persona. Tras 5 fallos espera 1 minuto y el doble por cada fallo más, hasta una hora.
- La sesión del creador vive en memoria y se cierra al cambiar de pestaña, salir, minimizar o recargar.
- Todo eso se comprueba en el teléfono y solo sirve de prueba: la versión publicada no lleva el PIN ni el atajo. Antes de abrir el panel de verdad, el servidor debe verificar el PIN y la firma de WebAuthn y emitir la sesión.
- Suspender o reactivar una membresía y nombrar o quitar admins y cancheros se decide por votación: mayoría y al menos el quórum (2 de inicio), un voto por persona, sin la persona afectada. Al creador nadie lo quita. Nombrar canchero le da una membresía nueva; quitarlo la suspende y cierra sus canchas. En la base, `cambiar_rol` ya no se salta el voto.
- Suspender cierra la cancha a reservas nuevas; las ya hechas siguen.
- Flash IA son reglas fijas que leen los datos y devuelven texto, sin acceso a cambios.
- La bitácora solo crece. En la app se guarda en memoria; en la base, `audit_logs` rechaza editar y borrar.
- Todo lo editable está en el catálogo `src/lib/config.ts` (tipo, límites, valor inicial y si es crítico) y vive en `app_config` (`supabase/config.sql`). Una prueba comprueba que ambos coincidan. Las pantallas y las reglas leen `config`, nunca una constante.
- Los emojis son iconos de acción en las pantallas del jugador, uno o dos por botón. Los de saludo, botones, filtros y respuestas rápidas son parte del texto configurable. `ConEmoji` los oculta al lector de pantalla.
- Un valor normal se publica al momento y queda en `audit_logs` y `app_config_history`. Uno crítico abre una solicitud en `admin_change_requests`; al aprobarse se aplica y ahí entra al historial. Nunca se aprueba con una sola persona ni con quórum menor que 2. El historial no se edita ni se borra.
- Son críticos: precio base, canchas por membresía, anticipo mínimo, descuentos, meta del partido gratis, quórum, cierre por inactividad e intentos y espera del PIN.
- Antes de publicar siempre hay una revisión con el valor de antes, el de después y una muestra. Restaurar carga el valor anterior y sigue el mismo camino, con voto si es crítico.
- El servidor aplica por su cuenta el tope de canchas, el precio y anticipo mínimos, los descuentos, el tiempo apartado, la lluvia, el XP y el partido gratis. Todos leen marca, precios, reglas y flash; seguridad solo la ven admins y creador.
- El PIN no es configuración: se comprobará en el servidor.
- El rol viene de la cuenta y nadie lo cambia desde la app; en la base se asigna por votación (`proponer_rol`). El color y el panel dependen de ese rol.
- Perfil: solo se editan nombre, foto, zona, teléfono y edad. La foto todavía no se guarda en el servidor. Nivel, marcas, cupón, equipos y títulos son de solo lectura.
- Una reta suma a "Ganados" y a la racha cuando los dos equipos validan el acta. Empate o derrota cortan la racha.
- La edad es opcional y solo la ve su dueño.
- Los estados de reserva son los de `supabase/schema.sql`.
- Iconos Lucide en lugar de emojis; la foto de la cancha es una ilustración SVG.
- Modo lite automático sin conexión o con señal lenta (este último dato solo lo dan navegadores Chromium).

**Pendiente en la base:** no hay tablas de chat, mensajes, asistencia ni títulos. `match_challenges` no guarda marcador ni validaciones, y `player_fittings` no tiene cupos, horario ni postulaciones. Falta decidir qué pasa si los capitanes no se ponen de acuerdo.

**Membresía del jugador por cancha** (distinta de `memberships`, el plan del canchero):

- Cada cancha decide si la usa, su precio, vigencia, tokens, si se pierde al faltar, si cobra anticipo a quien no la tiene (`require_deposit_for_non_members`) y si es solo para socios (`allow_deposit_fallback` en falso). Con el anticipo apagado, un no socio aparta y el canchero confirma. El canchero lo cambia al momento; un admin lo manda a votación. Las condiciones quedan fijas en cada venta.
- La venta da un QR firmado y un código corto de un solo uso. En caja sirve a quien lo escanee; comprada en la app, solo a quien pagó. En la app la firma es de demostración; la real está en `supabase/membresias.sql`.
- Con membresía vigente (hoy y el día del partido) se reserva sin anticipo y se paga en la cancha. Apagar el modo detiene las ventas, no las membresías activas.
- Cada llegada suma un token. El partido gratis descuenta la meta y no suma. Cancelarlo devuelve los tokens.
- "No llegó" la revoca, con tokens y racha en 0. También suelta lo apartado sin anticipo, y esa persona paga anticipo siempre hasta recuperarla. Quitar la falta lo devuelve todo; "Reactivar" la devuelve con 0 tokens. Las reservas futuras ya confirmadas se conservan.
- `audit_logs` guarda cada movimiento con nombre: `MEMBRESIA_ACTIVADA`, `MEMBRESIA_REVOCADA`, `MEMBRESIA_RESTAURADA`, `MEMBRESIA_REACTIVADA`, `TOKEN_SUMADO`, `TOKENS_CANJEADOS` y `TOKENS_DEVUELTOS`.

**Inicio de sesión:**

- Es la primera pantalla después del arranque. Sin sesión no se descarga la app: ni barra, ni canchas, ni sus datos. No hay modo invitado.
- Cuatro formas: Google, Facebook, correo (código o contraseña) y teléfono (código por WhatsApp). `app_config` dice cuáles salen; se cambian sin voto y siempre queda una.
- Antes de entrar solo se puede leer eso de la base. Nada más está abierto sin sesión.
- El perfil lo crea la base la primera vez: jugador, nivel 1, 0 XP, racha 0. Del proveedor solo se toman nombre, foto y teléfono; el rol nunca.
- Si falta nombre, zona o teléfono se piden en un solo paso. "Jugador" es el nombre provisional y cuenta como faltante.
- Google y Facebook usan PKCE (`?code=`), que no choca con la navegación por `#/`. Antes de salir se comprueba que haya señal y que el proveedor esté encendido, porque la app instalada no tiene botón para volver de una página de error.
- El código pedido se recuerda 10 minutos: al ir a leer el mensaje el teléfono puede cerrar la app.
- Sin señal, quien ya había entrado abre con el último perfil visto. Al volver la señal se confirma con el servidor.
- Cerrar sesión afecta solo a ese teléfono y borra el perfil guardado.

**Fuera de esta etapa:** canchas, reservas y chats en el servidor, garantía de no doble reserva entre teléfonos, chat en vivo, geolocalización, IA en "Flash IA", cobro real con tarjeta, almacenamiento de comprobantes y cola de envíos sin conexión.

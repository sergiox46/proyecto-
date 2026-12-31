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
- Reservar es un toque: aparta el horario 5 minutos y el jugador elige cómo pagar el anticipo. Un solo apartado por jugador a la vez.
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
- Suspender o reactivar una membresía y nombrar o quitar admins se decide por votación: mayoría, mínimo 2 votos a favor, un voto por persona, sin la persona afectada. Al creador nadie lo quita. La base todavía permite `cambiar_rol` solo al creador: hay que pasarla a votación al conectar.
- Suspender cierra la cancha a reservas nuevas; las ya hechas siguen.
- Flash IA son reglas fijas que leen los datos y devuelven texto, sin acceso a cambios.
- La bitácora solo crece. En la app se guarda en memoria; en la base, `audit_logs` rechaza editar y borrar.
- La configuración vive en `app_config` (`supabase/config.sql`). Un valor normal lo cambia un admin o el creador al momento; uno crítico pasa por votación con la misma regla de mayoría. Cada cambio queda en `app_config_history`, que no se puede editar ni borrar. Jugadores y cancheros leen marca, precios y reglas; flash, roles y seguridad solo los ven admins y creador.
- El rol viene de la cuenta y nadie lo cambia desde la app; en la base lo asigna el creador (`cambiar_rol`). El color y el panel dependen de ese rol.
- Perfil: solo se editan nombre, foto, zona y edad. Nivel, marcas, cupón, equipos y títulos son de solo lectura.
- Una reta suma a "Ganados" y a la racha cuando los dos equipos validan el acta. Empate o derrota cortan la racha.
- La edad es opcional y solo la ve su dueño.
- Los estados de reserva son los de `supabase/schema.sql`.
- Iconos Lucide en lugar de emojis; la foto de la cancha es una ilustración SVG.
- Modo lite automático sin conexión o con señal lenta (este último dato solo lo dan navegadores Chromium).

**Pendiente en la base:** no hay tablas de chat, mensajes, asistencia ni títulos. `match_challenges` no guarda marcador ni validaciones, y `player_fittings` no tiene cupos, horario ni postulaciones. Falta decidir qué pasa si los capitanes no se ponen de acuerdo.

**Fuera de esta etapa:** servidor, cuentas y permisos reales, garantía de no doble reserva entre teléfonos, chat en vivo, geolocalización, IA en "Flash IA", cobro real con tarjeta, almacenamiento de comprobantes, canje del 10+1 y cola de envíos sin conexión.

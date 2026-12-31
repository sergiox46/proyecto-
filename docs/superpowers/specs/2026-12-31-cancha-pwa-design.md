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
- Los estados de reserva son los de `supabase/schema.sql`.
- Iconos Lucide en lugar de emojis; la foto de la cancha es una ilustración SVG.
- Modo lite automático sin conexión o con señal lenta (este último dato solo lo dan navegadores Chromium).

**Fuera de esta etapa:** servidor, cuentas y permisos reales, garantía de no doble reserva entre teléfonos, chat en vivo, geolocalización, IA en "Flash IA", cobro real con tarjeta, almacenamiento de comprobantes, canje del 10+1 y cola de envíos sin conexión.

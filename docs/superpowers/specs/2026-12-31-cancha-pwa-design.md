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
- Turnos de 90 minutos; una solicitud sin confirmar se libera a los 30.
- El pago se hace en la cancha y el canchero lo registra.
- Las acciones directas van arriba del radar, no al final como en el mockup, para que se vean sin desplazarse.
- Iconos Lucide en lugar de emojis; la foto de la cancha es una ilustración SVG.
- Modo lite automático sin conexión o con señal lenta (este último dato solo lo dan navegadores Chromium).

**Fuera de esta etapa:** servidor, cuentas y permisos reales, garantía de no doble reserva entre teléfonos, chat en vivo, geolocalización, IA en "Flash IA", cobro en línea y cola de envíos sin conexión.

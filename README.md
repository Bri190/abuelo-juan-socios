# Abuelo Juan · App de socios

*Un café al día, una razón para sonreír.*

Son dos aplicaciones que comparten la misma base de datos en internet, así que lo que pasa en un aparato aparece en los demás en segundos.

| Aplicación | Para quién | Enlace |
|---|---|---|
| Clientes | Socios, en su celular | https://bri190.github.io/abuelo-juan-socios/ |
| Personal | Caja y administración, en celular o computadora | https://bri190.github.io/abuelo-juan-socios/personal.html |

## Cómo funciona

- **Cliente:** crea su cuenta, reserva su membresía, la paga en caja y desde entonces pide una bebida al día mostrando su código. El café y la frase del día se reinician a las 00:00.
- **Caja:** en *Validar canje* escanea el QR con la cámara del celular o la compu, o escribe el código de 6 caracteres, y confirma. El lector para iPhone y computadoras es jsQR 1.4.0.
- **Administración:** registra pagos, clientes, planes, bebidas, frases y usuarios de caja.
- **Contraseña olvidada:** en *Olvidé mi contraseña* el cliente recibe un código por correo y crea una nueva. Si no le llega, administración genera uno en *Clientes → Olvidó su clave*.
- La membresía se paga una vez al año, solo en caja, y se activa al registrar el pago. Vale hasta el 31 de diciembre; lo pagado en diciembre cubre todo el año siguiente. Al vencer, la app del cliente se bloquea hasta que la active otra vez.
- **Cumpleaños:** ese día el cliente recibe un mensaje del Abuelo Juan con música al abrir la app. Administración ve las fechas en *Cumpleaños* y marca la cortesía, una vez al año por persona: caja el mismo día, administración hasta 7 días después.

## Seguridad

- Las tablas están en un esquema privado. Desde internet solo existen dos funciones, `api_cliente` y `api_personal`, y cada una acepta únicamente las sesiones de su tipo.
- Las contraseñas se guardan cifradas con bcrypt. Cinco intentos fallidos bloquean la cuenta 5 minutos.
- El código de canje vence en 90 segundos y se usa una sola vez. Dos cajas a la vez no pueden duplicar un canje.
- El rol Trabajador solo valida canjes y ve los del día.
- La clave que aparece en `js/config.js` es pública por diseño. La clave secreta de Supabase nunca debe ponerse en este repositorio.

## Archivos

```
index.html            app de clientes
personal.html         app del personal
css/cliente.css       diseño café de la app de clientes
css/personal.css      diseño café del panel del personal
assets/tazas          tazas dibujadas para la app
assets/audio          vals de cumpleaños; se puede cambiar por otra grabación
js/config.js          dirección del servidor
js/api.js             conexión con el servidor
js/comun.js           funciones compartidas
js/cliente.js         pantallas del cliente
js/personal.js        caja y administración
js/fiesta.js          sorpresa de cumpleaños
js/qr.js              generador de códigos QR
js/stir.js            animación de la taza
herramientas          partitura con la que se generó el vals
database              base de datos (Supabase / PostgreSQL), en orden numérico
supabase/functions    envío del código por correo
iniciar.ps1           abre la app en esta computadora para hacer pruebas
```

Fotos de bebidas: Unsplash.
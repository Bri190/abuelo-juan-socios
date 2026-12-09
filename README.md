# Abuelo Juan · App de fidelización

*Un café al día, una razón para sonreír.*

Prototipo funcional con tres partes: la app del cliente, el validador de caja para el personal y el panel de administración. Todo corre en el navegador, sin instalar nada.

## Cómo abrirlo

**En línea:** https://bri190.github.io/abuelo-juan-socios/

- Clientes: abren el enlace en el celular. Desde el menú del navegador pueden elegir "Agregar a la pantalla de inicio" para tenerla como app.
- Personal y administración: en la pantalla de acceso, tocar **Acceso del personal** (o abrir `https://bri190.github.io/abuelo-juan-socios/#/personal`). Funciona en celular o computadora.

**En la computadora, sin internet:** clic derecho en `iniciar.ps1` → **Ejecutar con PowerShell** y abrir http://localhost:8080.

> Importante: en este prototipo cada celular o navegador guarda sus propios datos. Un cliente que reserva su membresía en su teléfono no aparece en el panel de otro dispositivo. Para usarla con clientes reales hay que conectarla a un servidor compartido (ver "Siguiente paso").

### Primer uso

- La app no trae cuentas ni contraseñas de fábrica.
- **Clientes:** crean su cuenta con "Crea tu cuenta".
- **Administración:** la primera vez que se abre **Acceso del personal** en un dispositivo, el panel pide crear la cuenta de administración con nombre, usuario y contraseña propios. Después, desde **Personal**, se crean los usuarios de caja (rol Trabajador).

## Qué funciona de verdad y qué está simulado

| Función | Estado |
|---|---|
| Registro con validación de cédula ecuatoriana (dígito verificador) o pasaporte; una cuenta por identificación y por correo | Real |
| Contraseñas cifradas con PBKDF2-SHA256, bloqueo tras 5 intentos fallidos | Real |
| Una sola sesión activa por cliente (si entra en otro teléfono, la anterior se cierra) | Real |
| Membresías por año calendario (1 ene – 31 dic), caducidad automática, una por persona y año | Real |
| Bebidas permitidas por plan, configurables desde el panel (el té en la Básica se activa o desactiva ahí) | Real |
| Un canje cada 24 horas contados desde la hora exacta de confirmación, con cuenta regresiva | Real |
| QR firmado con HMAC-SHA256 que vence en 45 s, se renueva cada 30 s y es de un solo uso; el anterior muere al emitir uno nuevo | Real |
| Rechazo de capturas de pantalla, códigos falsificados, códigos usados y membresías vencidas, con registro del intento | Real |
| Dos cajas confirmando el mismo QR a la vez generan un solo canje (bloqueo exclusivo entre pestañas) | Real |
| Revuelve tu día: animación del remolino, una frase cada 24 h, sin repetir las últimas, tarjeta PNG para guardar o compartir | Real |
| Historial de canjes y frases, calendario del mes, panel con estadísticas, auditoría de cada operación | Real |
| Roles: el trabajador solo valida canjes y ve los del día; los datos del cliente aparecen enmascarados en caja | Real |
| **Servidor y base de datos**: la lógica vive en `js/server.js` y guarda en el navegador (localStorage) | **Simulado.** Para producción, la misma lógica pasa a un servidor con PostgreSQL (`database/schema.sql`) |
| Pago **solo en caja, en persona**: el cliente reserva su membresía en la app y el administrador registra el pago (efectivo, transferencia, tarjeta o billetera móvil); al completar el precio se activa sola. No hay pago en línea | Real |
| **Correo de recuperación**: el código aparece en pantalla | **Simulado.** En producción se envía por correo |
| **Escaneo con cámara**: el botón solo aparece donde el navegador puede leer QR (Chrome en Android). En iPhone y computadoras se escribe el código de 6 caracteres | Real donde el navegador lo permite |
| Inicio: botón al menú del local (abuelojuanmenu.blogspot.com) | Real |
| Fotos de bebidas: Unsplash (licencia libre), en `assets/fotos` | Reemplazar por fotos propias del local |
| Flores de la tarjeta, en `assets/flores` | Imágenes aportadas por el local |

## Estructura

```
index.html            app (cliente, caja y panel en una sola página)
css/styles.css        identidad visual
js/server.js          lógica de negocio y "servidor" simulado
js/qr.js              generador de QR propio, sin dependencias
js/stir.js            animación de la taza
js/cliente.js         pantallas del cliente
js/personal.js        validador de caja y panel de administración
database/schema.sql   esquema PostgreSQL para el backend real
iniciar.ps1           servidor local para abrir el prototipo
```

## Siguiente paso hacia producción

1. Pasar `js/server.js` a un backend (Node.js + PostgreSQL) con las mismas rutas; la interfaz ya llama a la API por ruta y token.
2. Empaquetar como app instalable (PWA ya preparada con `manifest.webmanifest`, o Capacitor para tiendas).
3. Notificaciones: "tu café ya está disponible" al cumplirse las 24 h.

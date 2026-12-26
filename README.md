# Tramoya — Sistema de gestión y coordinación teatral

Página web oscura para coordinar una obra de teatro desde la preparación hasta la función en vivo:
usuarios por rol, lados del escenario, escenas con guion, utilería, encargados, tareas y micrófonos,
con **sincronización en tiempo real** entre todos los celulares, tablets y computadoras conectados.

## Capturas

Con datos de ejemplo.

**En vivo:** la escena actual y lo que hay que preparar para la siguiente.

![Modo en vivo](docs/img/en-vivo.png)

**Inicio**

![Pantalla de inicio](docs/img/inicio.png)

**Micrófonos**

![Asignación de micrófonos por escena](docs/img/microfonos.png)

**En el celular**

<img src="docs/img/movil.png" alt="Modo en vivo en el celular" width="300">

## Cómo usarla

Requisitos: **Node.js 22.13 o superior** (probado con Node 24).

1. Doble clic en **`Iniciar Tramoya.bat`** (la primera vez instala y compila; tarda un poco).
2. En la ventana aparecen dos direcciones:
   - `http://localhost:3000` → para abrir en esta computadora.
   - `http://192.168.x.x:3000` → para abrir **desde los celulares y tablets** conectados al mismo wifi.
3. Cada persona entra con su propia cuenta.

> Si los celulares no cargan la página, permite a Node.js en el Firewall de Windows (redes privadas).

Desde la terminal también puedes usar:

```powershell
npm install
npm run build
npm start
```

Para desarrollo con recarga automática: `npm run dev` (web en el puerto 5173, API en el 3000).

## Cuentas y contraseñas

La primera vez se cargan datos de ejemplo (una obra con 5 escenas, utilería y micrófonos; **el guion está vacío** para que lo llenes).
Usuarios: `admin` (administrador), `carla` y `andres` (jefes de lado), `rosa`, `mateo`, `luis`, `valeria` (ayudantes; rosa también lleva micrófonos).

- Las contraseñas actuales están en **`CUENTAS.txt`** (sólo en esta PC, nunca se publica en la web).
- `npm run claves` genera contraseñas nuevas y seguras para todos, cierra las sesiones y actualiza `CUENTAS.txt`.
- `npm run reset` borra todo y vuelve a los datos de ejemplo **con contraseñas conocidas** (`admin123` / `teatro123`): después ejecuta siempre `npm run claves`, sobre todo si está publicado en internet.

## Publicar en internet (gratis)

Doble clic en **`Publicar en internet.bat`**: arranca Tramoya y abre un túnel de Cloudflare.
En la ventana aparece un link `https://…trycloudflare.com` que abre desde cualquier celular o red.

- Funciona mientras la PC esté encendida y esa ventana abierta.
- El link cambia cada vez que vuelves a publicar.
- A través del túnel la sincronización usa el modo de respaldo: cada pantalla consulta los cambios cada 2 segundos.

## Secciones

- **Inicio**: reloj del teatro, próxima presentación, encargados del día por lado, estado de preparación de cada lado, tareas pendientes y el botón **Iniciar teatro**.
- **En vivo**: fondo negro puro y letra grande. Escena actual con indicaciones especiales, elementos (cantidad, lado, responsable, cuándo entra y sale), guion, siguiente escena anticipada, indicaciones de utilería y micrófonos. Controles: anterior, completar, siguiente; avisos para todas las pantallas. Atajos en computadora: ← → y C.
- **Escenas**: consulta de todas las escenas con su guion, elementos y micrófonos (filtros "Mi lado" y "Míos").
- **Micrófonos**: por escena, por micrófono (recorrido de cada uno), matriz, inventario y elenco. Impide asignar el mismo micrófono a dos actores en la misma escena y calcula de quién se recibe y a quién se entrega.
- **Administración**: escenas y guion, utilería, encargados y tareas (con historial), usuarios, funciones y obra, historial de modificaciones.

## Permisos

| Acción | Administrador | Jefe de lado | Usuario / Ayudante |
|---|---|---|---|
| Ver inicio, en vivo, escenas | ✓ | ✓ | ✓ |
| Iniciar teatro, avanzar y completar escenas | ✓ | ✓ | — (sólo sigue la función) |
| Escenas y guion | ✓ | ✓ si el admin lo habilita | — |
| Utilería, encargados, tareas | ✓ | Sólo de su lado | Marca sus tareas y estados de su lado |
| Usuarios | Todo | Ayudantes de su lado (sin eliminar) | — |
| Micrófonos | ✓ | Consulta y estados de su lado | Con el permiso "Encargado de micrófonos" |
| Funciones, lados, configuración | ✓ | — | — |

Los permisos se comprueban en el servidor en cada petición; la interfaz sólo oculta lo que no corresponde.

## Arquitectura

```
server/            API Node + Express 5
  db.js            esquema SQLite (node:sqlite) y migraciones
  auth.js          contraseñas scrypt, sesiones con cookie httpOnly, límite de intentos
  perms.js         reglas de acceso por rol
  realtime.js      Server-Sent Events: avisa cada cambio a todas las pantallas
  routes/          auth, state, users, stage (escenas/guion), props, mics, crew, show (funciones y en vivo)
  seed.js, reset.js
src/               React 19 + TypeScript (Vite)
  store.tsx        datos compartidos + conexión en tiempo real
  pages/           Login, Home, Live, Scenes, Mics, Admin y admin/*
docs/BASE_DE_DATOS.md   estructura y relaciones de la base de datos
data/tramoya.db    base de datos (se crea sola)
```

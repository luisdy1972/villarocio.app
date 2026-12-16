# Villa Rocío

Sitio web de la congregación: información general, grupos y publicadores, agendas de
ancianos y ministeriales, calendario y territorios.

Hecho con [Vue 3](https://vuejs.org/) + [Vite](https://vitejs.dev/), [Bootstrap 5](https://getbootstrap.com/)
y [Firebase](https://firebase.google.com/) (Authentication + Firestore).

## Puesta en marcha

```sh
npm install
npm run dev      # desarrollo con recarga rápida
npm run build    # compilar para producción
npm run preview  # ver la compilación
```

## Acceso y usuarios

- El inicio de sesión es **solo con correo y contraseña**; no hay registro público ni
  acceso con Google.
- **El primer usuario que inicie sesión queda automáticamente como administrador**
  (queda marcado en el documento `config/aplicacion` de Firestore, así que el puesto
  solo se asigna una vez).
- Los demás usuarios los crea el administrador desde **Usuarios** (visible en la barra
  superior solo para administradores, ruta `/usuarios`).

### Administración (`/usuarios`)

Solo los administradores pueden entrar (hay una guarda en el router). Allí se puede:

| Acción | Cómo funciona |
| --- | --- |
| Crear usuario | Crea la cuenta en Firebase Authentication y su perfil en Firestore (con vínculo opcional de persona y grupos) |
| Vincular | Conecta la cuenta con un anciano/ministerial (relación 1 a 1) y con los grupos donde sirve (puede ser más de uno) |
| Eliminar usuario | **Desactiva** la cuenta: no podrá usar la aplicación. Se puede reactivar |
| Cambiar rol | Select por fila: *Usuario*, *Coordinador (CORC)*, *Secretario (SC)* o *Administrador* |
| Restablecer contraseña | Firebase envía al usuario un correo oficial para que defina su contraseña |
| Ver usuarios | Lista con nombre, correo, rol, vínculo (persona y grupos), estado y fecha |

### Roles

| Rol | Qué puede hacer |
| --- | --- |
| `usuario` | Ver todo y editar el contenido (grupos, publicadores, ancianos…) |
| `corc` | Lo anterior **+ crear, editar y borrar asignaciones de las agendas** |
| `secretario` | Lo anterior **+ cerrar (archivar) y reabrir los informes mensuales** de todos los grupos |
| `admin` | Todo lo anterior **+ administrar usuarios, roles y vínculos** (`/usuarios`) |

### Vínculos usuario ↔ personas ↔ grupos

- Solo el **administrador** vincula (al crear el usuario o con el botón *Vincular*):
  - `personaId` / `personaTipo` → un anciano o ministerial (cada persona admite
    **una sola cuenta**; si está tomada se libera sola al reasignar).
  - `grupos` → números de los grupos donde sirve, **puede pertenecer a varios**.
- En la ficha de cada grupo (solo admin) se elige el **responsable con cuenta**:
  ese usuario recibe el informe de cada mes como pendiente y puede editarlo.
- `ancianos` y `ministeriales` guardan a su vez `usuarioUid` (enlace inverso) para
  saber de un vistazo quién ya tiene cuenta.

## Mis pendientes (`/pendientes`)

Lista personal que reúne tres cosas, marcables como hechas:

- **Conferencias**: las `asignaciones` de la agenda cuya persona tiene cuenta
  vinculada llegan denormalizadas con `uid` + `estado: 'pendiente' | 'hecho'`;
  el propio asignado solo puede alternar ese estado.
- **Informes**: los informes **en borrador** de los grupos donde el usuario es
  responsable (más los que aún no se inician), con acceso directo al mes.
- **Otras tareas**: tareas libres que asigna el administrador (título, detalle,
  fecha límite y usuario destino); el destino las marca hechas o las elimina.
- **Por cerrar** (solo secretario/admin): informes del mes que faltan por archivar.

Mientras quede **algo por hacer**, la barra de navegación enciende **un punto rojo**
en la entrada *Pendientes* (menú superior y menú de la cuenta); el punto se apaga
solo cuando ya no queda nada pendiente y se actualiza al marcar tareas, al iniciar
o cerrar el mes de un informe y al crear o borrar asignaciones.

## Agenda de ancianos y ministeriales

Cada persona tiene su propia agenda con **URL dinámica**:

```
/agenda/ancianos/{id}          → agenda de un anciano
/agenda/ministeriales/{id}     → agenda de un ministerial
```

- Las listas de `/agenda/ancianos` y `/agenda/ministeriales` enlazan directamente a
  cada agenda (ya **no hay enlaces a hojas de cálculo**; el campo `linkAgenda` se
  eliminó de los formularios y el dato viejo en Firestore se ignora).
- Cada persona tiene un **teléfono (WhatsApp) opcional** que se guarda en su
  ficha; con él, el botón 🟢 de cada asignación próxima abre WhatsApp con el
  recordatorio ya escrito (fecha, congregación y comentario).
- Cada asignación guarda **fecha** (`AAAA-MM-DD`, se muestra como *Sábado 25-10-2026*),
  **nombre de la congregación** y un **comentario**.
- **Las asignaciones con fecha anterior a hoy aparecen subrayadas** (y con la etiqueta
  "Fecha pasada"); el resto va normal, ordenadas de la más antigua a la más reciente.
- La agenda se puede **ver sin iniciar sesión**; para agregar, editar o borrar
  asignaciones hay que iniciar sesión con rol **CORC** o **administrador** (con cuenta
  activa), y las eliminaciones piden confirmación con el modal reutilizable.

### Agenda de la congregación (`/agenda`)

Antes mostraba un iframe de Google Calendar; ahora la agenda de la congregación es
propia (colección `conferenciantes`) y se usa para **programar a los discursantes que
vienen de otras congregaciones**:

- Cada programa guarda **fecha**, **nombre del discursante**, **nombramiento**,
  **congregación de origen**, **tema**, **canción**, **teléfono (WhatsApp)** y un
  **comentario**.
- El botón 🟢 **"Avisar por WhatsApp"** (tarjeta de la próxima conferencia y cada
  programación próxima) abre WhatsApp con el recordatorio precargado; si el
  conferenciante aún no tiene teléfono, avisa para agregarlo al editarlo.
- Los enlaces wa.me se construyen con `src/assets/js/whatsapp.js`, que normaliza
  el número y completa el **prefijo internacional `+57` (Colombia)** cuando falta
  (constante `PREFIJO_PAIS` para cambiarlo).
- Lista en orden cronológico con el mismo formato de fecha de las agendas personales
  (*Sábado 31-10-2026*) y las fechas **pasadas subrayadas**.
- Visible para todos; para programar, editar o eliminar hace falta sesión con rol
  **CORC** o **administrador** (mismas reglas que las agendas de ancianos/ministeriales).
- La sección de **Asignaciones** (ancianos y ministeriales) sigue debajo, enlazando a
  las agendas personales.

> Sin servidor no es posible borrar la cuenta de Firebase Authentication ni escribirle
> la contraseña a otro usuario desde el navegador; por eso “eliminar” es una
> desactivación reversible y el cambio de contraseña se hace por correo.

## Informes mensuales y archivo

Cada grupo tiene **un informe por mes** en `informes/{grupo}-{mes}` (p. ej.
`informes/3-2026-10`), con el detalle congelado de cada publicador
(`publicadorId`, `nombre`, `tipo`, `informe`, `horas`, `estudios`, `comentario`)
y sus totales:

- El **responsable del grupo, el secretario (SC) o un administrador** inician y
  llenan el informe del mes desde la página del grupo (selector de mes incluido);
  los cambios se guardan con el botón *Guardar informe*.
- El **secretario o un administrador** lo **cierran**: el mes queda en solo
  lectura como archivo histórico; también pueden **reabrirlo** para corregir.
- `grupos.responsableUid` enlaza el grupo con la cuenta de su responsable;
  al cerrar el mes el pendiente correspondiente desaparece solo.
- El archivo se consulta desde `/informes` **por mes** (todos los grupos con su
  estado: cerrado, borrador o sin informe) y desde el **historial de cada grupo**
  (`/grupos/{numero}/historial`), que muestra la evolución mes a mes y el
  detalle de cada periodo archivado.
- En la primera apertura de un mes nuevo, el informe se siembra con los datos
  actuales de la ficha de `publicadores` (horas, estudios y si entregó informe).

## Reglas de seguridad

Están en [`firestore.rules`](./firestore.rules) (junto con `firebase.json` y
`firestore.indexes.json`) y son las que hacen que el rol **administrador** valga de
verdad: Firestore las evalúa en cada lectura y escritura.

Para publicarlas:

```sh
npm i -g firebase-tools
firebase login
firebase deploy --only firestore
```

O bien: copia el contenido de `firestore.rules` en **Consola de Firebase → Firestore →
Reglas de seguridad** y publica.

Resumen de lo que permiten:

- **Contenido** (`grupos`, `publicadores`, `ancianos`, `ministeriales`): se lee sin
  sesión (sitio público) y solo escribe alguien con sesión iniciada y cuenta activa.
- **`asignaciones`** (agenda): se lee sin sesión; solo escribe alguien con sesión
  activa y rol `admin` o `corc`; el propio asignado solo puede marcar/desmarcar su
  asignación como `hecho`.
- **`conferenciantes`** (agenda de la congregación): misma regla que `asignaciones`.
- **`informes`**: solo con sesión; los llena el responsable anotado en el propio
  informe, el `secretario` o el `admin`; **cerrar o reabrir el mes es solo del
  secretario o el administrador**; solo el admin puede borrar.
- **`pendientes`**: solo con sesión; los crea el `admin`, los lee/actualiza/elimina
  el usuario de destino (y el admin todo).
- **`usuarios`**: cada quien lee su perfil; los administradores leen todos y crean,
  desactivan, cambian roles y vínculos de los demás (y también el vínculo de su
  propia cuenta). Nadie puede modificar su propio rol ni su propia activación.
- **`config/aplicacion`**: el marcador del primer administrador solo puede reclamarlo
  un usuario y solo una vez.

## Colecciones en Firestore

- `usuarios/{uid}` → `{ uid, email, nombre, rol: 'admin' | 'usuario' | 'corc' | 'secretario', activo, personaId, personaTipo: 'ancianos' | 'ministeriales' | null, grupos: [3, 7], creadoEn, creadoPor }`
- `config/aplicacion` → `{ primerAdminAsignado, primerAdminUid, asignadoEn }`
- `asignaciones/{id}` → `{ tipo: 'ancianos' | 'ministeriales', personaId, uid, estado: 'pendiente' | 'hecho', fecha, congregacion, comentario, completadoEn, creadoEn, creadoPor }`
- `conferenciantes/{id}` → `{ fecha, nombre, congregacion, tema, cancion, tipoDiscursante, telefono, comentario, creadoEn, creadoPor }`
- `informes/{grupo}-{mes}` → `{ grupo, mes: 'AAAA-MM', estado: 'borrador' | 'cerrado', detalle: [...], totales: {...}, responsableUids: [uid], creadoEn/creadoPor, actualizadoEn/por, cerradoEn/por }`
- `pendientes/{id}` → `{ tipo, titulo, detalle, uidDestino, fechaLimite, estado: 'pendiente' | 'hecho', creadorNombre, creadoEn/creadoPor, completadoEn }`
- `grupos` → `{ numero, responsable, responsableUid }`
- `publicadores` → ficha de la persona (`nombre`, `bautizado`, `anciano`,
  `ministerial`, `auxiliar`, `regular`, `grupo`); las cifras del mes viven ahora
  en `informes` (los campos `horas`, `estudios`, `informe`, `comentario` de las
  fichas viejas solo sirven para sembrar el primer mes)
- `ancianos`, `ministeriales` → `{ nombre, telefono, usuarioUid }` (`usuarioUid`
  es el enlace inverso a la cuenta vinculada; `linkAgenda` quedó obsoleto)

## Estructura

```
database/         conexión con Firebase, sesión y operaciones de usuarios
src/pages/        rutas de la aplicación (Home, Grupos, Grupo, Agenda, Usuarios…)
src/components/   NavBar, Footer, Carousel, CardGrup, Loading, Notification
src/router/       rutas y guarda de administración
src/view/         plantilla general (Layout)
firestore.rules   reglas de seguridad de Firestore
```

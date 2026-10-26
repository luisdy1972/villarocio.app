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
| Crear usuario | Crea la cuenta en Firebase Authentication y su perfil en Firestore |
| Eliminar usuario | **Desactiva** la cuenta: no podrá usar la aplicación. Se puede reactivar |
| Cambiar rol | Select por fila: *Usuario*, *Coordinador (CORC)* o *Administrador* |
| Restablecer contraseña | Firebase envía al usuario un correo oficial para que defina su contraseña |
| Ver usuarios | Lista con nombre, correo, rol, estado y fecha |

### Roles

| Rol | Qué puede hacer |
| --- | --- |
| `usuario` | Ver todo y editar el contenido (grupos, publicadores, ancianos…) |
| `corc` | Lo anterior **+ crear, editar y borrar asignaciones de las agendas** |
| `admin` | Todo lo anterior **+ administrar usuarios y roles** (`/usuarios`) |

## Agenda de ancianos y ministeriales

Cada persona tiene su propia agenda con **URL dinámica**:

```
/agenda/ancianos/{id}          → agenda de un anciano
/agenda/ministeriales/{id}     → agenda de un ministerial
```

- Las listas de `/agenda/ancianos` y `/agenda/ministeriales` enlazan directamente a
  cada agenda (ya **no hay enlaces a hojas de cálculo**; el campo `linkAgenda` se
  eliminó de los formularios y el dato viejo en Firestore se ignora).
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

- Cada programa guarda **fecha**, **nombre del discursante** y un **comentario**.
- Lista en orden cronológico con el mismo formato de fecha de las agendas personales
  (*Sábado 31-10-2026*) y las fechas **pasadas subrayadas**.
- Visible para todos; para programar, editar o eliminar hace falta sesión con rol
  **CORC** o **administrador** (mismas reglas que las agendas de ancianos/ministeriales).
- La sección de **Asignaciones** (ancianos y ministeriales) sigue debajo, enlazando a
  las agendas personales.

> Sin servidor no es posible borrar la cuenta de Firebase Authentication ni escribirle
> la contraseña a otro usuario desde el navegador; por eso “eliminar” es una
> desactivación reversible y el cambio de contraseña se hace por correo.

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
  activa y rol `admin` o `corc`.
- **`conferenciantes`** (agenda de la congregación): misma regla que `asignaciones`.
- **`usuarios`**: cada quien lee su perfil; los administradores leen todos y crean,
  desactivan y cambian roles de los demás. Nadie puede modificar su propio rol ni su
  propia activación.
- **`config/aplicacion`**: el marcador del primer administrador solo puede reclamarlo
  un usuario y solo una vez.

## Colecciones en Firestore

- `usuarios/{uid}` → `{ uid, email, nombre, rol: 'admin' | 'usuario' | 'corc', activo, creadoEn, creadoPor }`
- `config/aplicacion` → `{ primerAdminAsignado, primerAdminUid, asignadoEn }`
- `asignaciones/{id}` → `{ tipo: 'ancianos' | 'ministeriales', personaId, fecha, congregacion, comentario, creadoEn, creadoPor }`
- `conferenciantes/{id}` → `{ fecha, nombre, comentario, creadoEn, creadoPor }`
- `grupos`, `publicadores`, `ancianos`, `ministeriales` → contenido de la congregación
  (`ancianos` y `ministeriales` solo necesitan `nombre`; el campo `linkAgenda` quedó
  obsoleto)

## Estructura

```
database/         conexión con Firebase, sesión y operaciones de usuarios
src/pages/        rutas de la aplicación (Home, Grupos, Grupo, Agenda, Usuarios…)
src/components/   NavBar, Footer, Carousel, CardGrup, Loading, Notification
src/router/       rutas y guarda de administración
src/view/         plantilla general (Layout)
firestore.rules   reglas de seguridad de Firestore
```

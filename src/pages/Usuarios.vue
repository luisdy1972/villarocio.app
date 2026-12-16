<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Modal } from 'bootstrap'
import {
	perfil,
	esAdmin,
	listarUsuarios,
	crearCuenta,
	cambiarRol,
	activarUsuario,
	enviarRestablecerPassword,
	actualizarVinculo,
	buscarDocumentos,
} from '@db'
import { PageHeader, EmptyState, Icon } from '@components'
import { notificar } from '@/assets/js/avisos.js'
import { confirmar } from '@/assets/js/confirmacion.js'

const router = useRouter()

const usuarios = ref([])
const cargando = ref(true)
const creando = ref(false)
const busqueda = ref('')

// catálogos para vincular: personas (ancianos/ministeriales) y grupos
const personas = ref([])
const gruposDisponibles = ref([])

const nuevo = ref({
	nombre: '',
	email: '',
	password: '',
	rol: 'usuario',
	personaId: '',
	grupos: [],
})

const vinculando = ref(null)
const vinculo = ref({ personaId: '', grupos: [] })
const guardandoVinculo = ref(false)

const filtrados = computed(() => {
	const q = busqueda.value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.trim()
	if (!q) return usuarios.value
	return usuarios.value.filter(
		(usuario) =>
			String(usuario.nombre || '')
				.normalize('NFD')
				.replace(/[\u0300-\u036f]/g, '')
				.toLowerCase()
				.includes(q) ||
			String(usuario.email || '').toLowerCase().includes(q)
	)
})

function iniciales(nombre) {
	return String(nombre || '?')
		.split(' ')
		.filter(Boolean)
		.slice(0, 2)
		.map((parte) => parte[0])
		.join('')
		.toUpperCase()
}

// lista de personas combinada con su tipo de colección
const personasDe = (tipo) => personas.value.filter((p) => p.tipo === tipo)

function nombrePersona(personaId) {
	return personas.value.find((p) => p.id === personaId)?.nombre || 'Persona eliminada'
}

function etiquetaTipo(tipo) {
	return tipo === 'ancianos' ? 'Anciano' : tipo === 'ministeriales' ? 'Ministerial' : ''
}

// relación 1 a 1: quién tiene tomada esa persona (si es otro, no se ofrece)
function ocupanteDe(personaId, uidActual = null) {
	const dueno = usuarios.value.find((u) => u.personaId === personaId)
	if (!dueno || dueno.id === uidActual) return null
	return dueno
}

async function cargarCatalogos() {
	try {
		const [ancianos, ministeriales, grupos] = await Promise.all([
			buscarDocumentos('ancianos'),
			buscarDocumentos('ministeriales'),
			buscarDocumentos('grupos'),
		])
		const ordenar = (a, b) =>
			String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
		personas.value = [
			...(ancianos || []).map((p) => ({ ...p, tipo: 'ancianos' })),
			...(ministeriales || []).map((p) => ({ ...p, tipo: 'ministeriales' })),
		].sort(ordenar)
		gruposDisponibles.value = (grupos || []).sort(
			(a, b) => Number(a.numero) - Number(b.numero)
		)
	} catch (err) {
		console.error(err)
	}
}

async function recargar() {
	cargando.value = true
	try {
		usuarios.value = await listarUsuarios()
	} catch (err) {
		console.error(err)
		notificar(
			'No se pudo cargar la lista 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

async function guardarNuevoUsuario() {
	if (creando.value) return
	creando.value = true
	try {
		const persona = personas.value.find(
			(p) => p.id === nuevo.value.personaId
		)
		const creado = await crearCuenta(
			nuevo.value.email,
			nuevo.value.password,
			nuevo.value.nombre,
			nuevo.value.rol,
			{
				personaId: nuevo.value.personaId || null,
				personaTipo: persona ? persona.tipo : null,
				grupos: nuevo.value.grupos,
			}
		)
		notificar(
			'Usuario creado ✔',
			`La cuenta de ${creado.email} ya puede iniciar sesión con su contraseña.`
		)
		nuevo.value = {
			nombre: '',
			email: '',
			password: '',
			rol: 'usuario',
			personaId: '',
			grupos: [],
		}
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo crear el usuario 🚫', err.message, true)
	} finally {
		creando.value = false
	}
}

/* ---------- vínculo de una cuenta existente ---------- */

function abrirVincular(usuario) {
	vinculando.value = usuario
	vinculo.value = {
		personaId: usuario.personaId || '',
		grupos: Array.isArray(usuario.grupos) ? [...usuario.grupos] : [],
	}
	Modal.getOrCreateInstance(document.getElementById('modal-vinculo')).show()
}

async function guardarVinculo() {
	if (guardandoVinculo.value || !vinculando.value) return
	guardandoVinculo.value = true
	try {
		const persona = personas.value.find(
			(p) => p.id === vinculo.value.personaId
		)
		await actualizarVinculo(vinculando.value.id, {
			personaId: vinculo.value.personaId || null,
			personaTipo: persona ? persona.tipo : null,
			grupos: vinculo.value.grupos,
		})
		Modal.getInstance(document.getElementById('modal-vinculo'))?.hide()
		notificar(
			'Vínculo guardado ✔',
			`${vinculando.value.email}${
				persona ? ` ahora corresponde a ${persona.nombre}` : ' quedó sin persona vinculada'
			}.`
		)
		vinculando.value = null
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo guardar el vínculo 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		guardandoVinculo.value = false
	}
}

// roles disponibles en el panel
const ROLES = [
	{ valor: 'usuario', nombre: 'Usuario' },
	{ valor: 'corc', nombre: 'Coordinador (CORC)' },
	{ valor: 'secretario', nombre: 'Secretario (SC)' },
	{ valor: 'admin', nombre: 'Administrador' },
]

function nombreRol(rol) {
	return ROLES.find((r) => r.valor === rol)?.nombre || 'Usuario'
}

function colorRol(rol) {
	if (rol === 'admin') return 'text-bg-primary'
	if (rol === 'corc') return 'text-bg-warning'
	if (rol === 'secretario') return 'text-bg-info'
	return 'text-bg-secondary'
}

async function asignarRol(usuario, nuevoRol) {
	if (!nuevoRol || nuevoRol === usuario.rol) return
	try {
		await cambiarRol(usuario.id, nuevoRol)
		notificar('Rol actualizado ✔', `${usuario.email} ahora es ${nombreRol(nuevoRol)}.`)
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo cambiar el rol 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
		await recargar()
	}
}

async function eliminarUsuario(usuario) {
	const confirmado = await confirmar({
		titulo: 'Eliminar usuario',
		mensaje: `¿Seguro que quieres eliminar a ${usuario.email}? Su cuenta quedará desactivada y no podrá usar la aplicación; podrás reactivarla más adelante.`,
	})
	if (!confirmado) return

	try {
		await activarUsuario(usuario.id, false)
		notificar(
			'Usuario eliminado 🗑',
			`La cuenta de ${usuario.email} quedó desactivada; puede reactivarse cuando quieras.`,
			'eliminar'
		)
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo eliminar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

async function restaurarUsuario(usuario) {
	const confirmado = await confirmar({
		titulo: 'Reactivar usuario',
		mensaje: `¿Reactivar la cuenta de ${usuario.email}? Volverá a poder usar la aplicación.`,
		etiqueta: 'Reactivar',
		color: 'btn-primary',
	})
	if (!confirmado) return

	try {
		await activarUsuario(usuario.id, true)
		notificar('Usuario reactivado ✔', `${usuario.email} ya puede usar la aplicación.`)
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo reactivar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

async function restablecerContrasena(usuario) {
	try {
		await enviarRestablecerPassword(usuario.email)
		notificar(
			'Correo enviado 📧',
			`Se envió a ${usuario.email} el enlace para definir su contraseña.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo enviar el correo 🚫', err.message, true)
	}
}

function fechaCreacion(usuario) {
	if (!usuario.creadoEn || typeof usuario.creadoEn.toDate !== 'function') return '—'
	return usuario.creadoEn.toDate().toLocaleDateString('es-CO')
}

// si le quitan el rol de administrador estando en la página, se sale
watch(esAdmin, (esAdministrador) => {
	if (!esAdministrador) router.push('/')
})

onMounted(() => {
	recargar()
	cargarCatalogos()
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Administración"
			titulo="Usuarios"
			descripcion="Crea cuentas, asigna roles y activa o desactiva el acceso a la aplicación. Solo los administradores pueden entrar aquí."
		>
			<span class="vr-chip">
				<Icon nombre="users" :tamano="14" />
				{{ usuarios.length }} {{ usuarios.length === 1 ? 'cuenta' : 'cuentas' }}
			</span>
		</PageHeader>

		<!-- crear usuario -->
		<section class="vr-panel mb-4" aria-labelledby="crear-usuario-titulo">
			<div class="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-3">
				<div>
					<p class="vr-eyebrow mb-1">Nuevo</p>
					<h2 id="crear-usuario-titulo" class="h5 mb-0">Crear usuario</h2>
				</div>
				<span class="text-secondary small">
					La persona podrá cambiarla luego desde su cuenta.
				</span>
			</div>

			<form @submit.prevent="guardarNuevoUsuario()">
				<div class="row g-3">
					<div class="col-12 col-md-6">
						<label class="form-label" for="usuario-nombre">Nombre</label>
						<input
							id="usuario-nombre"
							type="text"
							class="form-control"
							placeholder="Nombre y apellido"
							v-model="nuevo.nombre"
						/>
					</div>
					<div class="col-12 col-md-6">
						<label class="form-label" for="usuario-correo">
							Correo electrónico
						</label>
						<input
							id="usuario-correo"
							required
							type="email"
							class="form-control"
							placeholder="ejemplo@correo.com"
							v-model="nuevo.email"
						/>
					</div>
					<div class="col-12 col-md-6">
						<label class="form-label" for="usuario-clave">Contraseña</label>
						<input
							id="usuario-clave"
							required
							minlength="6"
							type="password"
							class="form-control"
							placeholder="Mínimo 6 caracteres"
							v-model="nuevo.password"
						/>
					</div>
					<div class="col-12 col-md-6">
						<label class="form-label" for="usuario-rol">Rol</label>
						<select id="usuario-rol" class="form-select" v-model="nuevo.rol">
							<option
								v-for="rol in ROLES"
								:key="rol.valor"
								:value="rol.valor"
							>
								{{ rol.nombre }}
							</option>
						</select>
						<div class="form-text">
							El <b>secretario (SC)</b> archiva y cierra los informes mensuales.
						</div>
					</div>
					<div class="col-12 col-md-6">
						<label class="form-label" for="usuario-persona">
							Vincular con persona (opcional)
						</label>
						<select id="usuario-persona" class="form-select" v-model="nuevo.personaId">
							<option value="">Sin vínculo por ahora</option>
							<optgroup label="Ancianos">
								<option
									v-for="persona in personasDe('ancianos')"
									:key="persona.id"
									:value="persona.id"
									:disabled="Boolean(ocupanteDe(persona.id))"
								>
									{{ persona.nombre
									}}{{
										ocupanteDe(persona.id)
											? ` — ya tiene cuenta (${ocupanteDe(persona.id).email})`
											: ''
									}}
								</option>
							</optgroup>
							<optgroup label="Ministeriales">
								<option
									v-for="persona in personasDe('ministeriales')"
									:key="persona.id"
									:value="persona.id"
									:disabled="Boolean(ocupanteDe(persona.id))"
								>
									{{ persona.nombre
									}}{{
										ocupanteDe(persona.id)
											? ` — ya tiene cuenta (${ocupanteDe(persona.id).email})`
											: ''
									}}
								</option>
							</optgroup>
						</select>
						<div class="form-text">
							Cada anciano o ministerial puede tener una sola cuenta.
						</div>
					</div>
					<div class="col-12">
						<label class="form-label d-block">
							Grupos donde sirve (puede ser más de uno)
						</label>
						<div class="d-flex flex-wrap gap-3">
							<span
								v-if="gruposDisponibles.length === 0"
								class="text-secondary small"
							>
								Crea primero los grupos en la página Grupos.
							</span>
							<div
								v-for="grupo in gruposDisponibles"
								:key="grupo.id"
								class="form-check"
							>
								<input
									class="form-check-input"
									type="checkbox"
									:id="`nuevo-grupo-${grupo.id}`"
									:value="Number(grupo.numero)"
									v-model="nuevo.grupos"
								/>
								<label class="form-check-label" :for="`nuevo-grupo-${grupo.id}`">
									Grupo {{ grupo.numero }}
								</label>
							</div>
						</div>
					</div>
				</div>
				<div class="mt-3">
					<button
						type="submit"
						class="btn btn-primary"
						:disabled="creando || nuevo.email == '' || nuevo.password == ''"
					>
						<span
							v-if="creando"
							class="spinner-border spinner-border-sm me-1"
							aria-hidden="true"
						></span>
						<Icon v-else nombre="plus" :tamano="16" class="me-1" />
						{{ creando ? 'Creando…' : 'Crear usuario' }}
					</button>
				</div>
			</form>
		</section>

		<div v-if="cargando" class="vr-table-wrap">
			<div class="p-3">
				<div v-for="n in 5" :key="n" class="d-flex align-items-center gap-3 py-2">
					<div class="vr-skeleton" style="width: 2rem; height: 2rem; border-radius: 999px"></div>
					<div class="flex-grow-1">
						<div class="vr-skeleton mb-2" style="height: 0.8rem; width: 30%"></div>
						<div class="vr-skeleton" style="height: 0.7rem; width: 45%"></div>
					</div>
				</div>
			</div>
		</div>

		<template v-else>
			<EmptyState
				v-if="usuarios.length === 0"
				icono="shield"
				titulo="Todavía no hay usuarios registrados"
				mensaje="Crea la primera cuenta con el formulario de arriba."
			/>

			<template v-else>
				<div class="vr-list-toolbar">
					<div class="vr-search-inline">
						<Icon nombre="search" :tamano="17" />
						<input
							v-model="busqueda"
							type="search"
							placeholder="Buscar por nombre o correo…"
							aria-label="Buscar usuarios"
						/>
					</div>
					<span v-if="busqueda" class="text-secondary small">
						{{ filtrados.length }} de {{ usuarios.length }}
					</span>
				</div>

				<EmptyState
					v-if="filtrados.length === 0"
					icono="search"
					titulo="Sin coincidencias"
					:mensaje="`No encontramos cuentas con “${busqueda}”.`"
				>
					<button type="button" class="btn btn-light btn-sm" @click="busqueda = ''">
						Limpiar búsqueda
					</button>
				</EmptyState>

				<div v-else class="vr-table-wrap">
					<table class="table table-hover align-middle">
						<thead>
							<tr>
								<th scope="col">Usuario</th>
								<th scope="col">Rol</th>
								<th scope="col">Vinculado</th>
								<th scope="col">Estado</th>
								<th scope="col">Creado</th>
								<th scope="col" class="text-end">Acciones</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="usuario in filtrados" :key="usuario.id">
								<td>
									<div class="d-flex align-items-center gap-2">
										<span class="vr-avatar">{{ iniciales(usuario.nombre) }}</span>
										<div class="min-w-0">
											<div class="fw-semibold">
												{{ usuario.nombre || 'Sin nombre' }}
												<span
													v-if="usuario.id === perfil?.uid"
													class="badge badge-soft ms-1"
												>
													Tú
												</span>
											</div>
											<div class="text-secondary small">{{ usuario.email }}</div>
										</div>
									</div>
								</td>
								<td>
									<span :class="`badge ${colorRol(usuario.rol)}`">
										{{ nombreRol(usuario.rol) }}
									</span>
								</td>
								<td>
									<template v-if="usuario.personaId">
										<div class="fw-semibold small">
											{{ nombrePersona(usuario.personaId) }}
										</div>
										<div class="text-secondary small">
											{{ etiquetaTipo(usuario.personaTipo) }} ·
											{{
												usuario.grupos && usuario.grupos.length
													? `grupos ${usuario.grupos.join(', ')}`
													: 'sin grupos'
											}}
										</div>
									</template>
									<span v-else class="text-secondary small">Sin vínculo</span>
								</td>
								<td>
									<span
										:class="`badge ${usuario.activo ? 'text-bg-success' : 'text-bg-secondary'}`"
									>
										{{ usuario.activo ? 'Activo' : 'Desactivado' }}
									</span>
								</td>
								<td class="text-secondary small">{{ fechaCreacion(usuario) }}</td>
								<td>
									<div class="d-flex flex-wrap gap-1 justify-content-end">
										<button
											type="button"
											class="btn btn-sm btn-outline-secondary"
											:title="`Vincular ${usuario.email} con una persona y sus grupos`"
											@click="abrirVincular(usuario)"
										>
											Vincular
										</button>
										<select
											v-if="usuario.id != perfil?.uid"
											class="form-select form-select-sm w-auto"
											:value="usuario.rol"
											@change="asignarRol(usuario, $event.target.value)"
											:title="`Rol de ${usuario.email}`"
											:aria-label="`Rol de ${usuario.email}`"
										>
											<option
												v-for="rol in ROLES"
												:key="rol.valor"
												:value="rol.valor"
											>
												{{ rol.nombre }}
											</option>
										</select>
										<button
											type="button"
											class="btn btn-sm btn-light"
											:title="`Enviar enlace de contraseña a ${usuario.email}`"
											@click="restablecerContrasena(usuario)"
										>
											Restablecer clave
										</button>
										<button
											v-if="usuario.activo && usuario.id != perfil?.uid"
											type="button"
											class="btn btn-sm btn-outline-danger"
											@click="eliminarUsuario(usuario)"
										>
											Desactivar
										</button>
										<button
											v-else
											type="button"
											class="btn btn-sm btn-outline-primary"
											@click="restaurarUsuario(usuario)"
										>
											Reactivar
										</button>
									</div>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<p class="text-secondary small mt-3 mb-0">
					<Icon nombre="info" :tamano="14" class="me-1" />
					Al desactivar un usuario su cuenta se conserva: no podrá usar la
					aplicación, pero puedes reactivarla cuando quieras. Con
					<b>Vincular</b> conectas la cuenta con un anciano o ministerial y con
					sus grupos: así sus conferencias e informes aparecen como pendientes.
					Los <b>coordinadores (CORC)</b> editan las agendas; el
					<b>secretario (SC)</b> archiva los informes; los administradores
					pueden todo.
				</p>
			</template>
		</template>

		<!-- modal vínculo persona + grupos -->
		<div
			id="modal-vinculo"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardarVinculo()">
					<div class="modal-header">
						<div>
							<p class="vr-eyebrow mb-1">Vínculos</p>
							<h2 class="modal-title fs-5">
								Vincular {{ vinculando?.email }}
							</h2>
						</div>
						<button
							type="button"
							class="btn-close"
							data-bs-dismiss="modal"
							aria-label="Cerrar"
						></button>
					</div>
					<div class="modal-body">
						<div class="mb-3">
							<label for="vinculo-persona" class="form-label">
								Anciano o ministerial
							</label>
							<select
								id="vinculo-persona"
								class="form-select"
								v-model="vinculo.personaId"
							>
								<option value="">Sin persona vinculada</option>
								<optgroup label="Ancianos">
									<option
										v-for="persona in personasDe('ancianos')"
										:key="persona.id"
										:value="persona.id"
										:disabled="
											Boolean(ocupanteDe(persona.id, vinculando?.id))
										"
									>
										{{ persona.nombre }}
									</option>
								</optgroup>
								<optgroup label="Ministeriales">
									<option
										v-for="persona in personasDe('ministeriales')"
										:key="persona.id"
										:value="persona.id"
										:disabled="
											Boolean(ocupanteDe(persona.id, vinculando?.id))
										"
									>
										{{ persona.nombre }}
									</option>
								</optgroup>
							</select>
							<div class="form-text">
								Relación de una sola cuenta por persona.
							</div>
						</div>
						<div>
							<label class="form-label d-block">Grupos donde sirve</label>
							<div class="d-flex flex-wrap gap-3">
								<span
									v-if="gruposDisponibles.length === 0"
									class="text-secondary small"
								>
									Todavía no hay grupos.
								</span>
								<div
									v-for="grupo in gruposDisponibles"
									:key="grupo.id"
									class="form-check"
								>
									<input
										class="form-check-input"
										type="checkbox"
										:id="`vinculo-grupo-${grupo.id}`"
										:value="Number(grupo.numero)"
										v-model="vinculo.grupos"
									/>
									<label
										class="form-check-label"
										:for="`vinculo-grupo-${grupo.id}`"
									>
										Grupo {{ grupo.numero }}
									</label>
								</div>
							</div>
							<div class="form-text">
								Puede pertenecer a varios grupos a la vez.
							</div>
						</div>
					</div>
					<div class="modal-footer">
						<button
							type="button"
							class="btn btn-secondary"
							data-bs-dismiss="modal"
						>
							Cancelar
						</button>
						<button type="submit" class="btn btn-primary" :disabled="guardandoVinculo">
							{{ guardandoVinculo ? 'Guardando…' : 'Guardar vínculo' }}
						</button>
					</div>
				</form>
			</div>
		</div>
	</div>
</template>

<style scoped>
.vr-list-toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem;
	margin-bottom: 1rem;
}

.vr-search-inline {
	display: flex;
	align-items: center;
	gap: 0.5rem;
	width: min(100%, 22rem);
	padding: 0.5rem 0.75rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-sm);
	background: var(--vr-surface);
	color: var(--vr-muted);
}

.vr-search-inline:focus-within {
	border-color: var(--vr-accent);
	box-shadow: var(--vr-ring);
}

.vr-search-inline input {
	flex: 1;
	min-width: 0;
	border: 0;
	outline: 0;
	background: transparent;
	color: var(--vr-text);
	font-size: 0.9rem;
}

.min-w-0 {
	min-width: 0;
}
</style>

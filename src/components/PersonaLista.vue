<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { Modal } from 'bootstrap'
import {
	user,
	esAdmin,
	listarUsuarios,
	buscarDocumentos,
	guardarActualizarDocumento,
	actualizarDocumento,
	eliminarDocumento,
} from '@db'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'
import { PageHeader, EmptyState, AgendaNav, Icon } from '@components'

const props = defineProps({
	tipo: { type: String, required: true },
	titulo: { type: String, required: true },
	descripcion: { type: String, default: '' },
	icono: { type: String, default: 'user' },
	singular: { type: String, default: 'persona' },
})

const personas = ref([])
const cargando = ref(true)
const busqueda = ref('')
const guardando = ref(false)
const nuevo = ref({ nombre: '', telefono: '' })
const enEdicion = ref({ id: '', nombre: '', telefono: '' })
// correo de la cuenta vinculada (solo los administradores pueden leerlo)
const cuentas = ref({})

const filtradas = computed(() => {
	const q = busqueda.value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.trim()
	if (!q) return personas.value
	return personas.value.filter((persona) =>
		String(persona.nombre || '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.includes(q)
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

function modalNuevo() {
	return Modal.getOrCreateInstance(
		document.getElementById(`persona-nueva-${props.tipo}`)
	)
}

function modalEditar() {
	return Modal.getOrCreateInstance(
		document.getElementById(`persona-editar-${props.tipo}`)
	)
}

async function cargarCuentas() {
	if (!esAdmin.value) return
	try {
		const lista = (await listarUsuarios()) || []
		const mapa = {}
		lista.forEach((cuenta) => {
			mapa[cuenta.uid || cuenta.id] = cuenta.email
		})
		cuentas.value = mapa
	} catch (error) {
		console.error(error)
	}
}

async function cargar() {
	cargando.value = true
	try {
		const lista = await buscarDocumentos(props.tipo)
		personas.value = (lista || []).sort((a, b) =>
			String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
		)
		await cargarCuentas()
	} catch (error) {
		console.error(error)
		notificar(
			'No se pudo cargar la lista 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

function abrirNuevo() {
	nuevo.value = { nombre: '', telefono: '' }
	modalNuevo().show()
}

async function guardarNueva() {
	const nombre = nuevo.value.nombre.trim()
	if (!nombre || guardando.value) return
	guardando.value = true
	try {
		await guardarActualizarDocumento(props.tipo, {
			nombre,
			telefono: nuevo.value.telefono.trim(),
		})
		modalNuevo().hide()
		notificar(
			`${props.singular === 'anciano' ? 'Anciano' : 'Ministerial'} agregado ✔`,
			`${nombre} ya aparece en la lista.`
		)
		await cargar()
	} catch (error) {
		console.error(error)
		notificar('No se pudo guardar 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		guardando.value = false
	}
}

function abrirEditar(persona) {
	enEdicion.value = {
		id: persona.id,
		nombre: persona.nombre || '',
		telefono: persona.telefono || '',
	}
	modalEditar().show()
}

async function guardarEdicion() {
	const nombre = enEdicion.value.nombre.trim()
	if (!nombre) return
	try {
		await actualizarDocumento(props.tipo, enEdicion.value.id, {
			nombre,
			telefono: enEdicion.value.telefono.trim(),
		})
		modalEditar().hide()
		notificar('Datos actualizados ✔', `${nombre} se guardó correctamente.`)
		await cargar()
	} catch (error) {
		console.error(error)
		notificar('No se pudo guardar 🚫', 'Inténtalo de nuevo.', true)
	}
}

async function eliminar(persona) {
	const confirmado = await confirmar({
		titulo: `Eliminar ${props.singular}`,
		mensaje: `¿Seguro que quieres eliminar a ${persona.nombre}? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await eliminarDocumento(props.tipo, persona.id)
		notificar(
			`${props.singular === 'anciano' ? 'Anciano' : 'Ministerial'} eliminado 🗑`,
			`${persona.nombre} ya no aparece en la lista.`
		)
		await cargar()
	} catch (error) {
		console.error(error)
		notificar('No se pudo eliminar 🚫', 'Inténtalo de nuevo.', true)
	}
}

onMounted(cargar)
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Agenda"
			:titulo="titulo"
			:descripcion="descripcion"
		>
			<span class="vr-chip">
				<Icon :nombre="icono" :tamano="14" />
				{{ personas.length }} {{ personas.length === 1 ? 'persona' : 'personas' }}
			</span>
			<button
				v-if="user?.uid"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Agregar {{ singular }}
			</button>
		</PageHeader>

		<AgendaNav />

		<div class="vr-list-toolbar">
			<div class="vr-search-inline">
				<Icon nombre="search" :tamano="17" />
				<input
					v-model="busqueda"
					type="search"
					placeholder="Buscar por nombre…"
					aria-label="Buscar personas"
				/>
			</div>
			<span v-if="busqueda" class="text-secondary small">
				{{ filtradas.length }} de {{ personas.length }}
			</span>
		</div>

		<div v-if="cargando" class="vr-people-grid">
			<div v-for="n in 6" :key="n" class="vr-panel">
				<div class="d-flex align-items-center gap-3">
					<div class="vr-skeleton" style="width: 3.1rem; height: 3.1rem; border-radius: 999px"></div>
					<div class="flex-grow-1">
						<div class="vr-skeleton mb-2" style="height: 0.95rem; width: 65%"></div>
						<div class="vr-skeleton" style="height: 0.7rem; width: 40%"></div>
					</div>
				</div>
			</div>
		</div>

		<EmptyState
			v-else-if="personas.length === 0"
			:icono="icono"
			:titulo="`Todavía no hay ${titulo.toLowerCase()} registrados`"
			mensaje="Cuando se agregue una persona, aparecerá aquí con el acceso a su agenda."
		>
			<button
				v-if="user?.uid"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Agregar {{ singular }}
			</button>
		</EmptyState>

		<EmptyState
			v-else-if="filtradas.length === 0"
			icono="search"
			titulo="Sin coincidencias"
			:mensaje="`No encontramos a nadie con “${busqueda}”.`"
		>
			<button type="button" class="btn btn-light btn-sm" @click="busqueda = ''">
				Limpiar búsqueda
			</button>
		</EmptyState>

		<div v-else class="vr-people-grid">
			<article
				v-for="persona in filtradas"
				:key="persona.id"
				class="vr-person-card"
			>
				<RouterLink
					:to="`/agenda/${tipo}/${persona.id}`"
					class="vr-person-main"
				>
					<span class="vr-avatar vr-avatar-lg">{{ iniciales(persona.nombre) }}</span>
					<span class="vr-person-text">
						<span class="vr-person-name">{{ persona.nombre }}</span>
						<span class="vr-person-meta">
							{{ singular.charAt(0).toUpperCase() + singular.slice(1) }} ·
							Ver agenda
						</span>
						<span v-if="persona.telefono" class="vr-person-phone">
							<Icon nombre="phone" :tamano="12" />
							{{ persona.telefono }}
						</span>
						<span
							v-if="persona.usuarioUid"
							class="vr-person-phone"
							:title="
								cuentas[persona.usuarioUid]
									? `Cuenta: ${cuentas[persona.usuarioUid]}`
									: 'Tiene cuenta en la aplicación'
							"
						>
							<Icon nombre="mail" :tamano="12" />
							{{
								cuentas[persona.usuarioUid] || 'Con cuenta en la aplicación'
							}}
						</span>
					</span>
					<Icon nombre="chevron-right" :tamano="18" class="vr-person-arrow" />
				</RouterLink>

				<div v-if="user?.uid" class="vr-person-actions">
					<button
						type="button"
						class="vr-icon-btn"
						:aria-label="`Editar a ${persona.nombre}`"
						title="Editar"
						@click="abrirEditar(persona)"
					>
						<Icon nombre="edit" :tamano="15" />
					</button>
					<button
						type="button"
						class="vr-icon-btn text-danger"
						:aria-label="`Eliminar a ${persona.nombre}`"
						title="Eliminar"
						@click="eliminar(persona)"
					>
						<Icon nombre="trash" :tamano="15" />
					</button>
				</div>
			</article>
		</div>

		<!-- modal nueva persona -->
		<div
			:id="`persona-nueva-${tipo}`"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardarNueva()">
					<div class="modal-header">
						<h2 class="modal-title fs-5">
							Agregar {{ singular }}
						</h2>
						<button
							type="button"
							class="btn-close"
							data-bs-dismiss="modal"
							aria-label="Cerrar"
						></button>
					</div>
					<div class="modal-body">
						<label :for="`nueva-${tipo}-nombre`" class="form-label">
							Nombre completo
						</label>
						<input
							:id="`nueva-${tipo}-nombre`"
							v-model="nuevo.nombre"
							type="text"
							class="form-control"
							placeholder="Nombre y apellido"
							required
						/>
						<div class="mt-3">
							<label :for="`nueva-${tipo}-telefono`" class="form-label">
								Teléfono (WhatsApp)
							</label>
							<input
								:id="`nueva-${tipo}-telefono`"
								v-model="nuevo.telefono"
								type="tel"
								class="form-control"
								placeholder="Ej: 320 123 4567"
							/>
							<div class="form-text">
								Opcional; sirve para enviarle avisos por WhatsApp
								desde su agenda.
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
						<button
							type="submit"
							class="btn btn-primary"
							:disabled="guardando || nuevo.nombre.trim() === ''"
						>
							{{ guardando ? 'Guardando…' : 'Guardar' }}
						</button>
					</div>
				</form>
			</div>
		</div>

		<!-- modal editar persona -->
		<div
			:id="`persona-editar-${tipo}`"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardarEdicion()">
					<div class="modal-header">
						<h2 class="modal-title fs-5">Editar {{ singular }}</h2>
						<button
							type="button"
							class="btn-close"
							data-bs-dismiss="modal"
							aria-label="Cerrar"
						></button>
					</div>
					<div class="modal-body">
						<label :for="`editar-${tipo}-nombre`" class="form-label">
							Nombre completo
						</label>
						<input
							:id="`editar-${tipo}-nombre`"
							v-model="enEdicion.nombre"
							type="text"
							class="form-control"
							required
						/>
						<div class="mt-3">
							<label :for="`editar-${tipo}-telefono`" class="form-label">
								Teléfono (WhatsApp)
							</label>
							<input
								:id="`editar-${tipo}-telefono`"
								v-model="enEdicion.telefono"
								type="tel"
								class="form-control"
								placeholder="Ej: 320 123 4567"
							/>
							<div class="form-text">
								Opcional; sirve para enviarle avisos por WhatsApp
								desde su agenda.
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
						<button
							type="submit"
							class="btn btn-primary"
							:disabled="enEdicion.nombre.trim() === ''"
						>
							Guardar cambios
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
	margin-bottom: 1.25rem;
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

.vr-people-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
	gap: 0.8rem;
}

.vr-person-card {
	display: flex;
	align-items: center;
	gap: 0.5rem;
	padding: 0.55rem 0.65rem 0.55rem 0.9rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
	transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.vr-person-card:hover {
	border-color: var(--vr-border-strong);
	box-shadow: var(--vr-shadow);
}

.vr-person-main {
	display: flex;
	flex: 1;
	align-items: center;
	gap: 0.8rem;
	min-width: 0;
	padding-block: 0.2rem;
	color: var(--vr-text);
	text-decoration: none;
}

.vr-person-main:hover {
	color: var(--vr-text);
}

.vr-person-text {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

.vr-person-name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 0.94rem;
	font-weight: 600;
}

.vr-person-meta {
	margin-top: 0.12rem;
	color: var(--vr-muted);
	font-size: 0.77rem;
}

.vr-person-phone {
	display: inline-flex;
	align-items: center;
	gap: 0.3rem;
	margin-top: 0.12rem;
	color: var(--vr-muted-2);
	font-size: 0.75rem;
}

.vr-person-arrow {
	flex: 0 0 auto;
	margin-left: auto;
	color: var(--vr-muted-2);
}

.vr-person-card:hover .vr-person-arrow {
	color: var(--vr-accent);
}

.vr-person-actions {
	display: flex;
	gap: 0.25rem;
}

.vr-person-actions .vr-icon-btn {
	width: 2rem;
	height: 2rem;
	border-color: transparent;
	background: transparent;
	color: var(--vr-muted);
}

.vr-person-actions .vr-icon-btn:hover {
	border-color: var(--vr-border);
	background: var(--vr-surface-2);
	color: var(--vr-text);
}

.vr-person-actions .text-danger:hover {
	color: #dc3545 !important;
}
</style>

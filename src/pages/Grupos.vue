<script setup>
import { ref, computed, onMounted } from 'vue'
import { Modal } from 'bootstrap'
import {
	user,
	esAdmin,
	listarUsuarios,
	buscarDocumentos,
	guardarActualizarDocumento,
} from '@db'
import { CardGrup, PageHeader, EmptyState, Icon } from '@components'
import { notificar } from '@/assets/js/avisos.js'

const grupos = ref([])
const cuentas = ref([])
const cargando = ref(true)
const guardando = ref(false)
const busqueda = ref('')
const nuevoGrupo = ref({ responsable: '', numero: '', responsableUid: '' })

const cuentasActivas = computed(() => cuentas.value.filter((cuenta) => cuenta.activo))

const filtrados = computed(() => {
	const q = busqueda.value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.trim()
	if (!q) return grupos.value
	return grupos.value.filter(
		(grupo) =>
			String(grupo.numero || '').includes(q) ||
			String(grupo.responsable || '')
				.normalize('NFD')
				.replace(/[\u0300-\u036f]/g, '')
				.toLowerCase()
				.includes(q)
	)
})

function modal() {
	return Modal.getOrCreateInstance(document.getElementById('modal-grupo'))
}

async function buscarGrupos() {
	cargando.value = true
	try {
		const documentos = await buscarDocumentos('grupos')
		grupos.value = (documentos || []).sort((a, b) =>
			Number(a.numero) > Number(b.numero)
				? 1
				: Number(a.numero) < Number(b.numero)
					? -1
					: 0
		)
	} catch (error) {
		console.error(error)
		notificar(
			'No se pudieron cargar los grupos 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

function abrirNuevo() {
	nuevoGrupo.value = { responsable: '', numero: '', responsableUid: '' }
	modal().show()
}

// el responsable con cuenta permite que ese usuario reciba el informe
// del mes como pendiente y pueda editarlo (solo el admin ve las cuentas)
function alElegirResponsable() {
	const elegido = cuentas.value.find(
		(cuenta) => cuenta.id === nuevoGrupo.value.responsableUid
	)
	if (elegido) nuevoGrupo.value.responsable = elegido.nombre
}

async function cargarCuentas() {
	if (!esAdmin.value) return
	try {
		cuentas.value = (await listarUsuarios()) || []
	} catch (error) {
		console.error(error)
	}
}

async function guardarNuevoGrupo() {
	if (guardando.value) return
	const responsable = nuevoGrupo.value.responsable.trim()
	const numero = Number(nuevoGrupo.value.numero)
	if (!responsable || !numero) return

	guardando.value = true
	try {
		await guardarActualizarDocumento('grupos', {
			responsable,
			numero,
			responsableUid: nuevoGrupo.value.responsableUid || null,
		})
		modal().hide()
		notificar('Grupo agregado ✔', `El grupo ${numero} ya aparece en la lista.`)
		await buscarGrupos()
	} catch (error) {
		console.error(error)
		notificar('No se pudo guardar 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		guardando.value = false
	}
}

async function recargarGrupos() {
	await buscarGrupos()
}

onMounted(() => {
	buscarGrupos()
	cargarCuentas()
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Predicación"
			titulo="Grupos"
			descripcion="Consulta los grupos de la congregación, sus responsables y los publicadores de cada uno."
		>
			<span class="vr-chip">
				<Icon nombre="users" :tamano="14" />
				{{ grupos.length }} {{ grupos.length === 1 ? 'grupo' : 'grupos' }}
			</span>
			<button
				v-if="user?.uid"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Agregar grupo
			</button>
		</PageHeader>

		<div class="vr-list-toolbar">
			<div class="vr-search-inline">
				<Icon nombre="search" :tamano="17" />
				<input
					v-model="busqueda"
					type="search"
					placeholder="Buscar por número o responsable…"
					aria-label="Buscar grupos"
				/>
			</div>
			<span v-if="busqueda" class="text-secondary small">
				{{ filtrados.length }} de {{ grupos.length }}
			</span>
		</div>

		<div v-if="cargando" class="vr-groups-grid">
			<div v-for="n in 6" :key="n" class="vr-panel">
				<div class="vr-skeleton mb-3" style="height: 1.2rem; width: 30%"></div>
				<div class="vr-skeleton mb-2" style="height: 0.7rem; width: 40%"></div>
				<div class="vr-skeleton" style="height: 1.1rem; width: 70%"></div>
			</div>
		</div>

		<EmptyState
			v-else-if="grupos.length === 0"
			icono="users"
			titulo="Todavía no hay grupos"
			mensaje="Cuando se agregue el primer grupo, aparecerá aquí con su responsable y su listado."
		>
			<button
				v-if="user?.uid"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Agregar grupo
			</button>
		</EmptyState>

		<EmptyState
			v-else-if="filtrados.length === 0"
			icono="search"
			titulo="Sin coincidencias"
			:mensaje="`No encontramos grupos con “${busqueda}”.`"
		>
			<button type="button" class="btn btn-light btn-sm" @click="busqueda = ''">
				Limpiar búsqueda
			</button>
		</EmptyState>

		<div v-else class="vr-groups-grid">
			<CardGrup
				v-for="grupo in filtrados"
				:key="grupo.id"
				:numero="grupo.numero"
				:responsable="grupo.responsable"
				:id="grupo.id"
				@eliminarGrupo="recargarGrupos()"
			/>
		</div>

		<!-- modal nuevo grupo -->
		<div
			id="modal-grupo"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardarNuevoGrupo()">
					<div class="modal-header">
						<div>
							<p class="vr-eyebrow mb-1">Nuevo</p>
							<h2 class="modal-title fs-5">Agregar grupo</h2>
						</div>
						<button
							type="button"
							class="btn-close"
							data-bs-dismiss="modal"
							aria-label="Cerrar"
						></button>
					</div>
					<div class="modal-body">
						<div class="row g-3">
							<div class="col-12 col-sm-5">
								<label for="grupo-numero" class="form-label">Número</label>
								<input
									id="grupo-numero"
									v-model="nuevoGrupo.numero"
									type="number"
									min="1"
									class="form-control"
									placeholder="1"
									required
								/>
							</div>
							<div class="col-12 col-sm-7">
								<label for="grupo-responsable" class="form-label">
									Responsable
								</label>
								<input
									id="grupo-responsable"
									v-model="nuevoGrupo.responsable"
									type="text"
									class="form-control"
									placeholder="Nombre del responsable"
									required
								/>
							</div>
							<div v-if="esAdmin" class="col-12">
								<label for="grupo-responsable-cuenta" class="form-label">
									Responsable con cuenta (opcional)
								</label>
								<select
									id="grupo-responsable-cuenta"
									class="form-select"
									v-model="nuevoGrupo.responsableUid"
									@change="alElegirResponsable()"
								>
									<option value="">Ninguno / solo nombre</option>
									<option
										v-for="cuenta in cuentasActivas"
										:key="cuenta.id"
										:value="cuenta.id"
									>
										{{ cuenta.nombre }} ({{ cuenta.email }})
									</option>
								</select>
								<div class="form-text">
									Ese usuario recibirá el informe de cada mes como pendiente y
									podrá llenarlo.
								</div>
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
							:disabled="
								guardando ||
								nuevoGrupo.responsable.trim() === '' ||
								!nuevoGrupo.numero
							"
						>
							{{ guardando ? 'Guardando…' : 'Agregar grupo' }}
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
	width: min(100%, 24rem);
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

.vr-groups-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
	gap: 0.9rem;
}
</style>

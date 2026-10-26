<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import {
	collection,
	doc,
	query,
	where,
	getDoc,
	getDocs,
	addDoc,
	deleteDoc,
	updateDoc,
	serverTimestamp,
} from 'firebase/firestore'
import { user, db, puedeEditarAgenda } from '@db'
import { Loading } from '@components'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'

const route = useRoute()

const TIPOS = ['ancianos', 'ministeriales']
const DIAS = [
	'Domingo',
	'Lunes',
	'Martes',
	'Miércoles',
	'Jueves',
	'Viernes',
	'Sábado',
]

const persona = ref(null)
const asignaciones = ref([])
const cargando = ref(true)
const noExiste = ref(false)
const guardando = ref(false)

const nueva = ref({ fecha: '', congregacion: '', comentario: '' })
const editandoId = ref(null)
const enEdicion = ref({ fecha: '', congregacion: '', comentario: '' })

const tipo = computed(() =>
	TIPOS.includes(route.params.tipo) ? route.params.tipo : null
)

const tituloTipo = computed(() =>
	tipo.value === 'ministeriales' ? 'Ministeriales' : 'Ancianos'
)

const volver = computed(() =>
	tipo.value === 'ministeriales'
		? '/agenda/ministeriales'
		: '/agenda/ancianos'
)

// fecha de hoy en formato local AAAA-MM-DD (sin desfase por huso horario)
function hoyISO() {
	const hoy = new Date()
	const mes = String(hoy.getMonth() + 1).padStart(2, '0')
	const dia = String(hoy.getDate()).padStart(2, '0')
	return `${hoy.getFullYear()}-${mes}-${dia}`
}

// "Sábado 25-10-2026"
function fechaLarga(iso) {
	if (!iso) return '—'
	const partes = String(iso).split('-').map(Number)
	if (partes.length !== 3 || partes.some((p) => Number.isNaN(p))) return iso
	const [anio, mes, dia] = partes
	const fecha = new Date(anio, mes - 1, dia)
	if (
		fecha.getFullYear() !== anio ||
		fecha.getMonth() !== mes - 1 ||
		fecha.getDate() !== dia
	) {
		return iso
	}
	return `${DIAS[fecha.getDay()]} ${String(dia).padStart(2, '0')}-${String(
		mes
	).padStart(2, '0')}-${anio}`
}

// las fechas anteriores a hoy se muestran subrayadas
function pasada(iso) {
	return Boolean(iso) && iso < hoyISO()
}

async function cargarAsignaciones() {
	const consulta = query(
		collection(db, 'asignaciones'),
		where('tipo', '==', tipo.value),
		where('personaId', '==', persona.value.id)
	)
	const snapshot = await getDocs(consulta)
	const lista = []
	snapshot.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	// orden cronológico ascendente
	lista.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))
	asignaciones.value = lista
}

async function cargarPersona() {
	cargando.value = true
	noExiste.value = false
	persona.value = null
	asignaciones.value = []

	try {
		if (!tipo.value) {
			noExiste.value = true
			return
		}

		const snapshot = await getDoc(doc(db, tipo.value, route.params.id))

		if (!snapshot.exists()) {
			noExiste.value = true
			return
		}

		persona.value = { id: snapshot.id, ...snapshot.data() }
		await cargarAsignaciones()
	} catch (error) {
		console.error(error)
		noExiste.value = true
		notificar(
			'No se pudo cargar la agenda 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

async function guardarAsignacion() {
	if (guardando.value) return
	const fecha = nueva.value.fecha
	const congregacion = nueva.value.congregacion.trim()
	if (!fecha || !congregacion) return

	guardando.value = true
	try {
		await addDoc(collection(db, 'asignaciones'), {
			tipo: tipo.value,
			personaId: persona.value.id,
			fecha,
			congregacion,
			comentario: nueva.value.comentario.trim(),
			creadoEn: serverTimestamp(),
			creadoPor: user.value?.uid || null,
		})
		notificar(
			'Asignación guardada ✔',
			`${fechaLarga(fecha)} — ${congregacion}`
		)
		nueva.value = { fecha: '', congregacion: '', comentario: '' }
		await cargarAsignaciones()
	} catch (error) {
		console.error(error)
		notificar('No se pudo guardar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	} finally {
		guardando.value = false
	}
}

function editarAsignacion(asignacion) {
	editandoId.value = asignacion.id
	enEdicion.value = {
		fecha: asignacion.fecha || '',
		congregacion: asignacion.congregacion || '',
		comentario: asignacion.comentario || '',
	}
}

function cancelarEdicion() {
	editandoId.value = null
}

async function guardarEdicion(id) {
	const fecha = enEdicion.value.fecha
	const congregacion = enEdicion.value.congregacion.trim()
	if (!fecha || !congregacion) return

	try {
		await updateDoc(doc(db, 'asignaciones', id), {
			fecha,
			congregacion,
			comentario: enEdicion.value.comentario.trim(),
		})
		notificar('Asignación actualizada ✔', `${fechaLarga(fecha)} — ${congregacion}`)
		editandoId.value = null
		await cargarAsignaciones()
	} catch (error) {
		console.error(error)
		notificar('No se pudo guardar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

async function eliminarAsignacion(asignacion) {
	const confirmado = await confirmar({
		titulo: 'Eliminar asignación',
		mensaje: `¿Seguro que quieres eliminar la asignación del ${fechaLarga(
			asignacion.fecha
		)} a "${asignacion.congregacion}"? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await deleteDoc(doc(db, 'asignaciones', asignacion.id))
		notificar(
			'Asignación eliminada 🗑',
			'La asignación fue borrada de la agenda.',
			'eliminar'
		)
		await cargarAsignaciones()
	} catch (error) {
		console.error(error)
		notificar('No se pudo eliminar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

watch(
	() => [route.params.tipo, route.params.id],
	() => cargarPersona()
)

onMounted(() => {
	cargarPersona()
})
</script>

<template>
	<section class="container pb-5">
		<div class="pt-4 pb-3 border-bottom d-flex flex-wrap gap-2 justify-content-between align-items-center">
			<div class="d-flex align-items-center gap-2 flex-wrap">
				<RouterLink :to="volver" class="btn btn-sm btn-outline-secondary">
					← {{ tituloTipo }}
				</RouterLink>
				<h2 class="m-0">
					Agenda de
					<span v-if="persona">{{ persona.nombre }}</span>
					<span v-else-if="!cargando && !noExiste">…</span>
				</h2>
			</div>
			<span v-if="persona" class="badge text-bg-primary">{{ tituloTipo }}</span>
		</div>

		<div v-if="cargando" class="d-flex justify-content-center py-5">
			<Loading />
		</div>

		<!-- persona inexistente -->
		<div v-else-if="noExiste" class="text-center py-5">
			<h3>No encontramos esta agenda 🤔</h3>
			<p class="text-muted">
				La persona o el enlace no existen; puede que hayan sido eliminados.
			</p>
			<RouterLink :to="volver" class="btn btn-primary">
				Volver a {{ tituloTipo }}
			</RouterLink>
		</div>

		<template v-else>
			<!-- formulario nueva asignación -->
			<form
				v-if="puedeEditarAgenda"
				class="card mt-4"
				@submit.prevent="guardarAsignacion()"
			>
				<div class="card-header">Nueva asignación</div>
				<div class="card-body">
					<div class="row g-3">
						<div class="col-12 col-md-4">
							<label class="form-label" for="asignacion-fecha">Fecha</label>
							<input
								id="asignacion-fecha"
								type="date"
								class="form-control"
								required
								v-model="nueva.fecha"
								v-calendario
							/>
						</div>
						<div class="col-12 col-md-8">
							<label class="form-label" for="asignacion-congregacion">
								Congregación
							</label>
							<input
								id="asignacion-congregacion"
								type="text"
								class="form-control"
								placeholder="Nombre de la congregación"
								required
								v-model="nueva.congregacion"
							/>
						</div>
						<div class="col-12">
							<label class="form-label" for="asignacion-comentario">
								Comentario
							</label>
							<textarea
								id="asignacion-comentario"
								class="form-control"
								rows="3"
								placeholder="Observaciones, horario, detalles…"
								v-model="nueva.comentario"
							></textarea>
						</div>
					</div>
					<div class="mt-3">
						<button
							type="submit"
							class="btn btn-primary"
							:disabled="
								guardando || nueva.fecha == '' || nueva.congregacion.trim() == ''
							"
						>
							<span
								v-if="guardando"
								class="spinner-border spinner-border-sm me-1"
								aria-hidden="true"
							></span>
							{{ guardando ? 'Guardando…' : 'Guardar asignación' }}
						</button>
					</div>
				</div>
			</form>

			<!-- lista de asignaciones -->
			<div class="mt-4">
				<div v-if="asignaciones.length == 0" class="text-center text-muted py-4">
					Todavía no hay asignaciones en esta agenda.
				</div>

				<div
					v-for="asignacion in asignaciones"
					:key="asignacion.id"
					class="card mb-3"
					:class="{ 'border-secondary-subtle': pasada(asignacion.fecha) }"
				>
				<!-- edición en línea -->
					<div v-if="editandoId == asignacion.id" class="card-body">
						<div class="row g-3">
							<div class="col-12 col-md-4">
								<label class="form-label" for="editar-fecha">Fecha</label>
								<input
									id="editar-fecha"
									type="date"
									class="form-control"
									v-model="enEdicion.fecha"
									v-calendario
								/>
							</div>
							<div class="col-12 col-md-8">
								<label class="form-label" for="editar-congregacion">
									Congregación
								</label>
								<input
									id="editar-congregacion"
									type="text"
									class="form-control"
									v-model="enEdicion.congregacion"
								/>
							</div>
							<div class="col-12">
								<label class="form-label" for="editar-comentario">
									Comentario
								</label>
								<textarea
									id="editar-comentario"
									class="form-control"
									rows="2"
									v-model="enEdicion.comentario"
								></textarea>
							</div>
						</div>
						<div class="d-flex gap-2 mt-3">
							<button
								type="button"
								class="btn btn-primary btn-sm"
								:disabled="enEdicion.fecha == '' || enEdicion.congregacion.trim() == ''"
								@click="guardarEdicion(asignacion.id)"
							>
								Guardar
							</button>
							<button
								type="button"
								class="btn btn-secondary btn-sm"
								@click="cancelarEdicion()"
							>
								Cancelar
							</button>
						</div>
					</div>

					<!-- vista de lectura -->
					<div v-else class="card-body d-flex justify-content-between gap-3">
						<div>
							<h5
								class="mb-1"
								:class="{ 'fecha-pasada': pasada(asignacion.fecha) }"
							>
								{{ fechaLarga(asignacion.fecha) }}
								<span class="fw-normal">— {{ asignacion.congregacion }}</span>
							</h5>
							<p
								v-if="asignacion.comentario"
								class="mb-0 text-muted"
								:class="{ 'fecha-pasada': pasada(asignacion.fecha) }"
								style="white-space: pre-wrap"
							>
								{{ asignacion.comentario }}
							</p>
							<span
								v-if="pasada(asignacion.fecha)"
								class="badge text-bg-light border mt-2 d-inline-block"
							>
								Presentada
							</span>
						</div>
						<div v-if="puedeEditarAgenda" class="d-flex gap-2 align-items-start">
							<button
								type="button"
								class="btn btn-sm btn-outline-secondary"
								title="Editar"
								@click="editarAsignacion(asignacion)"
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="16"
									height="16"
									fill="currentColor"
									class="bi bi-pencil-square"
									viewBox="0 0 16 16"
								>
									<path
										d="M15.502 1.94a.5.5 0 0 1 0 .706L14.459 3.69l-2-2L13.502.646a.5.5 0 0 1 .707 0l1.293 1.293zm-1.75 2.456-2-2L4.939 9.21a.5.5 0 0 0-.121.196l-.805 2.414a.25.25 0 0 0 .316.316l2.414-.805a.5.5 0 0 0 .196-.12l6.813-6.814z"
									/>
									<path
										fill-rule="evenodd"
										d="M1 13.5A1.5 1.5 0 0 0 2.5 15h11a1.5 1.5 0 0 0 1.5-1.5v-6a.5.5 0 0 0-1 0v6a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5H9a.5.5 0 0 0 0-1H2.5A1.5 1.5 0 0 0 1 2.5v11z"
									/>
								</svg>
							</button>
							<button
								type="button"
								class="btn btn-sm btn-outline-danger"
								title="Eliminar"
								@click="eliminarAsignacion(asignacion)"
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="16"
									height="16"
									fill="currentColor"
									class="bi bi-trash"
									viewBox="0 0 16 16"
								>
									<path
										d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5Zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5Zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6Z"
									/>
									<path
										d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1ZM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118ZM2.5 3h11V2h-11v1Z"
									/>
								</svg>
							</button>
						</div>
					</div>
				</div>
			</div>

			<p
				v-if="asignaciones.length > 0"
				class="text-muted small mt-3 d-flex align-items-center gap-1"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="14"
					height="14"
					fill="currentColor"
					class="bi bi-info-circle"
					viewBox="0 0 16 16"
				>
					<path
						d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z"
					/>
					<path
						d="m8.93 6.588-2.29.287-.082.38.43.083c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.126-.414.18-.861.18-.345 0-.464-.119-.584-.315L8.93 6.588zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0z"
					/>
				</svg>
				Las asignaciones con fecha pasada aparecen subrayadas.
			</p>
		</template>
	</section>
</template>

<style scoped>
/* las fechas anteriores a hoy se muestran subrayadas */
.fecha-pasada {
	text-decoration:line-through;
	text-underline-offset: 3px;
}
</style>

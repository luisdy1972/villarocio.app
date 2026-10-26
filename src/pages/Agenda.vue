<script setup>
import { ref, onMounted } from 'vue'
import {
	collection,
	doc,
	getDocs,
	addDoc,
	updateDoc,
	deleteDoc,
	serverTimestamp,
} from 'firebase/firestore'
import { db, puedeEditarAgenda } from '@db'
import { Loading } from '@components'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'

const DIAS = [
	'Domingo',
	'Lunes',
	'Martes',
	'Miércoles',
	'Jueves',
	'Viernes',
	'Sábado',
]

const conferenciantes = ref([])
const cargando = ref(true)
const guardando = ref(false)

const nueva = ref({ fecha: '', nombre: '', comentario: '' })
const editandoId = ref(null)
const enEdicion = ref({ fecha: '', nombre: '', comentario: '' })

// fecha de hoy en formato local AAAA-MM-DD (sin desfase por huso horario)
function hoyISO() {
	const hoy = new Date()
	const mes = String(hoy.getMonth() + 1).padStart(2, '0')
	const dia = String(hoy.getDate()).padStart(2, '0')
	return `${hoy.getFullYear()}-${mes}-${dia}`
}

// "Sábado 31-10-2026"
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

async function cargarConferenciantes() {
	cargando.value = true
	try {
		const snapshot = await getDocs(collection(db, 'conferenciantes'))
		const lista = []
		snapshot.forEach((documento) => {
			lista.push({ id: documento.id, ...documento.data() })
		})
		// orden cronológico ascendente
		lista.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))
		conferenciantes.value = lista
	} catch (error) {
		console.error(error)
		notificar(
			'No se pudo cargar la agenda 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

async function guardarConferenciante() {
	if (guardando.value) return
	const fecha = nueva.value.fecha
	const nombre = nueva.value.nombre.trim()
	if (!fecha || !nombre) return

	guardando.value = true
	try {
		await addDoc(collection(db, 'conferenciantes'), {
			fecha,
			nombre,
			comentario: nueva.value.comentario.trim(),
			creadoEn: serverTimestamp(),
			creadoPor: null,
		})
		notificar('Conferenciante programado ✔', `${fechaLarga(fecha)} — ${nombre}`)
		nueva.value = { fecha: '', nombre: '', comentario: '' }
		await cargarConferenciantes()
	} catch (error) {
		console.error(error)
		notificar('No se pudo programar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	} finally {
		guardando.value = false
	}
}

function editarConferenciante(conferenciante) {
	editandoId.value = conferenciante.id
	enEdicion.value = {
		fecha: conferenciante.fecha || '',
		nombre: conferenciante.nombre || '',
		comentario: conferenciante.comentario || '',
	}
}

function cancelarEdicion() {
	editandoId.value = null
}

async function guardarEdicion(id) {
	const fecha = enEdicion.value.fecha
	const nombre = enEdicion.value.nombre.trim()
	if (!fecha || !nombre) return

	try {
		await updateDoc(doc(db, 'conferenciantes', id), {
			fecha,
			nombre,
			comentario: enEdicion.value.comentario.trim(),
		})
		notificar('Programación actualizada ✔', `${fechaLarga(fecha)} — ${nombre}`)
		editandoId.value = null
		await cargarConferenciantes()
	} catch (error) {
		console.error(error)
		notificar('No se pudo guardar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

async function eliminarConferenciante(conferenciante) {
	const confirmado = await confirmar({
		titulo: 'Eliminar conferenciante',
		mensaje: `¿Seguro que quieres eliminar a ${conferenciante.nombre} del ${fechaLarga(
			conferenciante.fecha
		)}? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await deleteDoc(doc(db, 'conferenciantes', conferenciante.id))
		notificar(
			'Programación eliminada 🗑',
			'El conferenciante se borró de la agenda.',
			'eliminar'
		)
		await cargarConferenciantes()
	} catch (error) {
		console.error(error)
		notificar('No se pudo eliminar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

onMounted(() => {
	cargarConferenciantes()
})
</script>
<template>
	<div class="container">
		<h2 class="pt-4 pb-3 border-bottom" id="calendario">Agenda congregación</h2>

		<!-- programar conferenciantes (solo CORC o administradores) -->
		<form
			v-if="puedeEditarAgenda"
			class="card mt-3"
			@submit.prevent="guardarConferenciante()"
		>
			<div class="card-header">Programar conferenciante</div>
			<div class="card-body">
				<div class="row g-3">
					<div class="col-12 col-md-4">
						<label class="form-label" for="conferencia-fecha">Fecha</label>
						<input
							id="conferencia-fecha"
							type="date"
							class="form-control"
							required
							v-model="nueva.fecha"
							v-calendario
						/>
					</div>
					<div class="col-12 col-md-8">
						<label class="form-label" for="conferencia-nombre">
							Discursante
						</label>
						<input
							id="conferencia-nombre"
							type="text"
							class="form-control"
							placeholder="Nombre del discursante"
							required
							v-model="nueva.nombre"
						/>
					</div>
					<div class="col-12">
						<label class="form-label" for="conferencia-comentario">
							Comentario
						</label>
						<textarea
							id="conferencia-comentario"
							class="form-control"
							rows="3"
							placeholder="Congregación de origen, horario, tema…"
							v-model="nueva.comentario"
						></textarea>
					</div>
				</div>
				<div class="mt-3">
					<button
						type="submit"
						class="btn btn-primary"
						:disabled="guardando || nueva.fecha == '' || nueva.nombre.trim() == ''"
					>
						<span
							v-if="guardando"
							class="spinner-border spinner-border-sm me-1"
							aria-hidden="true"
						></span>
						{{ guardando ? 'Guardando…' : 'Programar' }}
					</button>
				</div>
			</div>
		</form>

		<!-- lista de conferenciantes -->
		<div class="mt-4 mb-5">
			<div v-if="cargando" class="d-flex justify-content-center py-5">
				<Loading />
			</div>

			<div
				v-else-if="conferenciantes.length == 0"
				class="text-center text-muted py-4"
			>
				Todavía no hay conferenciantes programados.
			</div>

			<template v-else>
				<div
					v-for="conferenciante in conferenciantes"
					:key="conferenciante.id"
					class="card mb-3"
					:class="{ 'border-secondary-subtle': pasada(conferenciante.fecha) }"
				>
					<!-- edición en línea -->
					<div v-if="editandoId == conferenciante.id" class="card-body">
						<div class="row g-3">
							<div class="col-12 col-md-4">
								<label class="form-label" for="editar-fecha-conf">
									Fecha
								</label>
								<input
									id="editar-fecha-conf"
									type="date"
									class="form-control"
									v-model="enEdicion.fecha"
									v-calendario
								/>
							</div>
							<div class="col-12 col-md-8">
								<label class="form-label" for="editar-nombre-conf">
									Discursante
								</label>
								<input
									id="editar-nombre-conf"
									type="text"
									class="form-control"
									v-model="enEdicion.nombre"
								/>
							</div>
							<div class="col-12">
								<label class="form-label" for="editar-comentario-conf">
									Comentario
								</label>
								<textarea
									id="editar-comentario-conf"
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
								:disabled="
									enEdicion.fecha == '' || enEdicion.nombre.trim() == ''
								"
								@click="guardarEdicion(conferenciante.id)"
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
								:class="{ 'fecha-pasada': pasada(conferenciante.fecha) }"
							>
								{{ fechaLarga(conferenciante.fecha) }}
								<span class="fw-normal">— {{ conferenciante.nombre }}</span>
							</h5>
							<p
								v-if="conferenciante.comentario"
								class="mb-0 text-muted"
								:class="{ 'fecha-pasada': pasada(conferenciante.fecha) }"
								style="white-space: pre-wrap"
							>
								{{ conferenciante.comentario }}
							</p>
							<span
								v-if="pasada(conferenciante.fecha)"
								class="badge text-bg-light border mt-2 d-inline-block"
							>
								Fecha pasada
							</span>
						</div>
						<div v-if="puedeEditarAgenda" class="d-flex gap-2 align-items-start">
							<button
								type="button"
								class="btn btn-sm btn-outline-secondary"
								title="Editar"
								@click="editarConferenciante(conferenciante)"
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
								@click="eliminarConferenciante(conferenciante)"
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

				<p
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
					Los conferenciantes con fecha pasada aparecen subrayados.
				</p>
			</template>
		</div>
	</div>
	<section class="container mb-5 mt-5 shadow p-5">
		<div class="d-flex justify-content-between">
			<h3 id="asignaciones" class="me-1">Asignaciones</h3>
			<div class="d-flex">
				<router-link to="/agenda/ancianos">
					<button class="btn btn-primary me-2">Ancianos</button>
				</router-link>
				<router-link to="/agenda/ministeriales">
					<button class="btn btn-secondary">Ministeriales</button>
				</router-link>
			</div>
		</div>
		<router-view></router-view>
	</section>
</template>

<style scoped>
/* las fechas anteriores a hoy se muestran subrayadas */
.fecha-pasada {
	text-decoration: line-through;
	text-underline-offset: 3px;
}
</style>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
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
import { Modal } from 'bootstrap'
import { user, db, puedeEditarAgenda, refrescarPendientes } from '@db'
import {
	PageHeader,
	AgendaNav,
	CalendarioAgenda,
	EmptyState,
	Icon,
} from '@components'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'
import { abrirWhatsApp, mensajeAsignacion } from '@/assets/js/whatsapp.js'
import {
	fechaLarga,
	hoyISO,
	partesFecha,
	pasada,
	compararFechas,
} from '@/assets/js/fechas.js'

const route = useRoute()

const TIPOS = ['ancianos', 'ministeriales']

const persona = ref(null)
const asignaciones = ref([])
const cargando = ref(true)
const noExiste = ref(false)
const guardando = ref(false)
const modo = ref('nuevo')
const vista = ref('calendario')
const mostrarHistorial = ref(false)
const detalle = ref(null)
const calendarioRef = ref(null)

const formulario = ref({
	id: null,
	fecha: '',
	congregacion: '',
	comentario: '',
})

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

const iniciales = computed(() =>
	String(persona.value?.nombre || '?')
		.split(' ')
		.filter(Boolean)
		.slice(0, 2)
		.map((parte) => parte[0])
		.join('')
		.toUpperCase()
)

const proximas = computed(() =>
	asignaciones.value
		.filter((asignacion) => asignacion.fecha >= hoyISO())
		.sort((a, b) => compararFechas(a.fecha, b.fecha))
)

const pasadas = computed(() =>
	asignaciones.value
		.filter((asignacion) => asignacion.fecha < hoyISO())
		.sort((a, b) => compararFechas(b.fecha, a.fecha))
)

const proxima = computed(() => proximas.value[0])

const eventosCalendario = computed(() =>
	asignaciones.value.map((asignacion) => ({
		id: asignacion.id,
		fecha: asignacion.fecha,
		titulo: asignacion.congregacion,
		subtitulo: asignacion.comentario || '',
		etiqueta: asignacion.estado === 'hecho' ? 'Hecha' : '',
		tono: tipo.value === 'ministeriales' ? 'blue' : 'accent',
		raw: asignacion,
	}))
)

function modal() {
	return Modal.getOrCreateInstance(
		document.getElementById('modal-asignacion')
	)
}

function fechaBadge(iso) {
	const partes = partesFecha(iso)
	if (!partes) return { dia: '—', mes: '—' }
	return {
		dia: String(partes.dia).padStart(2, '0'),
		mes: partes.mesCorto,
	}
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
	asignaciones.value = lista.sort((a, b) => compararFechas(a.fecha, b.fecha))
}

async function cargarPersona() {
	cargando.value = true
	noExiste.value = false
	persona.value = null
	asignaciones.value = []
	detalle.value = null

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

function abrirDetalle(asignacion) {
	detalle.value = asignacion
}

function cerrarDetalle() {
	detalle.value = null
}

async function verProximaEnCalendario() {
	if (!proxima.value) return
	vista.value = 'calendario'
	await nextTick()
	calendarioRef.value?.irAFecha(proxima.value.fecha)
	abrirDetalle(proxima.value)
}

function abrirNuevo(fechaPreseleccionada = '') {
	cerrarDetalle()
	modo.value = 'nuevo'
	formulario.value = {
		id: null,
		fecha: typeof fechaPreseleccionada === 'string' ? fechaPreseleccionada : '',
		congregacion: '',
		comentario: '',
	}
	modal().show()
}

function abrirEditar(asignacion) {
	cerrarDetalle()
	modo.value = 'editar'
	formulario.value = {
		id: asignacion.id,
		fecha: asignacion.fecha || '',
		congregacion: asignacion.congregacion || '',
		comentario: asignacion.comentario || '',
	}
	modal().show()
}

async function guardar() {
	if (guardando.value) return
	const fecha = formulario.value.fecha
	const congregacion = formulario.value.congregacion.trim()
	if (!fecha || !congregacion) return

	guardando.value = true
	try {
		if (modo.value === 'editar') {
			await updateDoc(doc(db, 'asignaciones', formulario.value.id), {
				fecha,
				congregacion,
				comentario: formulario.value.comentario.trim(),
			})
			notificar('Asignación actualizada ✔', `${fechaLarga(fecha)} — ${congregacion}`)
		} else {
			await addDoc(collection(db, 'asignaciones'), {
				tipo: tipo.value,
				personaId: persona.value.id,
				// si la persona tiene cuenta vinculada, la asignación se le
				// suma como pendiente a ese usuario
				uid: persona.value.usuarioUid || null,
				estado: 'pendiente',
				fecha,
				congregacion,
				comentario: formulario.value.comentario.trim(),
				creadoEn: serverTimestamp(),
				creadoPor: user.value?.uid || null,
			})
			notificar('Asignación guardada ✔', `${fechaLarga(fecha)} — ${congregacion}`)
			// si la persona eres tú, el punto de Pendientes se enciende ya
			refrescarPendientes()
		}
		modal().hide()
		await cargarAsignaciones()
		calendarioRef.value?.irAFecha(fecha)
	} catch (error) {
		console.error(error)
		notificar(
			'No se pudo guardar 🚫',
			'Ocurrió un error, inténtalo de nuevo.',
			true
		)
	} finally {
		guardando.value = false
	}
}

async function eliminar(asignacion) {
	cerrarDetalle()
	const confirmado = await confirmar({
		titulo: 'Eliminar asignación',
		mensaje: `¿Seguro que quieres eliminar la asignación del ${fechaLarga(
			asignacion.fecha
		)} a "${asignacion.congregacion}"? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await deleteDoc(doc(db, 'asignaciones', asignacion.id))
		notificar('Asignación eliminada 🗑', 'La asignación fue borrada de la agenda.')
		await cargarAsignaciones()
		refrescarPendientes()
	} catch (error) {
		console.error(error)
		notificar('No se pudo eliminar 🚫', 'Inténtalo de nuevo.', true)
	}
}

function avisarWhatsApp(asignacion) {
	if (!persona.value?.telefono) {
		notificar(
			'Sin número de teléfono 📵',
			`Agrega el celular de ${persona.value?.nombre || 'esta persona'} en la lista de ${tituloTipo.value.toLowerCase()} para avisarle por WhatsApp.`,
			true
		)
		return
	}
	abrirWhatsApp(
		persona.value.telefono,
		mensajeAsignacion(asignacion, persona.value.nombre)
	)
}

function alPresionarTecla(evento) {
	if (evento.key === 'Escape' && detalle.value) {
		cerrarDetalle()
	}
}

watch(
	() => [route.params.tipo, route.params.id],
	() => cargarPersona()
)

onMounted(() => {
	cargarPersona()
	window.addEventListener('keydown', alPresionarTecla)
})

onUnmounted(() => {
	window.removeEventListener('keydown', alPresionarTecla)
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			:eyebrow="tituloTipo"
			:titulo="persona ? `Agenda de ${persona.nombre}` : 'Agenda personal'"
			descripcion="Congregaciones que visita y fechas asignadas. Consulta los eventos desde el calendario o cambia a la vista de lista."
			:volver="volver"
			:volver-texto="`Volver a ${tituloTipo}`"
		>
			<span v-if="persona" class="vr-chip">
				<span class="vr-avatar" style="width: 1.5rem; height: 1.5rem; font-size: 0.6rem">
					{{ iniciales }}
				</span>
				{{ tituloTipo }}
			</span>
			<span v-if="persona?.telefono" class="vr-chip">
				<Icon nombre="phone" :tamano="13" class="me-1" />
				{{ persona.telefono }}
			</span>
			<button
				v-if="puedeEditarAgenda && persona"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Nueva asignación
			</button>
		</PageHeader>

		<div class="vr-agenda-bar">
			<AgendaNav />

			<div
				v-if="!cargando && !noExiste"
				class="vr-view-switch"
				role="group"
				aria-label="Tipo de vista"
			>
				<button
					type="button"
					class="vr-view-btn"
					:class="{ active: vista === 'calendario' }"
					@click="vista = 'calendario'"
				>
					<Icon nombre="calendar" :tamano="14" />
					Calendario
				</button>
				<button
					type="button"
					class="vr-view-btn"
					:class="{ active: vista === 'lista' }"
					@click="vista = 'lista'"
				>
					<Icon nombre="list" :tamano="14" />
					Lista
				</button>
			</div>
		</div>

		<div v-if="cargando" class="vr-panel">
			<div class="d-flex gap-3">
				<div class="vr-skeleton" style="width: 4rem; height: 4rem; border-radius: 12px"></div>
				<div class="flex-grow-1">
					<div class="vr-skeleton mb-2" style="height: 0.8rem; width: 35%"></div>
					<div class="vr-skeleton mb-2" style="height: 1.1rem; width: 55%"></div>
					<div class="vr-skeleton" style="height: 0.8rem; width: 75%"></div>
				</div>
			</div>
		</div>

		<EmptyState
			v-else-if="noExiste"
			icono="alert"
			titulo="No encontramos esta agenda"
			mensaje="La persona o el enlace no existen; puede que hayan sido eliminados."
		>
			<RouterLink :to="volver" class="btn btn-primary btn-sm">
				Volver a {{ tituloTipo }}
			</RouterLink>
		</EmptyState>

		<template v-else>
			<section
				v-if="proxima"
				class="vr-next-card mb-4"
				aria-label="Próxima asignación"
			>
				<div class="vr-date-badge">
					<span class="vr-date-day">{{ fechaBadge(proxima.fecha).dia }}</span>
					<span class="vr-date-month">{{ fechaBadge(proxima.fecha).mes }}</span>
				</div>
				<div class="vr-next-body">
					<p class="vr-eyebrow mb-1">Próxima asignación</p>
					<h2 class="h5 mb-1">{{ proxima.congregacion }}</h2>
					<p class="text-secondary small mb-0">
						{{ fechaLarga(proxima.fecha) }}
						<span v-if="proxima.comentario"> · {{ proxima.comentario }}</span>
					</p>
				</div>
				<div class="vr-next-actions d-flex flex-wrap gap-2">
					<button
						type="button"
						class="btn btn-light btn-sm"
						@click="verProximaEnCalendario()"
					>
						Ver detalle
					</button>
					<button
						v-if="puedeEditarAgenda"
						type="button"
						class="btn btn-whatsapp btn-sm"
						:title="`Avisar por WhatsApp a ${persona?.nombre}`"
						@click="avisarWhatsApp(proxima)"
					>
						<Icon nombre="whatsapp" :tamano="15" class="me-1" />
						Avisar por WhatsApp
					</button>
				</div>
			</section>

			<!-- Vista cuadrícula estilo Google Calendar -->
			<CalendarioAgenda
				v-if="vista === 'calendario'"
				ref="calendarioRef"
				:eventos="eventosCalendario"
				:puede-crear="puedeEditarAgenda"
				texto-crear="Nueva asignación"
				@seleccionar="(ev) => abrirDetalle(ev.raw)"
				@crear="(fecha) => abrirNuevo(fecha)"
			/>

			<!-- Vista lista (respaldo cronológico + historial) -->
			<template v-else>
				<section class="vr-section mt-0" aria-labelledby="proximas-asignaciones">
					<div class="vr-section-head">
						<div>
							<p class="vr-eyebrow mb-1">Programación</p>
							<h2 id="proximas-asignaciones" class="vr-section-title">
								Próximas
								<span class="vr-count">{{ proximas.length }}</span>
							</h2>
						</div>
					</div>

					<div v-if="proximas.length === 0" class="vr-panel text-center py-4">
						<p class="mb-1 fw-semibold">No hay asignaciones próximas.</p>
						<p class="text-secondary small mb-0">
							Cuando se agregue una, aparecerá aquí.
						</p>
					</div>

					<ul v-else class="vr-timeline">
						<li
							v-for="asignacion in proximas"
							:key="asignacion.id"
							class="vr-timeline-item"
						>
							<div class="vr-date-badge">
								<span class="vr-date-day">{{ fechaBadge(asignacion.fecha).dia }}</span>
								<span class="vr-date-month">{{ fechaBadge(asignacion.fecha).mes }}</span>
							</div>
							<div class="vr-timeline-content">
								<div>
									<p class="vr-timeline-title">{{ asignacion.congregacion }}</p>
									<p class="vr-timeline-meta">
										{{ fechaLarga(asignacion.fecha) }}
									</p>
									<p v-if="asignacion.comentario" class="vr-timeline-text">
										{{ asignacion.comentario }}
									</p>
								</div>
								<div v-if="puedeEditarAgenda" class="vr-timeline-actions">
									<button
										type="button"
										class="vr-icon-btn vr-whatsapp-btn"
										:aria-label="`Avisar por WhatsApp sobre la asignación del ${asignacion.fecha}`"
										title="Avisar por WhatsApp"
										@click="avisarWhatsApp(asignacion)"
									>
										<Icon nombre="whatsapp" :tamano="15" />
									</button>
									<button
										type="button"
										class="vr-icon-btn"
										:aria-label="`Editar asignación de ${asignacion.congregacion}`"
										title="Editar"
										@click="abrirEditar(asignacion)"
									>
										<Icon nombre="edit" :tamano="15" />
									</button>
									<button
										type="button"
										class="vr-icon-btn text-danger"
										:aria-label="`Eliminar asignación de ${asignacion.congregacion}`"
										title="Eliminar"
										@click="eliminar(asignacion)"
									>
										<Icon nombre="trash" :tamano="15" />
									</button>
								</div>
							</div>
						</li>
					</ul>
				</section>

				<section class="vr-section" aria-labelledby="historial-asignaciones">
					<div class="vr-section-head">
						<div>
							<p class="vr-eyebrow mb-1">Anteriores</p>
							<h2 id="historial-asignaciones" class="vr-section-title">
								Historial
								<span class="vr-count">{{ pasadas.length }}</span>
							</h2>
						</div>
						<button
							v-if="pasadas.length > 0"
							type="button"
							class="btn btn-light btn-sm"
							@click="mostrarHistorial = !mostrarHistorial"
						>
							{{ mostrarHistorial ? 'Ocultar historial' : 'Ver historial' }}
							<Icon
								nombre="chevron-down"
								:tamano="15"
								class="ms-1"
								:style="{
									transform: mostrarHistorial ? 'rotate(180deg)' : 'none',
									transition: 'transform .18s ease',
								}"
							/>
						</button>
					</div>

					<p v-if="pasadas.length === 0" class="text-secondary small">
						Todavía no hay asignaciones anteriores.
					</p>

					<ul v-else-if="mostrarHistorial" class="vr-timeline">
						<li
							v-for="asignacion in pasadas"
							:key="asignacion.id"
							class="vr-timeline-item is-past"
						>
							<div class="vr-date-badge">
								<span class="vr-date-day">{{ fechaBadge(asignacion.fecha).dia }}</span>
								<span class="vr-date-month">{{ fechaBadge(asignacion.fecha).mes }}</span>
							</div>
							<div class="vr-timeline-content">
								<div>
									<p class="vr-timeline-title">{{ asignacion.congregacion }}</p>
									<p class="vr-timeline-meta">
										{{ fechaLarga(asignacion.fecha) }}
										<span class="badge badge-neutral ms-1">Presentada</span>
									</p>
									<p v-if="asignacion.comentario" class="vr-timeline-text">
										{{ asignacion.comentario }}
									</p>
								</div>
								<div v-if="puedeEditarAgenda" class="vr-timeline-actions">
									<button
										type="button"
										class="vr-icon-btn"
										:aria-label="`Editar asignación de ${asignacion.congregacion}`"
										title="Editar"
										@click="abrirEditar(asignacion)"
									>
										<Icon nombre="edit" :tamano="15" />
									</button>
									<button
										type="button"
										class="vr-icon-btn text-danger"
										:aria-label="`Eliminar asignación de ${asignacion.congregacion}`"
										title="Eliminar"
										@click="eliminar(asignacion)"
									>
										<Icon nombre="trash" :tamano="15" />
									</button>
								</div>
							</div>
						</li>
					</ul>
				</section>
			</template>
		</template>

		<!-- Modal detalle de asignación al pulsar en el calendario -->
		<div v-if="detalle">
			<div class="modal-backdrop fade show" @click="cerrarDetalle()"></div>
			<div
				class="modal fade show d-block"
				tabindex="-1"
				role="dialog"
				aria-modal="true"
				aria-labelledby="detalle-asignacion-titulo"
				@click.self="cerrarDetalle()"
			>
				<div class="modal-dialog modal-dialog-centered">
					<div class="modal-content">
						<div class="modal-header">
							<div>
								<div class="d-flex align-items-center gap-2 flex-wrap mb-1">
									<p class="vr-eyebrow mb-0">Asignación</p>
									<span
										v-if="detalle.estado === 'hecho'"
										class="badge badge-soft"
									>
										Realizada
									</span>
									<span
										v-else-if="pasada(detalle.fecha)"
										class="badge badge-neutral"
									>
										Fecha pasada
									</span>
									<span v-else class="badge badge-neutral">
										Pendiente
									</span>
								</div>
								<h2 id="detalle-asignacion-titulo" class="modal-title fs-5">
									{{ detalle.congregacion }}
								</h2>
							</div>
							<button
								type="button"
								class="btn-close"
								aria-label="Cerrar"
								@click="cerrarDetalle()"
							></button>
						</div>

						<div class="modal-body">
							<ul class="vr-detail-list">
								<li class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="calendar" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Fecha</span>
										<span class="vr-detail-value">{{ fechaLarga(detalle.fecha) }}</span>
									</div>
								</li>

								<li v-if="persona" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="user" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Asignado a</span>
										<span class="vr-detail-value">{{ persona.nombre }}</span>
									</div>
								</li>

								<li v-if="detalle.comentario" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="note" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Comentario</span>
										<span class="vr-detail-value">{{ detalle.comentario }}</span>
									</div>
								</li>
							</ul>
						</div>

						<div class="modal-footer flex-wrap gap-2">
							<div
								v-if="puedeEditarAgenda"
								class="d-flex flex-wrap gap-2 me-auto"
							>
								<button
									type="button"
									class="btn btn-whatsapp btn-sm"
									@click="avisarWhatsApp(detalle)"
								>
									<Icon nombre="whatsapp" :tamano="14" class="me-1" />
									WhatsApp
								</button>
								<button
									type="button"
									class="btn btn-light btn-sm"
									@click="abrirEditar(detalle)"
								>
									<Icon nombre="edit" :tamano="14" class="me-1" />
									Editar
								</button>
								<button
									type="button"
									class="btn btn-outline-danger btn-sm"
									@click="eliminar(detalle)"
								>
									<Icon nombre="trash" :tamano="14" class="me-1" />
									Eliminar
								</button>
							</div>
							<button
								type="button"
								class="btn btn-secondary btn-sm"
								@click="cerrarDetalle()"
							>
								Cerrar
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>

		<!-- modal nueva / editar asignación -->
		<div
			id="modal-asignacion"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardar()">
					<div class="modal-header">
						<div>
							<p class="vr-eyebrow mb-1">
								{{ modo === 'editar' ? 'Editar' : 'Nueva' }}
							</p>
							<h2 class="modal-title fs-5">
								{{ modo === 'editar' ? 'Editar asignación' : 'Nueva asignación' }}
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
						<div class="row g-3">
							<div class="col-12 col-sm-5">
								<label for="asignacion-fecha" class="form-label">Fecha</label>
								<input
									id="asignacion-fecha"
									v-model="formulario.fecha"
									type="date"
									class="form-control"
									required
									v-calendario
								/>
							</div>
							<div class="col-12 col-sm-7">
								<label for="asignacion-congregacion" class="form-label">
									Congregación
								</label>
								<input
									id="asignacion-congregacion"
									v-model="formulario.congregacion"
									type="text"
									class="form-control"
									placeholder="Nombre de la congregación"
									required
								/>
							</div>
							<div class="col-12">
								<label for="asignacion-comentario" class="form-label">
									Comentario
								</label>
								<textarea
									id="asignacion-comentario"
									v-model="formulario.comentario"
									class="form-control"
									rows="3"
									placeholder="Observaciones, horario, detalles…"
								></textarea>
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
								formulario.fecha === '' ||
								formulario.congregacion.trim() === ''
							"
						>
							<span
								v-if="guardando"
								class="spinner-border spinner-border-sm me-1"
								aria-hidden="true"
							></span>
							{{ guardando ? 'Guardando…' : 'Guardar' }}
						</button>
					</div>
				</form>
			</div>
		</div>
	</div>
</template>

<style scoped>
.vr-count {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 1.5rem;
	height: 1.5rem;
	margin-left: 0.35rem;
	padding-inline: 0.4rem;
	border-radius: 999px;
	background: var(--vr-surface-2);
	color: var(--vr-muted);
	font-size: 0.72rem;
	font-weight: 650;
	vertical-align: middle;
}

.vr-next-card {
	display: flex;
	align-items: center;
	gap: 1rem;
	margin-top: 0.25rem;
	padding: 1.1rem 1.25rem;
	border: 1px solid var(--vr-accent);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-accent-soft);
}

.vr-next-body {
	flex: 1;
	min-width: 0;
}

.vr-next-actions {
	flex: 0 0 auto;
}

@media (max-width: 575.98px) {
	.vr-next-card {
		flex-wrap: wrap;
	}
}
</style>

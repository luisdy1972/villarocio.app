<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import {
	collection,
	doc,
	getDocs,
	addDoc,
	updateDoc,
	deleteDoc,
	serverTimestamp,
} from 'firebase/firestore'
import { Modal } from 'bootstrap'
import { db, user, puedeEditarAgenda } from '@db'
import {
	PageHeader,
	EmptyState,
	AgendaNav,
	CalendarioAgenda,
	Icon,
} from '@components'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'
import { abrirWhatsApp, mensajeConferencia } from '@/assets/js/whatsapp.js'
import {
	fechaLarga,
	hoyISO,
	partesFecha,
	pasada,
	compararFechas,
} from '@/assets/js/fechas.js'

const conferenciantes = ref([])
const cargando = ref(true)
const guardando = ref(false)
const modo = ref('nuevo')
const vista = ref('calendario')
const mostrarHistorial = ref(false)
const detalle = ref(null)
const calendarioRef = ref(null)

const formulario = ref({
	id: null,
	fecha: '',
	nombre: '',
	congregacion: '',
	tema: '',
	cancion: '',
	tipoDiscursante: 'anciano',
	telefono: '',
	comentario: '',
})

const proximas = computed(() =>
	conferenciantes.value
		.filter((conferenciante) => conferenciante.fecha >= hoyISO())
		.sort((a, b) => compararFechas(a.fecha, b.fecha))
)

const pasadas = computed(() =>
	conferenciantes.value
		.filter((conferenciante) => conferenciante.fecha < hoyISO())
		.sort((a, b) => compararFechas(b.fecha, a.fecha))
)

const proxima = computed(() => proximas.value[0])

const eventosCalendario = computed(() =>
	conferenciantes.value.map((conferenciante) => ({
		id: conferenciante.id,
		fecha: conferenciante.fecha,
		titulo: conferenciante.nombre,
		subtitulo: conferenciante.tema || conferenciante.congregacion || '',
		etiqueta:
			conferenciante.tipoDiscursante === 'ministerial'
				? 'Siervo ministerial'
				: 'Anciano',
		tono: conferenciante.tipoDiscursante === 'ministerial' ? 'blue' : 'accent',
		raw: conferenciante,
	}))
)

function modal() {
	return Modal.getOrCreateInstance(document.getElementById('modal-conferencia'))
}

function fechaBadge(iso) {
	const partes = partesFecha(iso)
	if (!partes) return { dia: '—', mes: '—', semana: '' }
	return {
		dia: String(partes.dia).padStart(2, '0'),
		mes: partes.mesCorto,
		semana: partes.diaSemana,
	}
}

async function cargar() {
	cargando.value = true
	try {
		const snapshot = await getDocs(collection(db, 'conferenciantes'))
		const lista = []
		snapshot.forEach((documento) => {
			lista.push({ id: documento.id, ...documento.data() })
		})
		conferenciantes.value = lista.sort((a, b) =>
			compararFechas(a.fecha, b.fecha)
		)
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

function abrirDetalle(conferenciante) {
	detalle.value = conferenciante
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
		nombre: '',
		congregacion: '',
		tema: '',
		cancion: '',
		tipoDiscursante: 'anciano',
		telefono: '',
		comentario: '',
	}
	modal().show()
}

function abrirEditar(conferenciante) {
	cerrarDetalle()
	modo.value = 'editar'
	formulario.value = {
		id: conferenciante.id,
		fecha: conferenciante.fecha || '',
		nombre: conferenciante.nombre || '',
		congregacion: conferenciante.congregacion || '',
		tema: conferenciante.tema || '',
		cancion: conferenciante.cancion != null ? conferenciante.cancion : '',
		tipoDiscursante: conferenciante.tipoDiscursante || 'anciano',
		telefono: conferenciante.telefono || '',
		comentario: conferenciante.comentario || '',
	}
	modal().show()
}

async function guardar() {
	if (guardando.value) return
	const fecha = formulario.value.fecha
	const nombre = formulario.value.nombre.trim()
	if (!fecha || !nombre) return

	const datos = {
		fecha,
		nombre,
		congregacion: formulario.value.congregacion.trim(),
		tema: formulario.value.tema.trim(),
		cancion:
			formulario.value.cancion !== '' && formulario.value.cancion !== null
				? Number(formulario.value.cancion)
				: null,
		tipoDiscursante: formulario.value.tipoDiscursante || 'anciano',
		telefono: formulario.value.telefono.trim(),
		comentario: formulario.value.comentario.trim(),
	}

	guardando.value = true
	try {
		if (modo.value === 'editar') {
			await updateDoc(doc(db, 'conferenciantes', formulario.value.id), datos)
			notificar('Programación actualizada ✔', `${fechaLarga(fecha)} — ${nombre}`)
		} else {
			await addDoc(collection(db, 'conferenciantes'), {
				...datos,
				creadoEn: serverTimestamp(),
				creadoPor: user.value?.uid || null,
			})
			notificar('Conferenciante programado ✔', `${fechaLarga(fecha)} — ${nombre}`)
		}
		modal().hide()
		await cargar()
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

async function eliminar(conferenciante) {
	cerrarDetalle()
	const confirmado = await confirmar({
		titulo: 'Eliminar conferenciante',
		mensaje: `¿Seguro que quieres eliminar a ${conferenciante.nombre} del ${fechaLarga(
			conferenciante.fecha
		)}? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await deleteDoc(doc(db, 'conferenciantes', conferenciante.id))
		notificar('Programación eliminada 🗑', 'El conferenciante se borró de la agenda.')
		await cargar()
	} catch (error) {
		console.error(error)
		notificar('No se pudo eliminar 🚫', 'Inténtalo de nuevo.', true)
	}
}

function avisarWhatsApp(conferenciante) {
	if (!conferenciante.telefono) {
		notificar(
			'Sin número de teléfono 📵',
			`Edita a ${conferenciante.nombre} y agrega su celular para avisarle por WhatsApp.`,
			true
		)
		return
	}
	abrirWhatsApp(conferenciante.telefono, mensajeConferencia(conferenciante))
}

function alPresionarTecla(evento) {
	if (evento.key === 'Escape' && detalle.value) {
		cerrarDetalle()
	}
}

onMounted(() => {
	cargar()
	window.addEventListener('keydown', alPresionarTecla)
})

onUnmounted(() => {
	window.removeEventListener('keydown', alPresionarTecla)
})
</script>

<template>
	<div id="calendario" class="container vr-page">
		<PageHeader
			eyebrow="Agenda"
			titulo="Agenda de la congregación"
			descripcion="Discursantes que vienen de otras congregaciones. Consulta las conferencias en el calendario y pulsa cualquier evento para ver sus detalles."
		>
			<button
				v-if="puedeEditarAgenda"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Programar conferenciante
			</button>
		</PageHeader>

		<div class="vr-agenda-bar">
			<AgendaNav />

			<div class="vr-view-switch" role="group" aria-label="Tipo de vista">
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

		<template v-else>
			<section
				v-if="proxima"
				class="vr-next-card mb-4"
				aria-label="Próxima conferencia"
			>
				<div class="vr-date-badge">
					<span class="vr-date-day">{{ fechaBadge(proxima.fecha).dia }}</span>
					<span class="vr-date-month">{{ fechaBadge(proxima.fecha).mes }}</span>
				</div>
				<div class="vr-next-body">
					<div class="d-flex align-items-center gap-2 mb-1 flex-wrap">
						<p class="vr-eyebrow mb-0">Próxima conferencia</p>
						<span v-if="proxima.tipoDiscursante" class="badge badge-soft">
							{{
								proxima.tipoDiscursante === 'ministerial'
									? 'Siervo ministerial'
									: 'Anciano'
							}}
						</span>
						<span v-if="proxima.congregacion" class="badge badge-neutral">
							{{ proxima.congregacion }}
						</span>
					</div>
					<h2 class="h5 mb-1">{{ proxima.nombre }}</h2>
					<p v-if="proxima.tema" class="fw-medium mb-1 text-primary">
						"{{ proxima.tema }}"
						<span v-if="proxima.cancion" class="text-secondary small">
							· Canción {{ proxima.cancion }}
						</span>
					</p>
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
						:title="`Avisar por WhatsApp a ${proxima.nombre}`"
						@click="avisarWhatsApp(proxima)"
					>
						<Icon nombre="whatsapp" :tamano="15" class="me-1" />
						Enviar mensaje
					</button>
				</div>
			</section>

			<!-- Vista cuadrícula estilo Google Calendar -->
			<CalendarioAgenda
				v-if="vista === 'calendario'"
				ref="calendarioRef"
				:eventos="eventosCalendario"
				:puede-crear="puedeEditarAgenda"
				texto-crear="Programar conferenciante"
				@seleccionar="(ev) => abrirDetalle(ev.raw)"
				@crear="(fecha) => abrirNuevo(fecha)"
			/>

			<!-- Vista lista (respaldo cronológico + historial) -->
			<template v-else>
				<EmptyState
					v-if="conferenciantes.length === 0"
					icono="calendar"
					titulo="Todavía no hay conferenciantes programados"
					mensaje="Cuando se programe el primero, aparecerá aquí con su fecha y comentario."
				>
					<button
						v-if="puedeEditarAgenda"
						type="button"
						class="btn btn-primary btn-sm"
						@click="abrirNuevo()"
					>
						<Icon nombre="plus" :tamano="15" class="me-1" />
						Programar conferenciante
					</button>
				</EmptyState>

				<template v-else>
					<section class="vr-section mt-0" aria-labelledby="proximas-agenda">
						<div class="vr-section-head">
							<div>
								<p class="vr-eyebrow mb-1">Programación</p>
								<h2 id="proximas-agenda" class="vr-section-title">
									Próximas
									<span class="vr-count">{{ proximas.length }}</span>
								</h2>
							</div>
						</div>

						<div v-if="proximas.length === 0" class="vr-panel text-center py-4">
							<p class="mb-1 fw-semibold">No hay conferencias próximas.</p>
							<p class="text-secondary small mb-0">
								Puedes ver las anteriores en el historial.
							</p>
						</div>

						<ul v-else class="vr-timeline">
							<li
								v-for="conferenciante in proximas"
								:key="conferenciante.id"
								class="vr-timeline-item"
							>
								<div class="vr-date-badge">
									<span class="vr-date-day">{{ fechaBadge(conferenciante.fecha).dia }}</span>
									<span class="vr-date-month">{{ fechaBadge(conferenciante.fecha).mes }}</span>
								</div>
								<div class="vr-timeline-content">
									<div>
										<div class="d-flex align-items-center gap-2 flex-wrap mb-1">
											<p class="vr-timeline-title mb-0">{{ conferenciante.nombre }}</p>
											<span
												v-if="conferenciante.tipoDiscursante"
												class="badge badge-soft"
											>
												{{
													conferenciante.tipoDiscursante === 'ministerial'
														? 'Siervo ministerial'
														: 'Anciano'
												}}
											</span>
											<span v-if="conferenciante.congregacion" class="badge badge-neutral">
												{{ conferenciante.congregacion }}
											</span>
										</div>
										<p v-if="conferenciante.tema" class="fw-medium text-primary mb-1">
											"{{ conferenciante.tema }}"
											<span v-if="conferenciante.cancion" class="text-secondary small">
												· Canción {{ conferenciante.cancion }}
											</span>
										</p>
										<p class="vr-timeline-meta">
											{{ fechaLarga(conferenciante.fecha) }}
										</p>
										<p
											v-if="conferenciante.comentario"
											class="vr-timeline-text"
										>
											{{ conferenciante.comentario }}
										</p>
									</div>
									<div v-if="puedeEditarAgenda" class="vr-timeline-actions">
										<button
											type="button"
											class="vr-icon-btn vr-whatsapp-btn"
											:aria-label="`Avisar por WhatsApp a ${conferenciante.nombre}`"
											title="Avisar por WhatsApp"
											@click="avisarWhatsApp(conferenciante)"
										>
											<Icon nombre="whatsapp" :tamano="15" />
										</button>
										<button
											type="button"
											class="vr-icon-btn"
											:aria-label="`Editar a ${conferenciante.nombre}`"
											title="Editar"
											@click="abrirEditar(conferenciante)"
										>
											<Icon nombre="edit" :tamano="15" />
										</button>
										<button
											type="button"
											class="vr-icon-btn text-danger"
											:aria-label="`Eliminar a ${conferenciante.nombre}`"
											title="Eliminar"
											@click="eliminar(conferenciante)"
										>
											<Icon nombre="trash" :tamano="15" />
										</button>
									</div>
								</div>
							</li>
						</ul>
					</section>

					<section class="vr-section" aria-labelledby="historial-agenda">
						<div class="vr-section-head">
							<div>
								<p class="vr-eyebrow mb-1">Anteriores</p>
								<h2 id="historial-agenda" class="vr-section-title">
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
							Todavía no hay conferencias anteriores.
						</p>

						<ul v-else-if="mostrarHistorial" class="vr-timeline">
							<li
								v-for="conferenciante in pasadas"
								:key="conferenciante.id"
								class="vr-timeline-item is-past"
							>
								<div class="vr-date-badge">
									<span class="vr-date-day">{{ fechaBadge(conferenciante.fecha).dia }}</span>
									<span class="vr-date-month">{{ fechaBadge(conferenciante.fecha).mes }}</span>
								</div>
								<div class="vr-timeline-content">
									<div>
										<div class="d-flex align-items-center gap-2 flex-wrap mb-1">
											<p class="vr-timeline-title mb-0">{{ conferenciante.nombre }}</p>
											<span
												v-if="conferenciante.tipoDiscursante"
												class="badge badge-soft"
											>
												{{
													conferenciante.tipoDiscursante === 'ministerial'
														? 'Siervo ministerial'
														: 'Anciano'
												}}
											</span>
											<span v-if="conferenciante.congregacion" class="badge badge-neutral">
												{{ conferenciante.congregacion }}
											</span>
										</div>
										<p v-if="conferenciante.tema" class="fw-medium text-primary mb-1">
											"{{ conferenciante.tema }}"
											<span v-if="conferenciante.cancion" class="text-secondary small">
												· Canción {{ conferenciante.cancion }}
											</span>
										</p>
										<p class="vr-timeline-meta">
											{{ fechaLarga(conferenciante.fecha) }}
											<span class="badge badge-neutral ms-1">Fecha pasada</span>
										</p>
										<p
											v-if="conferenciante.comentario"
											class="vr-timeline-text"
										>
											{{ conferenciante.comentario }}
										</p>
									</div>
									<div v-if="puedeEditarAgenda" class="vr-timeline-actions">
										<button
											type="button"
											class="vr-icon-btn"
											:aria-label="`Editar a ${conferenciante.nombre}`"
											title="Editar"
											@click="abrirEditar(conferenciante)"
										>
											<Icon nombre="edit" :tamano="15" />
										</button>
										<button
											type="button"
											class="vr-icon-btn text-danger"
											:aria-label="`Eliminar a ${conferenciante.nombre}`"
											title="Eliminar"
											@click="eliminar(conferenciante)"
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
		</template>

		<!-- Modal detalle de evento al pulsar en el calendario -->
		<div v-if="detalle">
			<div class="modal-backdrop fade show" @click="cerrarDetalle()"></div>
			<div
				class="modal fade show d-block"
				tabindex="-1"
				role="dialog"
				aria-modal="true"
				aria-labelledby="detalle-conferencia-titulo"
				@click.self="cerrarDetalle()"
			>
				<div class="modal-dialog modal-dialog-centered">
					<div class="modal-content">
						<div class="modal-header">
							<div>
								<div class="d-flex align-items-center gap-2 flex-wrap mb-1">
									<p class="vr-eyebrow mb-0">Conferencia</p>
									<span
										v-if="detalle.tipoDiscursante"
										class="badge badge-soft"
									>
										{{
											detalle.tipoDiscursante === 'ministerial'
												? 'Siervo ministerial'
												: 'Anciano'
										}}
									</span>
									<span v-if="pasada(detalle.fecha)" class="badge badge-neutral">
										Fecha pasada
									</span>
								</div>
								<h2 id="detalle-conferencia-titulo" class="modal-title fs-5">
									{{ detalle.nombre }}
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

								<li v-if="detalle.congregacion" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="building" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Congregación</span>
										<span class="vr-detail-value">{{ detalle.congregacion }}</span>
									</div>
								</li>

								<li v-if="detalle.tema" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="book" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Tema del discurso</span>
										<span class="vr-detail-value fw-medium text-primary">
											"{{ detalle.tema }}"
										</span>
									</div>
								</li>

								<li v-if="detalle.cancion" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="music" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Canción</span>
										<span class="vr-detail-value">Canción {{ detalle.cancion }}</span>
									</div>
								</li>

								<li v-if="detalle.telefono" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="phone" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Teléfono</span>
										<span class="vr-detail-value">{{ detalle.telefono }}</span>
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

		<!-- modal programar / editar -->
		<div
			id="modal-conferencia"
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
								{{
									modo === 'editar'
										? 'Editar conferenciante'
										: 'Programar conferenciante'
								}}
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
								<label for="conferencia-fecha" class="form-label">Fecha</label>
								<input
									id="conferencia-fecha"
									v-model="formulario.fecha"
									type="date"
									class="form-control"
									required
									v-calendario
								/>
							</div>
							<div class="col-12 col-sm-7">
								<label for="conferencia-nombre" class="form-label">
									Discursante
								</label>
								<input
									id="conferencia-nombre"
									v-model="formulario.nombre"
									type="text"
									class="form-control"
									placeholder="Nombre del discursante"
									required
								/>
							</div>
							<div class="col-12 col-sm-4">
								<label for="conferencia-tipo" class="form-label">
									Nombramiento
								</label>
								<select
									id="conferencia-tipo"
									v-model="formulario.tipoDiscursante"
									class="form-select"
								>
									<option value="anciano">Anciano</option>
									<option value="ministerial">Siervo ministerial</option>
								</select>
							</div>
							<div class="col-12 col-sm-4">
								<label for="conferencia-congregacion" class="form-label">
									Congregación
								</label>
								<input
									id="conferencia-congregacion"
									v-model="formulario.congregacion"
									type="text"
									class="form-control"
									placeholder="Congregación de origen"
								/>
							</div>
							<div class="col-12 col-sm-4">
								<label for="conferencia-telefono" class="form-label">
									Teléfono (WhatsApp)
								</label>
								<input
									id="conferencia-telefono"
									v-model="formulario.telefono"
									type="tel"
									class="form-control"
									placeholder="Ej: 320 123 4567"
								/>
							</div>
							<div class="col-12 col-sm-8">
								<label for="conferencia-tema" class="form-label">
									Tema del discurso
								</label>
								<input
									id="conferencia-tema"
									v-model="formulario.tema"
									type="text"
									class="form-control"
									placeholder="Título o tema"
								/>
							</div>
							<div class="col-12 col-sm-4">
								<label for="conferencia-cancion" class="form-label">
									Canción
								</label>
								<input
									id="conferencia-cancion"
									v-model="formulario.cancion"
									type="number"
									min="1"
									class="form-control"
									placeholder="N° de canción"
								/>
							</div>
							<div class="col-12">
								<label for="conferencia-comentario" class="form-label">
									Comentario
								</label>
								<textarea
									id="conferencia-comentario"
									v-model="formulario.comentario"
									class="form-control"
									rows="2"
									placeholder="Notas adicionales u observaciones…"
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
								formulario.nombre.trim() === ''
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

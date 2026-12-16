<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { Modal } from 'bootstrap'
import {
	perfil,
	user,
	esAdmin,
	puedeCerrarInformes,
	listarUsuarios,
	buscarDocumentos,
	mesActual,
	nombreMes,
	informesDelMes,
	pendientesDe,
	crearPendiente,
	marcarHecho,
	marcarPendiente,
	eliminarPendiente,
	asignacionesDeUsuario,
	marcarAsignacion,
	refrescarPendientes,
} from '@db'
import { PageHeader, EmptyState, Icon } from '@components'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'
import { fechaLarga, fechaCorta, hoyISO } from '@/assets/js/fechas.js'

// Lista personal de pendientes: las conferencias (asignaciones de la
// agenda) y los informes de grupo se derivan de su colección de origen;
// las tareas libres las asigna el administrador.
const pestana = ref('conferencias')
const asignaciones = ref([])
const informesMes = ref([])
const tareas = ref([])
const grupos = ref([])
const usuarios = ref([])
const cargando = ref(true)
const procesando = ref(false)
const mostrarHechas = ref(false)

const mes = mesActual()

const nuevaTarea = ref({
	titulo: '',
	detalle: '',
	fechaLimite: '',
	uidDestino: '',
})

const uid = computed(() => perfil.value?.uid || user.value?.uid || null)

const pendienteTareas = computed(() =>
	tareas.value.filter((t) => t.estado !== 'hecho')
)
const tareasHechas = computed(() =>
	tareas.value.filter((t) => t.estado === 'hecho')
)

// conferencias: solo las asignaciones que tienen cuenta vinculada llevan `uid`
const misAsignaciones = computed(() =>
	[...asignaciones.value].sort((a, b) =>
		a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0
	)
)
const conferenciasPendientes = computed(() =>
	misAsignaciones.value.filter((a) => (a.estado || 'pendiente') === 'pendiente')
)
const conferenciasHechas = computed(() =>
	misAsignaciones.value.filter((a) => a.estado === 'hecho')
)

// mis grupos como responsable + informes donde quedé registrado
const misGrupos = computed(() =>
	grupos.value.filter(
		(grupo) => grupo.responsableUid && grupo.responsableUid === uid.value
	)
)

const informesPendientes = computed(() => {
	const items = []
	const vistos = new Set()
	for (const grupo of misGrupos.value) {
		const informe = informesMes.value.find(
			(item) => Number(item.grupo) === Number(grupo.numero)
		)
		vistos.add(Number(grupo.numero))
		if (!informe) {
			items.push({ grupo: Number(grupo.numero), informe: null, estado: 'sin' })
		} else if (informe.estado !== 'cerrado') {
			items.push({ grupo: Number(grupo.numero), informe, estado: 'borrador' })
		}
	}
	for (const informe of informesMes.value) {
		const numero = Number(informe.grupo)
		if (
			!vistos.has(numero) &&
			(informe.responsableUids || []).includes(uid.value) &&
			informe.estado !== 'cerrado'
		) {
			items.push({ grupo: numero, informe, estado: informe.estado })
		}
	}
	return items.sort((a, b) => a.grupo - b.grupo)
})

// informes abiertos del mes que aún debe archivar la secretaría
const porCerrar = computed(() =>
	informesMes.value.filter((informe) => informe.estado !== 'cerrado')
)

const totalPendientes = computed(
	() =>
		conferenciasPendientes.value.length +
		informesPendientes.value.length +
		pendienteTareas.value.length
)

const pestañas = computed(() => {
	const lista = [
		{ id: 'conferencias', nombre: 'Conferencias', cantidad: conferenciasPendientes.value.length },
		{ id: 'informes', nombre: 'Informes', cantidad: informesPendientes.value.length },
		{ id: 'tareas', nombre: 'Otras tareas', cantidad: pendienteTareas.value.length },
	]
	if (puedeCerrarInformes.value) {
		lista.push({ id: 'cerrar', nombre: 'Por cerrar', cantidad: porCerrar.value.length })
	}
	return lista
})

const usuariosActivos = computed(() => usuarios.value.filter((c) => c.activo))

function estaVencida(tarea) {
	return (
		tarea.estado !== 'hecho' &&
		tarea.fechaLimite &&
		String(tarea.fechaLimite) < hoyISO()
	)
}

/* ---------- acciones ---------- */

async function alternarAsignacion(asignacion) {
	const estado = (asignacion.estado || 'pendiente') === 'pendiente' ? 'hecho' : 'pendiente'
	procesando.value = true
	try {
		await marcarAsignacion(asignacion.id, estado)
		asignacion.estado = estado
		notificar(
			estado === 'hecho' ? 'Conferencia marcada ✔' : 'Conferencia pendiente ↩',
			estado === 'hecho'
				? `${fechaLarga(asignacion.fecha)} — ${asignacion.congregacion}`
				: 'Vuelve a la lista de pendientes.'
		)
		// el punto de la barra superior se actualiza
		refrescarPendientes()
	} catch (err) {
		console.error(err)
		notificar('No se pudo actualizar 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		procesando.value = false
	}
}

async function alternarTarea(tarea) {
	procesando.value = true
	try {
		if (tarea.estado === 'hecho') {
			await marcarPendiente(tarea.id)
			tarea.estado = 'pendiente'
			tarea.completadoEn = null
		} else {
			await marcarHecho(tarea.id)
			tarea.estado = 'hecho'
		}
		refrescarPendientes()
	} catch (err) {
		console.error(err)
		notificar('No se pudo actualizar 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		procesando.value = false
	}
}

async function borrarTarea(tarea) {
	const confirmado = await confirmar({
		titulo: 'Eliminar tarea',
		mensaje: `¿Seguro que quieres eliminar "${tarea.titulo}"? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return
	try {
		await eliminarPendiente(tarea.id)
		tareas.value = tareas.value.filter((item) => item.id !== tarea.id)
		refrescarPendientes()
		notificar('Tarea eliminada 🗑', 'La tarea ya no aparece en la lista.', 'eliminar')
	} catch (err) {
		console.error(err)
		notificar('No se pudo eliminar 🚫', 'Inténtalo de nuevo.', true)
	}
}

function modalNuevaTarea() {
	return Modal.getOrCreateInstance(document.getElementById('modal-nueva-tarea'))
}

function abrirNuevaTarea() {
	nuevaTarea.value = { titulo: '', detalle: '', fechaLimite: '', uidDestino: '' }
	modalNuevaTarea().show()
}

async function guardarNuevaTarea() {
	if (procesando.value) return
	procesando.value = true
	try {
		const creada = await crearPendiente(nuevaTarea.value)
		tareas.value = [creada, ...tareas.value]
		modalNuevaTarea().hide()
		notificar('Tarea asignada ✔', `"${creada.titulo}" quedó en la lista del usuario.`)
		nuevaTarea.value = { titulo: '', detalle: '', fechaLimite: '', uidDestino: '' }
		refrescarPendientes()
	} catch (err) {
		console.error(err)
		notificar('No se pudo crear la tarea 🚫', err.message || 'Inténtalo de nuevo.', true)
	} finally {
		procesando.value = false
	}
}

/* ---------- carga ---------- */

async function cargar() {
	if (!uid.value) return
	cargando.value = true
	try {
		const [listaAsignaciones, listaTareas, listaGrupos, listaInformes] =
			await Promise.all([
				asignacionesDeUsuario(uid.value),
				pendientesDe(uid.value),
				buscarDocumentos('grupos'),
				informesDelMes(mes),
			])
		asignaciones.value = listaAsignaciones || []
		tareas.value = listaTareas || []
		grupos.value = listaGrupos || []
		informesMes.value = listaInformes || []
		if (esAdmin.value) {
			usuarios.value = (await listarUsuarios()) || []
		}
		// el punto de la barra superior queda al día con lo que se ve aquí
		await refrescarPendientes()
	} catch (err) {
		console.error(err)
		notificar(
			'No se pudieron cargar tus pendientes 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

watch(uid, (valor) => {
	if (valor) cargar()
})

onMounted(() => {
	if (uid.value) cargar()
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Personal"
			titulo="Mis pendientes"
			descripcion="Tus conferencias, tus informes de grupo y las tareas asignadas en un solo lugar. Marca cada cosa cuando la termines."
		>
			<span class="vr-chip">
				<Icon nombre="check" :tamano="14" />
				{{ totalPendientes }} {{ totalPendientes === 1 ? 'pendiente' : 'pendientes' }}
			</span>
		</PageHeader>

		<div v-if="cargando" class="vr-panel">
			<div v-for="n in 4" :key="n" class="d-flex align-items-center gap-3 py-2">
				<div class="vr-skeleton" style="width: 2rem; height: 2rem; border-radius: 999px"></div>
				<div class="flex-grow-1">
					<div class="vr-skeleton mb-2" style="height: 0.8rem; width: 35%"></div>
					<div class="vr-skeleton" style="height: 0.7rem; width: 55%"></div>
				</div>
			</div>
		</div>

		<template v-else>
			<!-- resumen -->
			<section class="vr-stats" aria-label="Resumen de pendientes">
				<button
					type="button"
					class="vr-stat text-start"
					:class="{ 'vr-stat-activo': pestana === 'conferencias' }"
					@click="pestana = 'conferencias'"
				>
					<span class="vr-stat-label">Conferencias</span>
					<strong class="vr-stat-value">{{ conferenciasPendientes.length }}</strong>
					<span class="vr-stat-hint">asignaciones de la agenda</span>
				</button>
				<button
					type="button"
					class="vr-stat text-start"
					:class="{ 'vr-stat-activo': pestana === 'informes' }"
					@click="pestana = 'informes'"
				>
					<span class="vr-stat-label">Informes</span>
					<strong class="vr-stat-value">{{ informesPendientes.length }}</strong>
					<span class="vr-stat-hint">grupos a cargo en {{ nombreMes(mes) }}</span>
				</button>
				<button
					type="button"
					class="vr-stat text-start"
					:class="{ 'vr-stat-activo': pestana === 'tareas' }"
					@click="pestana = 'tareas'"
				>
					<span class="vr-stat-label">Otras tareas</span>
					<strong class="vr-stat-value">{{ pendienteTareas.length }}</strong>
					<span class="vr-stat-hint">asignadas por el admin</span>
				</button>
				<button
					v-if="puedeCerrarInformes"
					type="button"
					class="vr-stat text-start"
					:class="{ 'vr-stat-activo': pestana === 'cerrar' }"
					@click="pestana = 'cerrar'"
				>
					<span class="vr-stat-label">Por cerrar</span>
					<strong class="vr-stat-value">{{ porCerrar.length }}</strong>
					<span class="vr-stat-hint">informes del mes sin archivar</span>
				</button>
			</section>

			<!-- pestañas -->
			<ul class="nav nav-pills mt-4 mb-3 vr-tabs" role="tablist">
				<li v-for="item in pestañas" :key="item.id" class="nav-item">
					<button
						type="button"
						class="nav-link"
						:class="{ active: pestana === item.id }"
						@click="pestana = item.id"
					>
						{{ item.nombre }}
						<span
							v-if="item.cantidad"
							class="badge text-bg-secondary ms-1"
						>
							{{ item.cantidad }}
						</span>
					</button>
				</li>
			</ul>

			<!-- conferencias -->
			<section v-if="pestana === 'conferencias'" class="vr-panel">
				<div class="vr-section-head mb-3">
					<div>
						<p class="vr-eyebrow mb-1">Agenda</p>
						<h2 class="h5 mb-0">Mis conferencias y asignaciones</h2>
					</div>
					<RouterLink to="/agenda" class="btn btn-light btn-sm">Ver agenda</RouterLink>
				</div>

				<EmptyState
					v-if="misAsignaciones.length === 0"
					icono="calendar"
					titulo="No tienes asignaciones"
					mensaje="Cuando te asignen una congregación en la agenda y tu persona tenga cuenta vinculada, aparecerá aquí."
				/>

				<template v-else>
					<div class="vr-tasks">
						<article
							v-for="asignacion in conferenciasPendientes"
							:key="asignacion.id"
							class="vr-task"
						>
							<span class="vr-task-check text-warning">
								<Icon nombre="circle" :tamano="18" />
							</span>
							<div class="vr-task-body">
								<p class="vr-task-title">
									{{ asignacion.congregacion }}
								</p>
								<p class="vr-task-meta">
									{{ fechaLarga(asignacion.fecha) }}
									<span v-if="asignacion.comentario">
										· {{ asignacion.comentario }}
									</span>
								</p>
							</div>
							<button
								type="button"
								class="btn btn-sm btn-outline-success"
								:disabled="procesando"
								@click="alternarAsignacion(asignacion)"
							>
								<Icon nombre="check" :tamano="14" class="me-1" />
								Marcar hecha
							</button>
						</article>
					</div>

					<button
						v-if="conferenciasHechas.length"
						type="button"
						class="btn btn-link btn-sm mt-3 px-0"
						@click="mostrarHechas = !mostrarHechas"
					>
						{{ mostrarHechas ? 'Ocultar' : 'Ver' }} conferencias hechas ({{
							conferenciasHechas.length
						}})
					</button>

					<div v-if="mostrarHechas" class="vr-tasks mt-2">
						<article
							v-for="asignacion in conferenciasHechas"
							:key="asignacion.id"
							class="vr-task vr-task-hecha"
						>
							<span class="vr-task-check text-success">
								<Icon nombre="check" :tamano="18" />
							</span>
							<div class="vr-task-body">
								<p class="vr-task-title">
									{{ asignacion.congregacion }}
								</p>
								<p class="vr-task-meta">{{ fechaLarga(asignacion.fecha) }}</p>
							</div>
							<button
								type="button"
								class="btn btn-sm btn-light"
								:disabled="procesando"
								@click="alternarAsignacion(asignacion)"
							>
								Reabrir
							</button>
						</article>
					</div>
				</template>
			</section>

			<!-- informes -->
			<section v-else-if="pestana === 'informes'" class="vr-panel">
				<div class="vr-section-head mb-3">
					<div>
						<p class="vr-eyebrow mb-1">{{ nombreMes(mes) }}</p>
						<h2 class="h5 mb-0">Informes de mis grupos</h2>
					</div>
					<RouterLink to="/informes" class="btn btn-light btn-sm">
						Archivo de informes
					</RouterLink>
				</div>

				<EmptyState
					v-if="informesPendientes.length === 0"
					icono="chart"
					titulo="¡Todo al día!"
					mensaje="No eres responsable de ningún informe pendiente este mes. Cuando te asignen un grupo, su informe aparecerá aquí."
				/>

				<div v-else class="vr-tasks">
					<article
						v-for="item in informesPendientes"
						:key="item.grupo"
						class="vr-task"
					>
						<span class="vr-task-check text-warning">
							<Icon :nombre="item.estado === 'sin' ? 'alert' : 'edit'" :tamano="18" />
						</span>
						<div class="vr-task-body">
							<p class="vr-task-title">Informe del grupo {{ item.grupo }}</p>
							<p class="vr-task-meta">
								{{
									item.estado === 'sin'
										? `Aún no se inicia el informe de ${nombreMes(mes)}`
										: 'Borrador sin cerrar'
								}}
							</p>
						</div>
						<RouterLink
							:to="`/grupos/${item.grupo}?mes=${mes}`"
							class="btn btn-sm btn-primary"
						>
							{{ item.estado === 'sin' ? 'Iniciar' : 'Abrir' }}
						</RouterLink>
					</article>
				</div>

				<p class="text-secondary small mt-3 mb-0">
					<Icon nombre="info" :tamano="14" class="me-1" />
					Cuando el secretario (SC) cierre el mes, este pendiente desaparece
					solo.
				</p>
			</section>

			<!-- otras tareas -->
			<section v-else-if="pestana === 'tareas'" class="vr-panel">
				<div class="vr-section-head mb-3">
					<div>
						<p class="vr-eyebrow mb-1">Asignadas</p>
						<h2 class="h5 mb-0">Otras tareas</h2>
					</div>
					<button
						v-if="esAdmin"
						type="button"
						class="btn btn-primary btn-sm"
						@click="abrirNuevaTarea()"
					>
						<Icon nombre="plus" :tamano="15" class="me-1" />
						Asignar tarea
					</button>
				</div>

				<EmptyState
					v-if="tareas.length === 0"
					icono="check"
					titulo="No tienes tareas asignadas"
					mensaje="Cuando el administrador te asigne una tarea (preparar un discurso, revisar algo, etc.), aparecerá aquí."
				/>

				<template v-else>
					<div class="vr-tasks">
						<article
							v-for="tarea in pendienteTareas"
							:key="tarea.id"
							class="vr-task"
							:class="{ 'vr-task-vencida': estaVencida(tarea) }"
						>
							<span class="vr-task-check text-warning">
								<Icon nombre="circle" :tamano="18" />
							</span>
							<div class="vr-task-body">
								<p class="vr-task-title">{{ tarea.titulo }}</p>
								<p class="vr-task-meta">
									<span v-if="tarea.detalle">{{ tarea.detalle }} · </span>
									{{
										tarea.fechaLimite
											? `Para el ${fechaCorta(tarea.fechaLimite)}`
											: 'Sin fecha límite'
									}}
									<span v-if="tarea.creadorNombre">
										· Asignada por {{ tarea.creadorNombre }}
									</span>
								</p>
							</div>
							<div class="d-flex gap-1">
								<button
									type="button"
									class="btn btn-sm btn-outline-success"
									:disabled="procesando"
									@click="alternarTarea(tarea)"
								>
									<Icon nombre="check" :tamano="14" class="me-1" />
									Hecho
								</button>
								<button
									v-if="esAdmin || tarea.creadoPor === uid"
									type="button"
									class="btn btn-sm btn-outline-danger"
									@click="borrarTarea(tarea)"
									aria-label="Eliminar tarea"
								>
									<Icon nombre="trash" :tamano="14" />
								</button>
							</div>
						</article>
					</div>

					<button
						v-if="tareasHechas.length"
						type="button"
						class="btn btn-link btn-sm mt-3 px-0"
						@click="mostrarHechas = !mostrarHechas"
					>
						{{ mostrarHechas ? 'Ocultar' : 'Ver' }} tareas hechas ({{
							tareasHechas.length
						}})
					</button>

					<div v-if="mostrarHechas" class="vr-tasks mt-2">
						<article
							v-for="tarea in tareasHechas"
							:key="tarea.id"
							class="vr-task vr-task-hecha"
						>
							<span class="vr-task-check text-success">
								<Icon nombre="check" :tamano="18" />
							</span>
							<div class="vr-task-body">
								<p class="vr-task-title">{{ tarea.titulo }}</p>
								<p v-if="tarea.detalle" class="vr-task-meta">
									{{ tarea.detalle }}
								</p>
							</div>
							<button
								type="button"
								class="btn btn-sm btn-light"
								:disabled="procesando"
								@click="alternarTarea(tarea)"
							>
								Reabrir
							</button>
						</article>
					</div>
				</template>
			</section>

			<!-- por cerrar (secretario o admin) -->
			<section v-else-if="pestana === 'cerrar'" class="vr-panel">
				<div class="vr-section-head mb-3">
					<div>
						<p class="vr-eyebrow mb-1">Secretaría</p>
						<h2 class="h5 mb-0">Informes por archivar</h2>
					</div>
					<RouterLink to="/informes" class="btn btn-light btn-sm">
						Ver el mes
					</RouterLink>
				</div>

				<EmptyState
					v-if="porCerrar.length === 0"
					icono="folder"
					titulo="Todo archivado"
					mensaje="Todos los informes de este mes ya fueron cerrados."
				/>

				<div v-else class="vr-tasks">
					<article
						v-for="informe in porCerrar"
						:key="informe.id"
						class="vr-task"
					>
						<span class="vr-task-check text-warning">
							<Icon nombre="folder" :tamano="18" />
						</span>
						<div class="vr-task-body">
							<p class="vr-task-title">Informe del grupo {{ informe.grupo }}</p>
							<p class="vr-task-meta">
								Borrador · {{ informe.totales?.personas ?? 0 }} personas ·
								{{ informe.totales?.estudios ?? 0 }} estudios
							</p>
						</div>
						<RouterLink
							:to="`/grupos/${informe.grupo}?mes=${informe.mes}`"
							class="btn btn-sm btn-primary"
						>
							Revisar y cerrar
						</RouterLink>
					</article>
				</div>
			</section>
		</template>

		<!-- modal nueva tarea (solo admin) -->
		<div
			id="modal-nueva-tarea"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardarNuevaTarea()">
					<div class="modal-header">
						<div>
							<p class="vr-eyebrow mb-1">Nueva</p>
							<h2 class="modal-title fs-5">Asignar tarea</h2>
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
							<label for="tarea-titulo" class="form-label">Título</label>
							<input
								id="tarea-titulo"
								v-model="nuevaTarea.titulo"
								type="text"
								class="form-control"
								placeholder="Ej: Preparar el discurso de la reunión"
								required
							/>
						</div>
						<div class="mb-3">
							<label for="tarea-detalle" class="form-label">
								Detalles (opcional)
							</label>
							<textarea
								id="tarea-detalle"
								v-model="nuevaTarea.detalle"
								class="form-control"
								rows="2"
								placeholder="Información adicional"
							></textarea>
						</div>
						<div class="row g-3">
							<div class="col-12 col-sm-6">
								<label for="tarea-fecha" class="form-label">
									Fecha límite
								</label>
								<input
									id="tarea-fecha"
									v-model="nuevaTarea.fechaLimite"
									type="date"
									class="form-control"
								/>
							</div>
							<div class="col-12 col-sm-6">
								<label for="tarea-usuario" class="form-label">Para</label>
								<select
									id="tarea-usuario"
									v-model="nuevaTarea.uidDestino"
									class="form-select"
									required
								>
									<option value="" disabled>Elige un usuario</option>
									<option
										v-for="cuenta in usuariosActivos"
										:key="cuenta.id"
										:value="cuenta.id"
									>
										{{ cuenta.nombre }}
									</option>
								</select>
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
							:disabled="procesando || !nuevaTarea.titulo.trim() || !nuevaTarea.uidDestino"
						>
							{{ procesando ? 'Asignando…' : 'Asignar tarea' }}
						</button>
					</div>
				</form>
			</div>
		</div>
	</div>
</template>

<style scoped>
.vr-stats {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
	gap: 0.9rem;
}

.vr-stat {
	display: flex;
	flex-direction: column;
	padding: 1.1rem 1.2rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
	color: var(--vr-text);
	cursor: pointer;
	transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.vr-stat:hover {
	border-color: var(--vr-border-strong);
}

.vr-stat-activo {
	border-color: var(--vr-accent);
	box-shadow: var(--vr-ring);
}

.vr-stat-label {
	color: var(--vr-muted);
	font-size: 0.72rem;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
}

.vr-stat-value {
	margin-top: 0.35rem;
	font-size: clamp(1.7rem, 3vw, 2.2rem);
	font-weight: 700;
	letter-spacing: -0.04em;
	line-height: 1;
}

.vr-stat-hint {
	margin-top: 0.4rem;
	color: var(--vr-muted);
	font-size: 0.76rem;
}

.vr-tabs .nav-link {
	border-radius: 999px;
	color: var(--vr-text);
	font-size: 0.9rem;
}

.vr-tabs .nav-link.active {
	background: var(--vr-accent);
}

.vr-tasks {
	display: flex;
	flex-direction: column;
	gap: 0.6rem;
}

.vr-task {
	display: flex;
	align-items: center;
	gap: 0.85rem;
	padding: 0.8rem 0.95rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface-2);
}

.vr-task-vencida {
	border-color: #dc3545;
}

.vr-task-hecha {
	opacity: 0.7;
}

.vr-task-check {
	display: inline-flex;
	flex: 0 0 auto;
}

.vr-task-body {
	flex: 1;
	min-width: 0;
}

.vr-task-title {
	margin: 0;
	font-size: 0.94rem;
	font-weight: 620;
}

.vr-task-meta {
	margin: 0.15rem 0 0;
	color: var(--vr-muted);
	font-size: 0.8rem;
}

@media (max-width: 575.98px) {
	.vr-stats {
		grid-template-columns: 1fr;
	}

	.vr-task {
		flex-wrap: wrap;
	}
}
</style>

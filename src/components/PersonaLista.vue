<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { RouterLink } from 'vue-router'
import {
	collection,
	doc,
	query,
	where,
	getDocs,
	addDoc,
	updateDoc,
	deleteDoc,
	serverTimestamp,
} from 'firebase/firestore'
import { Modal } from 'bootstrap'
import {
	db,
	user,
	esAdmin,
	puedeEditarAgenda,
	listarUsuarios,
	buscarDocumentos,
	guardarActualizarDocumento,
	actualizarDocumento,
	eliminarDocumento,
	refrescarPendientes,
} from '@db'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'
import { abrirWhatsApp, mensajeAsignacion } from '@/assets/js/whatsapp.js'
import {
	fechaLarga,
	hoyISO,
	pasada,
	compararFechas,
} from '@/assets/js/fechas.js'
import {
	PageHeader,
	EmptyState,
	AgendaNav,
	CalendarioAgenda,
	Icon,
} from '@components'

const props = defineProps({
	tipo: { type: String, required: true },
	titulo: { type: String, required: true },
	descripcion: { type: String, default: '' },
	icono: { type: String, default: 'user' },
	singular: { type: String, default: 'persona' },
})

const TONOS = ['accent', 'blue', 'amber', 'violet', 'teal', 'rose']

const personas = ref([])
const asignaciones = ref([])
const cargando = ref(true)
const vista = ref('calendario')
const personaFiltro = ref('')
const busqueda = ref('')
const guardando = ref(false)
const guardandoAsignacion = ref(false)
const modoAsignacion = ref('nuevo')
const detalle = ref(null)
const calendarioRef = ref(null)

const nuevo = ref({ nombre: '', telefono: '' })
const enEdicion = ref({ id: '', nombre: '', telefono: '' })
const formAsignacion = ref({
	id: null,
	personaId: '',
	fecha: '',
	congregacion: '',
	comentario: '',
})
// correo de la cuenta vinculada (solo los administradores pueden leerlo)
const cuentas = ref({})

const mapaPersonas = computed(() => {
	const mapa = new Map()
	personas.value.forEach((persona, indice) => {
		mapa.set(persona.id, {
			...persona,
			tono: TONOS[indice % TONOS.length],
		})
	})
	return mapa
})

const proximasPorPersona = computed(() => {
	const hoy = hoyISO()
	const conteo = new Map()
	for (const asignacion of asignaciones.value) {
		if (!asignacion.fecha || asignacion.fecha < hoy) continue
		conteo.set(
			asignacion.personaId,
			(conteo.get(asignacion.personaId) || 0) + 1
		)
	}
	return conteo
})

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

const eventosCalendario = computed(() => {
	const filtradasAsignaciones = personaFiltro.value
		? asignaciones.value.filter((a) => a.personaId === personaFiltro.value)
		: asignaciones.value

	return filtradasAsignaciones.map((asignacion) => {
		const persona = mapaPersonas.value.get(asignacion.personaId)
		const nombrePersona = persona?.nombre || 'Sin asignar'
		const soloUnaPersona = Boolean(personaFiltro.value)

		return {
			id: asignacion.id,
			fecha: asignacion.fecha,
			titulo: soloUnaPersona ? asignacion.congregacion : nombrePersona,
			subtitulo: soloUnaPersona
				? asignacion.comentario || ''
				: asignacion.congregacion,
			etiqueta: asignacion.estado === 'hecho' ? 'Hecha' : '',
			tono: persona?.tono || 'accent',
			raw: {
				...asignacion,
				persona,
				personaNombre: nombrePersona,
			},
		}
	})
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

function modalAsignacion() {
	return Modal.getOrCreateInstance(
		document.getElementById(`asignacion-modal-${props.tipo}`)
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

async function cargarAsignaciones() {
	const consulta = query(
		collection(db, 'asignaciones'),
		where('tipo', '==', props.tipo)
	)
	const snapshot = await getDocs(consulta)
	const lista = []
	snapshot.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	asignaciones.value = lista.sort((a, b) => compararFechas(a.fecha, b.fecha))
}

async function cargar() {
	cargando.value = true
	try {
		const [listaPersonas] = await Promise.all([
			buscarDocumentos(props.tipo),
			cargarAsignaciones(),
		])
		personas.value = (listaPersonas || []).sort((a, b) =>
			String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
		)
		await cargarCuentas()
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

/* ---------- gestión de personas ---------- */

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

/* ---------- gestión de asignaciones desde el calendario ---------- */

function abrirDetalle(asignacion) {
	detalle.value = asignacion
}

function cerrarDetalle() {
	detalle.value = null
}

function abrirNuevaAsignacion(fechaPreseleccionada = '') {
	if (personas.value.length === 0) {
		notificar(
			`Primero agrega un ${props.singular}`,
			`Necesitas tener al menos un ${props.singular} registrado para crear asignaciones.`,
			true
		)
		return
	}
	cerrarDetalle()
	modoAsignacion.value = 'nuevo'
	formAsignacion.value = {
		id: null,
		personaId: personaFiltro.value || '',
		fecha: typeof fechaPreseleccionada === 'string' ? fechaPreseleccionada : '',
		congregacion: '',
		comentario: '',
	}
	modalAsignacion().show()
}

function abrirEditarAsignacion(asignacion) {
	cerrarDetalle()
	modoAsignacion.value = 'editar'
	formAsignacion.value = {
		id: asignacion.id,
		personaId: asignacion.personaId || '',
		fecha: asignacion.fecha || '',
		congregacion: asignacion.congregacion || '',
		comentario: asignacion.comentario || '',
	}
	modalAsignacion().show()
}

async function guardarAsignacion() {
	if (guardandoAsignacion.value) return
	const personaId = formAsignacion.value.personaId
	const fecha = formAsignacion.value.fecha
	const congregacion = formAsignacion.value.congregacion.trim()
	if (!personaId || !fecha || !congregacion) return

	const persona = mapaPersonas.value.get(personaId)

	guardandoAsignacion.value = true
	try {
		if (modoAsignacion.value === 'editar') {
			await updateDoc(doc(db, 'asignaciones', formAsignacion.value.id), {
				personaId,
				uid: persona?.usuarioUid || null,
				fecha,
				congregacion,
				comentario: formAsignacion.value.comentario.trim(),
			})
			notificar(
				'Asignación actualizada ✔',
				`${fechaLarga(fecha)} — ${congregacion}`
			)
		} else {
			await addDoc(collection(db, 'asignaciones'), {
				tipo: props.tipo,
				personaId,
				uid: persona?.usuarioUid || null,
				estado: 'pendiente',
				fecha,
				congregacion,
				comentario: formAsignacion.value.comentario.trim(),
				creadoEn: serverTimestamp(),
				creadoPor: user.value?.uid || null,
			})
			notificar(
				'Asignación guardada ✔',
				`${fechaLarga(fecha)} — ${congregacion}`
			)
		}
		modalAsignacion().hide()
		await cargarAsignaciones()
		refrescarPendientes()
		calendarioRef.value?.irAFecha(fecha)
	} catch (error) {
		console.error(error)
		notificar(
			'No se pudo guardar 🚫',
			'Ocurrió un error, inténtalo de nuevo.',
			true
		)
	} finally {
		guardandoAsignacion.value = false
	}
}

async function eliminarAsignacion(asignacion) {
	cerrarDetalle()
	const confirmado = await confirmar({
		titulo: 'Eliminar asignación',
		mensaje: `¿Seguro que quieres eliminar la asignación de ${asignacion.personaNombre} del ${fechaLarga(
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
	const persona = asignacion.persona || mapaPersonas.value.get(asignacion.personaId)
	if (!persona?.telefono) {
		notificar(
			'Sin número de teléfono 📵',
			`Agrega el celular de ${persona?.nombre || 'esta persona'} en la lista de ${props.titulo.toLowerCase()} para avisarle por WhatsApp.`,
			true
		)
		return
	}
	abrirWhatsApp(persona.telefono, mensajeAsignacion(asignacion, persona.nombre))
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
				v-if="puedeEditarAgenda && personas.length > 0 && vista === 'calendario'"
				type="button"
				class="btn btn-primary btn-sm"
				@click="abrirNuevaAsignacion()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Nueva asignación
			</button>
			<button
				v-if="user?.uid"
				type="button"
				class="btn btn-sm"
				:class="
					puedeEditarAgenda && personas.length > 0 && vista === 'calendario'
						? 'btn-light'
						: 'btn-primary'
				"
				@click="abrirNuevo()"
			>
				<Icon nombre="plus" :tamano="15" class="me-1" />
				Agregar {{ singular }}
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
					:class="{ active: vista === 'personas' }"
					@click="vista = 'personas'"
				>
					<Icon nombre="users" :tamano="14" />
					{{ titulo }}
				</button>
			</div>
		</div>

		<!-- Cargando -->
		<div v-if="cargando" class="vr-panel">
			<div class="d-flex align-items-center gap-3">
				<div class="vr-skeleton" style="width: 3.5rem; height: 3.5rem; border-radius: 12px"></div>
				<div class="flex-grow-1">
					<div class="vr-skeleton mb-2" style="height: 0.9rem; width: 40%"></div>
					<div class="vr-skeleton" style="height: 0.75rem; width: 65%"></div>
				</div>
			</div>
		</div>

		<!-- Vista Calendario general (estilo Google Calendar) -->
		<template v-else-if="vista === 'calendario'">
			<CalendarioAgenda
				ref="calendarioRef"
				:eventos="eventosCalendario"
				:puede-crear="puedeEditarAgenda && personas.length > 0"
				texto-crear="Nueva asignación"
				@seleccionar="(ev) => abrirDetalle(ev.raw)"
				@crear="(fecha) => abrirNuevaAsignacion(fecha)"
			>
				<template #filtros>
					<select
						v-if="personas.length > 0"
						v-model="personaFiltro"
						class="form-select form-select-sm vr-cal-person-filter"
						:aria-label="`Filtrar por ${singular}`"
					>
						<option value="">Todos los {{ titulo.toLowerCase() }}</option>
						<option
							v-for="persona in personas"
							:key="persona.id"
							:value="persona.id"
						>
							{{ persona.nombre }}
						</option>
					</select>
					<RouterLink
						v-if="personaFiltro"
						:to="`/agenda/${tipo}/${personaFiltro}`"
						class="btn btn-light btn-sm"
					>
						Agenda personal
						<Icon nombre="chevron-right" :tamano="14" class="ms-1" />
					</RouterLink>
				</template>
			</CalendarioAgenda>
		</template>

		<!-- Vista Personas (directorio y agendas individuales) -->
		<template v-else>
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

			<EmptyState
				v-if="personas.length === 0"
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
								{{
									proximasPorPersona.get(persona.id)
										? `${proximasPorPersona.get(persona.id)} ${
												proximasPorPersona.get(persona.id) === 1
													? 'asignación próxima'
													: 'asignaciones próximas'
										  }`
										: 'Ver agenda'
								}}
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
		</template>

		<!-- Modal detalle de asignación al pulsar en el calendario -->
		<div v-if="detalle">
			<div class="modal-backdrop fade show" @click="cerrarDetalle()"></div>
			<div
				class="modal fade show d-block"
				tabindex="-1"
				role="dialog"
				aria-modal="true"
				:aria-labelledby="`detalle-asig-${tipo}`"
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
								<h2 :id="`detalle-asig-${tipo}`" class="modal-title fs-5">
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
										<Icon :nombre="icono" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">
											{{ singular.charAt(0).toUpperCase() + singular.slice(1) }}
										</span>
										<span class="vr-detail-value">
											<RouterLink
												v-if="detalle.personaId"
												:to="`/agenda/${tipo}/${detalle.personaId}`"
												class="fw-semibold text-decoration-none"
												@click="cerrarDetalle()"
											>
												{{ detalle.personaNombre }}
											</RouterLink>
											<template v-else>{{ detalle.personaNombre }}</template>
										</span>
									</div>
								</li>

								<li class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="calendar" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Fecha</span>
										<span class="vr-detail-value">{{ fechaLarga(detalle.fecha) }}</span>
									</div>
								</li>

								<li v-if="detalle.persona?.telefono" class="vr-detail-row">
									<span class="vr-detail-icon">
										<Icon nombre="phone" :tamano="16" />
									</span>
									<div>
										<span class="vr-detail-label">Teléfono</span>
										<span class="vr-detail-value">{{ detalle.persona.telefono }}</span>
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
									@click="abrirEditarAsignacion(detalle)"
								>
									<Icon nombre="edit" :tamano="14" class="me-1" />
									Editar
								</button>
								<button
									type="button"
									class="btn btn-outline-danger btn-sm"
									@click="eliminarAsignacion(detalle)"
								>
									<Icon nombre="trash" :tamano="14" class="me-1" />
									Eliminar
								</button>
							</div>
							<RouterLink
								v-if="detalle.personaId"
								:to="`/agenda/${tipo}/${detalle.personaId}`"
								class="btn btn-light btn-sm"
								@click="cerrarDetalle()"
							>
								Ver su agenda
							</RouterLink>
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
			:id="`asignacion-modal-${tipo}`"
			class="modal fade vr-modal"
			tabindex="-1"
			aria-hidden="true"
		>
			<div class="modal-dialog modal-dialog-centered">
				<form class="modal-content" @submit.prevent="guardarAsignacion()">
					<div class="modal-header">
						<div>
							<p class="vr-eyebrow mb-1">
								{{ modoAsignacion === 'editar' ? 'Editar' : 'Nueva' }}
							</p>
							<h2 class="modal-title fs-5">
								{{
									modoAsignacion === 'editar'
										? 'Editar asignación'
										: 'Nueva asignación'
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
							<div class="col-12">
								<label :for="`asig-persona-${tipo}`" class="form-label">
									{{ singular.charAt(0).toUpperCase() + singular.slice(1) }}
								</label>
								<select
									:id="`asig-persona-${tipo}`"
									v-model="formAsignacion.personaId"
									class="form-select"
									required
								>
									<option value="" disabled>
										Selecciona un {{ singular }}
									</option>
									<option
										v-for="persona in personas"
										:key="persona.id"
										:value="persona.id"
									>
										{{ persona.nombre }}
									</option>
								</select>
							</div>
							<div class="col-12 col-sm-5">
								<label :for="`asig-fecha-${tipo}`" class="form-label">Fecha</label>
								<input
									:id="`asig-fecha-${tipo}`"
									v-model="formAsignacion.fecha"
									type="date"
									class="form-control"
									required
									v-calendario
								/>
							</div>
							<div class="col-12 col-sm-7">
								<label :for="`asig-congregacion-${tipo}`" class="form-label">
									Congregación
								</label>
								<input
									:id="`asig-congregacion-${tipo}`"
									v-model="formAsignacion.congregacion"
									type="text"
									class="form-control"
									placeholder="Nombre de la congregación"
									required
								/>
							</div>
							<div class="col-12">
								<label :for="`asig-comentario-${tipo}`" class="form-label">
									Comentario
								</label>
								<textarea
									:id="`asig-comentario-${tipo}`"
									v-model="formAsignacion.comentario"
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
								guardandoAsignacion ||
								!formAsignacion.personaId ||
								formAsignacion.fecha === '' ||
								formAsignacion.congregacion.trim() === ''
							"
						>
							<span
								v-if="guardandoAsignacion"
								class="spinner-border spinner-border-sm me-1"
								aria-hidden="true"
							></span>
							{{ guardandoAsignacion ? 'Guardando…' : 'Guardar' }}
						</button>
					</div>
				</form>
			</div>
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
.vr-cal-person-filter {
	width: auto;
	max-width: 14rem;
}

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

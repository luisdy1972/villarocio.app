<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import {
	user,
	perfil,
	esAdmin,
	esSecretario,
	puedeCerrarInformes,
	listarUsuarios,
	buscarDocumentos,
	guardarActualizarDocumento,
	actualizarDocumento,
	eliminarDocumento,
	mesActual,
	nombreMes,
	ultimosMeses,
	buscarInforme,
	iniciarInforme,
	guardarInforme,
	cambiarEstadoInforme,
	calcularTotales,
	refrescarPendientes,
} from '@db'

import { PageHeader, EmptyState, Icon } from '@components'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'

const route = useRoute()
const numeroGrupo = Number(route.params.numero)

// la ficha del publicador queda en `publicadores`; lo que se reporta cada
// mes (horas, estudios, si entregó informe y la nota) vive en el informe
// del mes: `informes/{grupo}-{mes}`
const publicadores = ref([])
const informe = ref(null)
const detalleLocal = ref([])
const grupo = ref(null)
const gruposDisponibles = ref([])
const usuarios = ref([])
const cargando = ref(true)
const guardandoInforme = ref(false)
const procesando = ref(false)
const transfiriendo = ref(false)
const hayCambios = ref(false)
const nombresEditables = ref(false)

// menú desplegable (...) flotante para no cortarse dentro de la tabla con scroll
const menuAbierto = ref(null) // { fila, tipo, top, left }
// modal de transferencia a otro grupo
const transferencia = ref(null) // { publicadorId, nombre, grupoDestino }

const meses = ultimosMeses(18)
const mes = ref(
	meses.includes(String(route.query.mes)) ? String(route.query.mes) : mesActual()
)

const nuevoPublicador = ref({
	nombre: '',
	bautizado: false,
	anciano: false,
	ministerial: false,
	auxiliar: false,
	regular: false,
})

const esAnonimo = computed(() => !user.value?.uid)

// el informe del mes lo llena el responsable del grupo, el secretario (SC)
// o un administrador
const esResponsable = computed(
	() =>
		Boolean(grupo.value?.responsableUid) &&
		grupo.value.responsableUid === perfil.value?.uid
)
const puedeLlenar = computed(
	() =>
		!esAnonimo.value &&
		(esAdmin.value || esSecretario.value || esResponsable.value)
)
const informeCerrado = computed(() => informe.value?.estado === 'cerrado')
const puedeEditarMes = computed(
	() => puedeLlenar.value && Boolean(informe.value) && !informeCerrado.value
)
// cerrar (archivar) y reabrir el mes es solo del secretario o el admin
const puedeCerrar = computed(
	() => puedeCerrarInformes.value && informe.value?.estado === 'borrador'
)
const puedeReabrir = computed(
	() => puedeCerrarInformes.value && informeCerrado.value
)

const cuenta = (tipo) =>
	publicadores.value.filter((pub) =>
		tipo === 'publicador'
			? !pub.auxiliar && !pub.regular
			: tipo === 'auxiliar'
				? pub.auxiliar
				: pub.regular
	).length

const totalPersonas = computed(() => publicadores.value.length)
const totales = computed(() => calcularTotales(detalleLocal.value))
const sinDatos = computed(() => !cargando.value && publicadores.value.length === 0)

const secciones = computed(() => {
	const porTipo = (tipo) =>
		detalleLocal.value
			.filter((fila) => fila.tipo === tipo)
			.sort((a, b) =>
				String(a.nombre).localeCompare(String(b.nombre), 'es')
			)
	return [
		{
			nombre: 'Publicadores',
			tipo: 'publicador',
			conHoras: false,
			filas: porTipo('publicador'),
		},
		{
			nombre: 'Auxiliares',
			tipo: 'auxiliar',
			conHoras: true,
			filas: porTipo('auxiliar'),
		},
		{
			nombre: 'Regulares',
			tipo: 'regular',
			conHoras: true,
			filas: porTipo('regular'),
		},
	].filter((seccion) => seccion.filas.length > 0)
})

const usuariosActivos = computed(() =>
	usuarios.value.filter((cuenta) => cuenta.activo)
)

const otrosGrupos = computed(() =>
	gruposDisponibles.value.filter((item) => Number(item.numero) !== numeroGrupo)
)

function suma(filas, campo) {
	return filas.reduce((total, fila) => total + Number(fila[campo] || 0), 0)
}

function marcarCambio() {
	if (puedeEditarMes.value) hayCambios.value = true
}

/* ---------- carga ---------- */

async function cargarPublicadores() {
	const res = await buscarDocumentos('publicadores', [
		'grupo',
		'==',
		numeroGrupo,
	])
	publicadores.value = (res || []).sort((a, b) =>
		String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
	)
}

// une la ficha de cada publicador con los datos guardados del mes
function construirFilas() {
	const previo = new Map(
		(informe.value?.detalle || []).map((fila) => [fila.publicadorId, fila])
	)
	detalleLocal.value = publicadores.value.map((pub) => {
		const guardado = previo.get(pub.id) || {}
		return {
			publicadorId: pub.id,
			nombre: pub.nombre || '',
			tipo: pub.auxiliar
				? 'auxiliar'
				: pub.regular
					? 'regular'
					: 'publicador',
			informe: Boolean(guardado.informe),
			horas: Number(guardado.horas || 0),
			estudios: Number(guardado.estudios || 0),
			comentario: guardado.comentario || '',
		}
	})
	hayCambios.value = false
}

async function cargarInforme() {
	informe.value = null
	if (!user.value?.uid) {
		construirFilas()
		return
	}
	try {
		informe.value = await buscarInforme(numeroGrupo, mes.value)
	} catch (err) {
		console.error(err)
		informe.value = null
	}
	construirFilas()
}

async function cargarGrupo() {
	try {
		const docs = (await buscarDocumentos('grupos')) || []
		gruposDisponibles.value = docs.sort(
			(a, b) => Number(a.numero) - Number(b.numero)
		)
		grupo.value =
			gruposDisponibles.value.find(
				(item) => Number(item.numero) === numeroGrupo
			) || null
	} catch (err) {
		console.error(err)
	}
}

async function cargarCuentas() {
	if (!esAdmin.value) return
	try {
		usuarios.value = (await listarUsuarios()) || []
	} catch (err) {
		console.error(err)
	}
}

async function recargarFichas() {
	await cargarPublicadores()
	construirFilas()
}

/* ---------- acciones del informe ---------- */

async function iniciarMes() {
	if (procesando.value) return
	procesando.value = true
	try {
		informe.value = await iniciarInforme(
			numeroGrupo,
			mes.value,
			publicadores.value,
			grupo.value?.responsableUid ? [grupo.value.responsableUid] : []
		)
		construirFilas()
		refrescarPendientes()
		notificar(
			'Informe iniciado ✔',
			`Ya puedes llenar el informe de ${nombreMes(mes.value)}.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo iniciar el informe 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		procesando.value = false
	}
}

async function guardarMes() {
	if (!informe.value || guardandoInforme.value) return
	guardandoInforme.value = true
	try {
		informe.value.detalle = detalleLocal.value
		await guardarInforme(informe.value)
		hayCambios.value = false
		notificar(
			'Informe guardado ✔',
			`Los datos de ${nombreMes(mes.value)} quedaron al día.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo guardar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	} finally {
		guardandoInforme.value = false
	}
}

async function cerrarMes() {
	const confirmado = await confirmar({
		titulo: 'Cerrar y archivar el mes',
		mensaje: `¿Cerrar el informe de ${nombreMes(
			mes.value
		)} del grupo ${numeroGrupo}? Quedará en solo lectura como archivo histórico; un secretario o administrador puede reabrirlo si hace un ajuste.`,
		etiqueta: 'Cerrar mes',
	})
	if (!confirmado || procesando.value) return

	procesando.value = true
	try {
		if (hayCambios.value) await guardarMes()
		await cambiarEstadoInforme(informe.value.id, 'cerrado')
		await cargarInforme()
		refrescarPendientes()
		notificar(
			'Mes archivado ✔',
			`El informe de ${nombreMes(mes.value)} quedó cerrado y archivado.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo cerrar el mes 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		procesando.value = false
	}
}

async function reabrirMes() {
	const confirmado = await confirmar({
		titulo: 'Reabrir el mes',
		mensaje: `¿Reabrir el informe de ${nombreMes(
			mes.value
		)} del grupo ${numeroGrupo}? Volverá a estar en borrador para hacer ajustes.`,
		etiqueta: 'Reabrir',
	})
	if (!confirmado || procesando.value) return

	procesando.value = true
	try {
		await cambiarEstadoInforme(informe.value.id, 'borrador')
		await cargarInforme()
		refrescarPendientes()
		notificar(
			'Mes reabierto ✔',
			`El informe de ${nombreMes(mes.value)} ya puede editarse otra vez.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo reabrir 🚫', 'Inténtalo de nuevo.', true)
	} finally {
		procesando.value = false
	}
}

/* ---------- ficha de los publicadores ---------- */

async function agregarPublicador() {
	const nombre = nuevoPublicador.value.nombre.trim()
	if (!nombre) return
	try {
		await guardarActualizarDocumento('publicadores', {
			nombre,
			bautizado: nuevoPublicador.value.bautizado,
			anciano: nuevoPublicador.value.anciano,
			ministerial: nuevoPublicador.value.ministerial,
			auxiliar: nuevoPublicador.value.auxiliar,
			regular: nuevoPublicador.value.regular,
			grupo: numeroGrupo,
		})
		nuevoPublicador.value = {
			nombre: '',
			bautizado: false,
			anciano: false,
			ministerial: false,
			auxiliar: false,
			regular: false,
		}
		await recargarFichas()
		marcarCambio()
		notificar('Publicador agregado ✔', `${nombre} ya está en el grupo ${numeroGrupo}.`)
	} catch (err) {
		console.error(err)
		notificar('No se pudo agregar 🚫', 'Inténtalo de nuevo.', true)
	}
}

async function guardarNombre(fila) {
	const nombre = String(fila.nombre || '').trim()
	if (!nombre) return
	try {
		await actualizarDocumento('publicadores', fila.publicadorId, { nombre })
	} catch (err) {
		console.error(err)
		notificar('No se pudo guardar el nombre 🚫', 'Inténtalo de nuevo.', true)
	}
}

function alternarMenu(fila, tipoSeccion, evento) {
	if (menuAbierto.value?.fila?.publicadorId === fila.publicadorId) {
		menuAbierto.value = null
		return
	}
	const rect = evento.currentTarget.getBoundingClientRect()
	const anchoMenu = 224
	const altoEstimado = 235
	const espacioAbajo = window.innerHeight - rect.bottom
	const top =
		espacioAbajo < altoEstimado && rect.top > altoEstimado
			? Math.max(8, rect.top - altoEstimado)
			: rect.bottom + 6
	const left = Math.max(
		8,
		Math.min(rect.right - anchoMenu, window.innerWidth - anchoMenu - 8)
	)
	menuAbierto.value = { fila, tipo: tipoSeccion, top, left }
}

function cerrarMenu() {
	menuAbierto.value = null
}

async function cambiarTipo(publicadorId, tipo) {
	cerrarMenu()
	try {
		await actualizarDocumento('publicadores', publicadorId, {
			auxiliar: tipo === 'auxiliar',
			regular: tipo === 'regular',
		})
		await recargarFichas()
		marcarCambio()
		const etiqueta =
			tipo === 'regular'
				? 'Precursor regular'
				: tipo === 'auxiliar'
					? 'Precursor auxiliar'
					: 'Publicador'
		notificar('Tipo actualizado ✔', `Ahora figura como ${etiqueta}.`)
	} catch (err) {
		console.error(err)
		notificar('No se pudo mover 🚫', 'Inténtalo de nuevo.', true)
	}
}

function abrirTransferir(fila) {
	cerrarMenu()
	transferencia.value = {
		publicadorId: fila.publicadorId,
		nombre: fila.nombre,
		grupoDestino: otrosGrupos.value[0]
			? String(otrosGrupos.value[0].numero)
			: '',
	}
}

function cerrarTransferir() {
	if (transfiriendo.value) return
	transferencia.value = null
}

async function confirmarTransferencia() {
	if (!transferencia.value || transfiriendo.value) return
	const destino = Number(transferencia.value.grupoDestino)
	if (!destino || destino === numeroGrupo) return

	const { publicadorId, nombre } = transferencia.value
	transfiriendo.value = true
	try {
		await actualizarDocumento('publicadores', publicadorId, {
			grupo: destino,
		})
		transferencia.value = null
		await recargarFichas()
		marcarCambio()
		notificar(
			'Publicador transferido ✔',
			`${nombre} ahora pertenece al grupo ${destino}.`
		)
	} catch (err) {
		console.error(err)
		notificar(
			'No se pudo transferir 🚫',
			'Ocurrió un error, inténtalo de nuevo.',
			true
		)
	} finally {
		transfiriendo.value = false
	}
}

async function borrarPublicador(publicadorId) {
	cerrarMenu()
	const pub = publicadores.value.find((item) => item.id === publicadorId)
	const confirmado = await confirmar({
		titulo: 'Eliminar publicador',
		mensaje: `¿Seguro que quieres eliminar a ${pub?.nombre || 'esta persona'}? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await eliminarDocumento('publicadores', publicadorId)
		await recargarFichas()
		marcarCambio()
		notificar(
			'Publicador eliminado 🗑',
			`${pub?.nombre || 'La persona'} ya no está en el grupo ${numeroGrupo}.`,
			'eliminar'
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo eliminar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

// solo un administrador define quién es el responsable con cuenta del grupo
async function cambiarResponsable(uid) {
	if (!grupo.value) return
	const elegido = usuarios.value.find((cuenta) => cuenta.id === uid)
	const datos = {
		responsableUid: uid || null,
		responsable: elegido?.nombre || grupo.value.responsable || '',
	}
	try {
		await actualizarDocumento('grupos', grupo.value.id, datos)
		grupo.value = { ...grupo.value, ...datos }
		if (informe.value) {
			informe.value.responsableUids = uid ? [uid] : []
			await guardarInforme(informe.value).catch(() => {})
		}
		notificar(
			'Responsable actualizado ✔',
			elegido
				? `${elegido.nombre} ahora es responsable del grupo ${numeroGrupo}.`
				: `El grupo ${numeroGrupo} quedó sin responsable con cuenta.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo actualizar 🚫', 'Inténtalo de nuevo.', true)
	}
}

watch(mes, async () => {
	if (hayCambios.value) {
		hayCambios.value = false
		notificar(
			'Cambios descartados 💬',
			'Los cambios sin guardar del mes anterior se descartaron.'
		)
	}
	await cargarInforme()
})

// al iniciar sesión (o si el perfil tarda) se carga el informe del mes
watch(user, async (valor) => {
	if (valor?.uid && !informe.value) await cargarInforme()
})

function alClickDocumento(evento) {
	if (!menuAbierto.value) return
	if (
		evento.target.closest('.vr-row-menu') ||
		evento.target.closest('.vr-row-menu-btn')
	) {
		return
	}
	cerrarMenu()
}

function alPresionarTecla(evento) {
	if (evento.key === 'Escape') {
		if (menuAbierto.value) cerrarMenu()
		else if (transferencia.value) cerrarTransferir()
	}
}

onMounted(async () => {
	document.addEventListener('click', alClickDocumento)
	window.addEventListener('keydown', alPresionarTecla)
	window.addEventListener('scroll', cerrarMenu, true)
	window.addEventListener('resize', cerrarMenu)
	try {
		await Promise.all([cargarGrupo(), cargarPublicadores(), cargarCuentas()])
		await cargarInforme()
	} finally {
		cargando.value = false
	}
})

onUnmounted(() => {
	document.removeEventListener('click', alClickDocumento)
	window.removeEventListener('keydown', alPresionarTecla)
	window.removeEventListener('scroll', cerrarMenu, true)
	window.removeEventListener('resize', cerrarMenu)
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Grupos"
			:titulo="`Grupo ${numeroGrupo}`"
			descripcion="Ficha de los publicadores e informe mensual: el responsable lo llena cada mes y el secretario (SC) lo archiva."
			volver="/grupos"
			volver-texto="Volver a grupos"
		>
			<span class="vr-chip">
				<Icon nombre="users" :tamano="14" />
				{{ totalPersonas }} {{ totalPersonas === 1 ? 'persona' : 'personas' }}
			</span>
			<RouterLink
				:to="`/grupos/${numeroGrupo}/historial`"
				class="btn btn-light btn-sm"
			>
				<Icon nombre="folder" :tamano="15" class="me-1" />
				Historial
			</RouterLink>
		</PageHeader>

		<div class="vr-group-stats" aria-label="Resumen del grupo">
			<div class="vr-group-stat">
				<span class="vr-group-stat-label">Personas</span>
				<strong>{{ totalPersonas }}</strong>
			</div>
			<div class="vr-group-stat">
				<span class="vr-group-stat-label">Publicadores</span>
				<strong>{{ cuenta('publicador') }}</strong>
			</div>
			<div class="vr-group-stat">
				<span class="vr-group-stat-label">Precursores</span>
				<strong>{{ cuenta('auxiliar') + cuenta('regular') }}</strong>
				<span class="vr-group-stat-hint">
					{{ cuenta('auxiliar') }} aux. · {{ cuenta('regular') }} reg.
				</span>
			</div>
			<div class="vr-group-stat">
				<span class="vr-group-stat-label">Estudios</span>
				<strong>{{ informe || hayCambios ? totales.estudios : '—' }}</strong>
			</div>
			<div class="vr-group-stat">
				<span class="vr-group-stat-label">Horas</span>
				<strong>{{ informe || hayCambios ? totales.horas : '—' }}</strong>
				<span class="vr-group-stat-hint">de precursores</span>
			</div>
		</div>

		<!-- barra del informe del mes -->
		<div v-if="user?.uid" class="vr-panel mb-3">
			<div
				class="d-flex flex-wrap align-items-center justify-content-between gap-2"
			>
				<div class="d-flex flex-wrap align-items-center gap-2">
					<label for="mes-informe" class="form-label mb-0 small text-secondary">
						Mes del informe
					</label>
					<select
						id="mes-informe"
						class="form-select form-select-sm w-auto"
						v-model="mes"
					>
						<option v-for="m in meses" :key="m" :value="m">
							{{ nombreMes(m) }}
						</option>
					</select>
					<span
						v-if="informe"
						class="badge"
						:class="informeCerrado ? 'text-bg-success' : 'text-bg-warning'"
					>
						{{ informeCerrado ? 'Cerrado' : 'Borrador' }}
					</span>
					<span v-else class="badge text-bg-secondary">Sin informe</span>
				</div>
				<div class="d-flex flex-wrap gap-1">
					<button
						v-if="!informe"
						type="button"
						class="btn btn-primary btn-sm"
						:disabled="procesando || !puedeLlenar"
						@click="iniciarMes()"
					>
						Iniciar informe
					</button>
					<template v-if="informe">
						<button
							v-if="puedeEditarMes"
							type="button"
							class="btn btn-primary btn-sm"
							:disabled="guardandoInforme || !hayCambios"
							@click="guardarMes()"
						>
							<span
								v-if="guardandoInforme"
								class="spinner-border spinner-border-sm me-1"
								aria-hidden="true"
							></span>
							{{ hayCambios ? 'Guardar informe' : 'Guardado' }}
						</button>
						<button
							v-if="puedeCerrar"
							type="button"
							class="btn btn-light btn-sm"
							@click="cerrarMes()"
						>
							Cerrar mes
						</button>
						<button
							v-if="puedeReabrir"
							type="button"
							class="btn btn-light btn-sm"
							@click="reabrirMes()"
						>
							Reabrir mes
						</button>
					</template>
					<RouterLink
						:to="`/grupos/${numeroGrupo}/historial`"
						class="btn btn-light btn-sm"
					>
						Ver historial
					</RouterLink>
				</div>
			</div>
			<p v-if="informeCerrado" class="small text-secondary mt-2 mb-0">
				<Icon nombre="lock" :tamano="14" class="me-1" />
				Informe archivado en solo lectura. Un secretario o administrador puede
				reabrirlo si hace falta un ajuste.
			</p>
			<p v-else-if="informe && !puedeLlenar" class="small text-secondary mt-2 mb-0">
				<Icon nombre="info" :tamano="14" class="me-1" />
				Solo el responsable del grupo, el secretario (SC) o un administrador
				pueden editar este informe.
			</p>
			<p v-if="hayCambios" class="small text-warning mt-2 mb-0">
				<Icon nombre="alert" :tamano="14" class="me-1" />
				Hay cambios sin guardar en este mes.
			</p>
		</div>

		<!-- responsable del grupo (solo administrador) -->
		<section v-if="esAdmin && grupo" class="vr-panel mb-3">
			<p class="vr-eyebrow mb-1">Grupo</p>
			<h2 class="h5 mb-2">Responsable del grupo</h2>
			<label for="responsable-grupo" class="form-label small">
				Usuario responsable (edita y llena el informe de cada mes)
			</label>
			<select
				id="responsable-grupo"
				class="form-select"
				style="max-width: 24rem"
				:value="grupo.responsableUid || ''"
				@change="cambiarResponsable($event.target.value)"
			>
				<option value="">Sin responsable con cuenta</option>
				<option v-for="cuenta in usuariosActivos" :key="cuenta.id" :value="cuenta.id">
					{{ cuenta.nombre }} ({{ cuenta.email }})
				</option>
			</select>
			<p class="small text-secondary mt-2 mb-0">
				Al elegir un responsable con cuenta, su nombre aparece en la tarjeta del
				grupo y el informe del mes se le suma como pendiente.
			</p>
		</section>

		<div v-if="cargando" class="vr-panel">
			<div class="d-flex align-items-center gap-3">
				<div class="vr-skeleton" style="width: 3rem; height: 3rem; border-radius: 10px"></div>
				<div class="flex-grow-1">
					<div class="vr-skeleton mb-2" style="height: 0.9rem; width: 45%"></div>
					<div class="vr-skeleton" style="height: 0.8rem; width: 70%"></div>
				</div>
			</div>
		</div>

		<template v-else>
			<EmptyState
				v-if="sinDatos"
				icono="users"
				titulo="Este grupo todavía no tiene publicadores"
				mensaje="Agrega el primero con el formulario que aparece más abajo."
			/>

			<section
				v-for="seccion in secciones"
				:key="seccion.tipo"
				class="vr-table-wrap mt-3"
			>
				<table class="table table-sm table-hover align-middle">
					<thead>
						<tr>
							<th scope="col">{{ seccion.nombre }}</th>
							<th v-if="user?.uid" scope="col" class="text-center">
								Informe
							</th>
							<th
								v-if="user?.uid && seccion.conHoras"
								scope="col"
								class="text-center"
							>
								Horas
							</th>
							<th v-if="user?.uid" scope="col" class="text-center">
								Estudios
							</th>
							<th v-if="user?.uid" scope="col" class="text-center">Nota</th>
							<th v-if="user?.uid" scope="col" class="text-center">Acciones</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="fila in seccion.filas" :key="fila.publicadorId">
							<td class="table-nombre">
								<input
									type="text"
									class="form-control border-none"
									v-model="fila.nombre"
									:readonly="!nombresEditables"
									@change="guardarNombre(fila)"
								/>
							</td>
							<td v-if="user?.uid" class="text-center">
								<input
									class="form-check-input predico"
									type="checkbox"
									v-model="fila.informe"
									:disabled="!puedeEditarMes"
									@change="marcarCambio()"
								/>
							</td>
							<td v-if="user?.uid && seccion.conHoras" class="text-center">
								<input
									type="number"
									min="0"
									placeholder="0"
									class="form-control border-none text-center input-estudios"
									v-model.number="fila.horas"
									:disabled="!puedeEditarMes"
									@input="marcarCambio()"
								/>
							</td>
							<td v-if="user?.uid" class="text-center">
								<input
									type="number"
									min="0"
									placeholder="0"
									class="form-control border-none text-center input-estudios"
									v-model.number="fila.estudios"
									:disabled="!puedeEditarMes"
									@input="marcarCambio()"
								/>
							</td>
							<td v-if="user?.uid">
								<input
									class="form-control border-none"
									type="text"
									v-model="fila.comentario"
									:disabled="!puedeEditarMes"
									@input="marcarCambio()"
								/>
							</td>
							<td v-if="user?.uid" class="text-center">
								<button
									type="button"
									class="vr-icon-btn vr-row-menu-btn"
									:class="{
										'is-open':
											menuAbierto?.fila?.publicadorId === fila.publicadorId,
									}"
									:disabled="!puedeLlenar"
									:aria-expanded="
										menuAbierto?.fila?.publicadorId === fila.publicadorId
									"
									:aria-label="`Opciones para ${fila.nombre}`"
									:title="
										puedeLlenar
											? 'Opciones'
											: 'Solo el responsable, secretario o admin puede editar'
									"
									@click.stop="alternarMenu(fila, seccion.tipo, $event)"
								>
									<Icon nombre="more" :tamano="16" />
								</button>
							</td>
						</tr>
					</tbody>
					<tfoot>
						<tr v-if="user?.uid">
							<th>Total</th>
							<td class="text-center">
								<b>
									{{ seccion.filas.filter((f) => f.informe).length }}/{{
										seccion.filas.length
									}}
								</b>
							</td>
							<td v-if="seccion.conHoras" class="text-center">
								<b>{{ suma(seccion.filas, 'horas') }}</b>
							</td>
							<td class="text-center">
								<b>{{ suma(seccion.filas, 'estudios') }}</b>
							</td>
							<td></td>
							<td></td>
						</tr>
					</tfoot>
				</table>
			</section>

			<!-- agregar publicador -->
			<section v-if="user?.uid" id="nuevo-publicador" class="vr-panel mt-4">
				<div class="d-flex flex-wrap align-items-end justify-content-between gap-2">
					<div>
						<p class="vr-eyebrow mb-1">Nuevo</p>
						<h2 class="h5 mb-0">Añadir publicador</h2>
					</div>
					<span class="vr-chip">Grupo {{ numeroGrupo }}</span>
				</div>

				<form class="row g-3 mt-1" @submit.prevent="agregarPublicador()">
					<div class="col-12 col-md-5">
						<label for="nombre" class="form-label">Nombre completo</label>
						<input
							required
							type="text"
							class="form-control"
							id="nombre"
							placeholder="Nombre y apellido"
							v-model="nuevoPublicador.nombre"
						/>
					</div>

					<div class="col-12 col-md-7">
						<label class="form-label d-block">Tipo de publicador</label>
						<div class="d-flex flex-wrap gap-3">
							<div class="form-check">
								<input
									class="form-check-input"
									type="radio"
									id="publicador"
									name="precursor"
									:checked="
										!nuevoPublicador.auxiliar && !nuevoPublicador.regular
									"
									@change="
										nuevoPublicador.auxiliar = false;
										nuevoPublicador.regular = false
									"
								/>
								<label class="form-check-label" for="publicador">
									Publicador
								</label>
							</div>
							<div class="form-check">
								<input
									class="form-check-input"
									type="radio"
									name="precursor"
									id="auxiliar"
									:checked="nuevoPublicador.auxiliar"
									@change="
										nuevoPublicador.auxiliar = true;
										nuevoPublicador.regular = false
									"
								/>
								<label class="form-check-label" for="auxiliar">
									Precursor auxiliar
								</label>
							</div>
							<div class="form-check">
								<input
									class="form-check-input"
									type="radio"
									name="precursor"
									id="regular"
									:checked="nuevoPublicador.regular"
									@change="
										nuevoPublicador.auxiliar = false;
										nuevoPublicador.regular = true
									"
								/>
								<label class="form-check-label" for="regular">
									Precursor regular
								</label>
							</div>
						</div>
					</div>

					<div class="col-12">
						<div class="d-flex flex-wrap gap-4">
							<div class="form-check">
								<input
									class="form-check-input"
									type="checkbox"
									id="bautizado"
									v-model="nuevoPublicador.bautizado"
								/>
								<label class="form-check-label" for="bautizado">
									Bautizado
								</label>
							</div>
							<div class="form-check">
								<input
									class="form-check-input"
									type="checkbox"
									id="ministerial"
									v-model="nuevoPublicador.ministerial"
								/>
								<label class="form-check-label" for="ministerial">
									Ministerial
								</label>
							</div>
							<div class="form-check">
								<input
									class="form-check-input"
									type="checkbox"
									id="anciano"
									v-model="nuevoPublicador.anciano"
								/>
								<label class="form-check-label" for="anciano">Anciano</label>
							</div>
						</div>
					</div>

					<div class="col-12">
						<button type="submit" class="btn btn-primary">
							<Icon nombre="plus" :tamano="16" class="me-1" />
							Agregar publicador
						</button>
					</div>
				</form>
			</section>
		</template>

		<!-- menú desplegable (...) de opciones por publicador -->
		<Teleport to="body">
			<div
				v-if="menuAbierto"
				class="dropdown-menu show vr-row-menu"
				role="menu"
				:style="{
					top: `${menuAbierto.top}px`,
					left: `${menuAbierto.left}px`,
				}"
			>
				<div class="vr-row-menu-header">Cambiar tipo</div>
				<button
					v-if="menuAbierto.tipo !== 'publicador'"
					type="button"
					class="dropdown-item vr-row-menu-item"
					role="menuitem"
					@click="cambiarTipo(menuAbierto.fila.publicadorId, 'publicador')"
				>
					<span class="vr-row-menu-badge">P</span>
					Mover a Publicador
				</button>
				<button
					v-if="menuAbierto.tipo !== 'auxiliar'"
					type="button"
					class="dropdown-item vr-row-menu-item"
					role="menuitem"
					@click="cambiarTipo(menuAbierto.fila.publicadorId, 'auxiliar')"
				>
					<span class="vr-row-menu-badge">A</span>
					Mover a Precursor auxiliar
				</button>
				<button
					v-if="menuAbierto.tipo !== 'regular'"
					type="button"
					class="dropdown-item vr-row-menu-item"
					role="menuitem"
					@click="cambiarTipo(menuAbierto.fila.publicadorId, 'regular')"
				>
					<span class="vr-row-menu-badge is-accent">R</span>
					Mover a Precursor regular
				</button>

				<hr class="dropdown-divider" />

				<button
					type="button"
					class="dropdown-item vr-row-menu-item"
					role="menuitem"
					@click="abrirTransferir(menuAbierto.fila)"
				>
					<Icon nombre="transfer" :tamano="15" />
					Transferir a otro grupo
				</button>

				<hr class="dropdown-divider" />

				<button
					type="button"
					class="dropdown-item vr-row-menu-item text-danger"
					role="menuitem"
					@click="borrarPublicador(menuAbierto.fila.publicadorId)"
				>
					<Icon nombre="trash" :tamano="15" />
					Eliminar publicador
				</button>
			</div>
		</Teleport>

		<!-- modal transferir publicador a otro grupo -->
		<div v-if="transferencia">
			<div class="modal-backdrop fade show" @click="cerrarTransferir()"></div>
			<div
				class="modal fade show d-block"
				tabindex="-1"
				role="dialog"
				aria-modal="true"
				aria-labelledby="transferir-titulo"
				@click.self="cerrarTransferir()"
			>
				<div class="modal-dialog modal-dialog-centered">
					<form class="modal-content" @submit.prevent="confirmarTransferencia()">
						<div class="modal-header">
							<div>
								<p class="vr-eyebrow mb-1">Transferir</p>
								<h2 id="transferir-titulo" class="modal-title fs-5">
									Mover a otro grupo
								</h2>
							</div>
							<button
								type="button"
								class="btn-close"
								aria-label="Cerrar"
								:disabled="transfiriendo"
								@click="cerrarTransferir()"
							></button>
						</div>
						<div class="modal-body">
							<p class="small text-secondary mb-3">
								Vas a transferir a
								<strong class="text-body">{{ transferencia.nombre }}</strong>
								desde el <strong>Grupo {{ numeroGrupo }}</strong>.
							</p>

							<div v-if="otrosGrupos.length === 0" class="alert alert-secondary mb-0">
								No hay otros grupos disponibles para transferir.
							</div>

							<div v-else>
								<label for="transferir-grupo" class="form-label">
									Grupo de destino
								</label>
								<select
									id="transferir-grupo"
									v-model="transferencia.grupoDestino"
									class="form-select"
									required
								>
									<option value="" disabled>Selecciona un grupo</option>
									<option
										v-for="item in otrosGrupos"
										:key="item.id"
										:value="String(item.numero)"
									>
										Grupo {{ item.numero }}
										{{ item.responsable ? `— ${item.responsable}` : '' }}
									</option>
								</select>
							</div>
						</div>
						<div class="modal-footer">
							<button
								type="button"
								class="btn btn-secondary btn-sm"
								:disabled="transfiriendo"
								@click="cerrarTransferir()"
							>
								Cancelar
							</button>
							<button
								type="submit"
								class="btn btn-primary btn-sm"
								:disabled="
									transfiriendo ||
									otrosGrupos.length === 0 ||
									!transferencia.grupoDestino
								"
							>
								<span
									v-if="transfiriendo"
									class="spinner-border spinner-border-sm me-1"
									aria-hidden="true"
								></span>
								<Icon v-else nombre="transfer" :tamano="14" class="me-1" />
								{{ transfiriendo ? 'Transfiriendo…' : 'Transferir' }}
							</button>
						</div>
					</form>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped>
input[type='number']::-webkit-inner-spin-button {
	-webkit-appearance: none;
}

input[type='number'] {
	min-width: 100%;
}

input {
	background-color: transparent;
}

input[type='checkbox'] {
	cursor: pointer;
}
.border-none {
	border: none;
}
.table-nombre {
	min-width: 9rem;
}
.input-estudios {
	max-width: 4rem;
}
.predico {
	min-height: 2rem;
	min-width: 2rem;
}
.vr-group-stats {
	display: grid;
	grid-template-columns: repeat(5, minmax(0, 1fr));
	gap: 0.65rem;
	margin-bottom: 1.25rem;
}

.vr-group-stat {
	display: flex;
	flex-direction: column;
	padding: 0.85rem 1rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
}

.vr-group-stat-label {
	color: var(--vr-muted);
	font-size: 0.68rem;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
}

.vr-group-stat strong {
	margin-top: 0.25rem;
	font-size: 1.45rem;
	font-weight: 700;
	letter-spacing: -0.03em;
	line-height: 1;
}

.vr-group-stat-hint {
	margin-top: 0.3rem;
	color: var(--vr-muted);
	font-size: 0.72rem;
}

#nuevo-publicador {
	min-width: 0;
}

.vr-row-menu-btn {
	width: 2rem;
	height: 2rem;
	border-radius: 8px;
}

.vr-row-menu-btn.is-open {
	border-color: var(--vr-accent);
	background: var(--vr-accent-soft);
	color: var(--vr-accent);
}

.vr-row-menu-btn:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}

.vr-row-menu {
	position: fixed;
	z-index: 1080;
	min-width: 14rem;
	margin: 0;
}

.vr-row-menu-header {
	padding: 0.3rem 0.65rem 0.2rem;
	color: var(--vr-muted);
	font-size: 0.68rem;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
}

.vr-row-menu-item {
	display: flex;
	align-items: center;
	gap: 0.55rem;
	width: 100%;
	text-align: left;
}

.vr-row-menu-badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 1.25rem;
	height: 1.25rem;
	border-radius: 5px;
	background: var(--vr-surface-2);
	color: var(--vr-muted);
	font-size: 0.7rem;
	font-weight: 700;
	flex: 0 0 auto;
}

.vr-row-menu-badge.is-accent {
	background: var(--vr-accent-soft);
	color: var(--vr-accent);
}

@media (max-width: 991.98px) {
	.vr-group-stats {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
}

@media (max-width: 575.98px) {
	.vr-group-stats {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}
</style>

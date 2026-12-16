<script setup>
import { ref, computed, watch, onMounted } from 'vue'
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
const usuarios = ref([])
const cargando = ref(true)
const guardandoInforme = ref(false)
const procesando = ref(false)
const hayCambios = ref(false)
const nombresEditables = ref(false)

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
		const docs = await buscarDocumentos('grupos')
		grupo.value =
			(docs || []).find((item) => Number(item.numero) === numeroGrupo) || null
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

async function cambiarTipo(publicadorId, tipo) {
	try {
		await actualizarDocumento('publicadores', publicadorId, {
			auxiliar: tipo === 'auxiliar',
			regular: tipo === 'regular',
		})
		await recargarFichas()
		marcarCambio()
	} catch (err) {
		console.error(err)
		notificar('No se pudo mover 🚫', 'Inténtalo de nuevo.', true)
	}
}

async function borrarPublicador(publicadorId) {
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

onMounted(async () => {
	try {
		await Promise.all([cargarGrupo(), cargarPublicadores(), cargarCuentas()])
		await cargarInforme()
	} finally {
		cargando.value = false
	}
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
							<th v-if="user?.uid" scope="col" class="text-center">Mover</th>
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
							<td v-if="user?.uid">
								<div class="d-flex gap-1 justify-content-center">
									<button
										v-if="seccion.tipo !== 'publicador'"
										class="btn btn-secondary p-1"
										type="button"
										:disabled="!puedeLlenar"
										@click="cambiarTipo(fila.publicadorId, 'publicador')"
									>
										P
									</button>
									<button
										v-if="seccion.tipo !== 'auxiliar'"
										class="btn btn-secondary p-1"
										type="button"
										:disabled="!puedeLlenar"
										@click="cambiarTipo(fila.publicadorId, 'auxiliar')"
									>
										A
									</button>
									<button
										v-if="seccion.tipo !== 'regular'"
										class="btn btn-primary p-1"
										type="button"
										:disabled="!puedeLlenar"
										@click="cambiarTipo(fila.publicadorId, 'regular')"
									>
										R
									</button>
									<button
										class="btn btn-danger p-1 ms-2"
										type="button"
										:disabled="!puedeLlenar"
										@click="borrarPublicador(fila.publicadorId)"
										aria-label="Eliminar publicador"
									>
										<Icon nombre="trash" :tamano="14" />
									</button>
								</div>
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

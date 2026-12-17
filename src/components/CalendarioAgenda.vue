<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import Icon from './Icon.vue'
import {
	MESES,
	MESES_CORTOS,
	hoyISO,
	partesFecha,
	fechaLarga,
	compararFechas,
} from '@/assets/js/fechas.js'

const props = defineProps({
	eventos: { type: Array, default: () => [] },
	puedeCrear: { type: Boolean, default: false },
	textoCrear: { type: String, default: 'Agregar en esta fecha' },
	textoVacioMes: {
		type: String,
		default: 'No hay eventos programados en este mes.',
	},
	fechaInicial: { type: String, default: '' },
})

const emit = defineEmits(['seleccionar', 'crear'])

const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const DIAS_MINI = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const MAX_PILLS_CELDA = 3

const hoy = hoyISO()
const partesInicial = partesFecha(props.fechaInicial) || partesFecha(hoy)

const anioVisible = ref(partesInicial.anio)
const mesVisible = ref(partesInicial.mes - 1) // 0..11
const diaSeleccionado = ref(props.fechaInicial || hoy)
const modalDiaISO = ref(null)

function aISO(anio, mesIndex, dia) {
	const m = String(mesIndex + 1).padStart(2, '0')
	const d = String(dia).padStart(2, '0')
	return `${anio}-${m}-${d}`
}

const tituloMes = computed(() => `${MESES[mesVisible.value]} ${anioVisible.value}`)

const esMesActual = computed(() => {
	const p = partesFecha(hoy)
	return anioVisible.value === p.anio && mesVisible.value === p.mes - 1
})

// Mapa fecha ISO -> lista de eventos ordenados
const eventosPorFecha = computed(() => {
	const mapa = new Map()
	for (const ev of props.eventos || []) {
		if (!ev?.fecha) continue
		const lista = mapa.get(ev.fecha)
		if (lista) lista.push(ev)
		else mapa.set(ev.fecha, [ev])
	}
	return mapa
})

const prefijoMes = computed(
	() => `${anioVisible.value}-${String(mesVisible.value + 1).padStart(2, '0')}-`
)

const eventosDelMes = computed(() =>
	(props.eventos || [])
		.filter((ev) => ev?.fecha && String(ev.fecha).startsWith(prefijoMes.value))
		.sort((a, b) => compararFechas(a.fecha, b.fecha))
)

// Si el mes visible está vacío pero hay un evento próximo en otro mes,
// ofrecemos un acceso directo para saltar allí sin buscar mes por mes.
const proximoEventoOtroMes = computed(() => {
	if (eventosDelMes.value.length > 0) return null
	const proximos = (props.eventos || [])
		.filter((ev) => ev?.fecha && ev.fecha >= hoy)
		.sort((a, b) => compararFechas(a.fecha, b.fecha))
	return proximos[0] || null
})

const etiquetaProximo = computed(() => {
	const ev = proximoEventoOtroMes.value
	if (!ev) return ''
	const p = partesFecha(ev.fecha)
	if (!p) return ''
	return `${p.dia} ${MESES_CORTOS[p.mes - 1]} ${p.anio}`
})

// Cuadrícula mensual (siempre semanas completas lunes..domingo)
const celdas = computed(() => {
	const primerDia = new Date(anioVisible.value, mesVisible.value, 1)
	const offsetInicio = (primerDia.getDay() + 6) % 7 // 0 = lunes, 6 = domingo
	const diasEnMes = new Date(anioVisible.value, mesVisible.value + 1, 0).getDate()
	const totalCeldas = Math.ceil((offsetInicio + diasEnMes) / 7) * 7

	const resultado = []
	for (let i = 0; i < totalCeldas; i++) {
		const fechaObj = new Date(
			anioVisible.value,
			mesVisible.value,
			1 - offsetInicio + i
		)
		const anio = fechaObj.getFullYear()
		const mes = fechaObj.getMonth()
		const dia = fechaObj.getDate()
		const iso = aISO(anio, mes, dia)
		const diaSemana = fechaObj.getDay()

		resultado.push({
			iso,
			dia,
			mes,
			anio,
			esMesActual: mes === mesVisible.value && anio === anioVisible.value,
			esHoy: iso === hoy,
			esFinDeSemana: diaSemana === 0 || diaSemana === 6,
			eventos: eventosPorFecha.value.get(iso) || [],
		})
	}
	return resultado
})

const eventosDiaSeleccionado = computed(
	() => eventosPorFecha.value.get(diaSeleccionado.value) || []
)

const eventosModalDia = computed(() =>
	modalDiaISO.value ? eventosPorFecha.value.get(modalDiaISO.value) || [] : []
)

function mesAnterior() {
	if (mesVisible.value === 0) {
		mesVisible.value = 11
		anioVisible.value -= 1
	} else {
		mesVisible.value -= 1
	}
	ajustarSeleccionAlCambiarMes()
}

function mesSiguiente() {
	if (mesVisible.value === 11) {
		mesVisible.value = 0
		anioVisible.value += 1
	} else {
		mesVisible.value += 1
	}
	ajustarSeleccionAlCambiarMes()
}

function irAHoy() {
	irAFecha(hoy)
}

function irAFecha(iso) {
	const p = partesFecha(iso)
	if (!p) return
	anioVisible.value = p.anio
	mesVisible.value = p.mes - 1
	diaSeleccionado.value = iso
}

function ajustarSeleccionAlCambiarMes() {
	if (esMesActual.value) {
		diaSeleccionado.value = hoy
		return
	}
	// En móvil conviene resaltar el primer día con evento del mes si existe
	const primeroConEvento = eventosDelMes.value[0]?.fecha
	diaSeleccionado.value =
		primeroConEvento || aISO(anioVisible.value, mesVisible.value, 1)
}

function claseTono(evento) {
	const esPasado =
		evento.pasado !== undefined ? evento.pasado : Boolean(evento.fecha && evento.fecha < hoy)
	if (esPasado && evento.tono !== 'done') return 'is-past'
	return `is-tone-${evento.tono || 'accent'}`
}

function alPulsarCelda(celda) {
	diaSeleccionado.value = celda.iso
	if (!celda.esMesActual) {
		anioVisible.value = celda.anio
		mesVisible.value = celda.mes
	}
}

function alPulsarCrearCelda(celda) {
	if (!props.puedeCrear) return
	emit('crear', celda.iso)
}

function abrirEvento(evento) {
	modalDiaISO.value = null
	emit('seleccionar', evento)
}

function abrirMasEventos(iso) {
	modalDiaISO.value = iso
}

function cerrarModalDia() {
	modalDiaISO.value = null
}

function alPresionarTecla(e) {
	if (e.key === 'Escape' && modalDiaISO.value) {
		cerrarModalDia()
	}
}

watch(
	() => props.fechaInicial,
	(nueva) => {
		if (nueva) irAFecha(nueva)
	}
)

onMounted(() => {
	window.addEventListener('keydown', alPresionarTecla)
})

onUnmounted(() => {
	window.removeEventListener('keydown', alPresionarTecla)
})

defineExpose({ irAFecha, irAHoy })
</script>

<template>
	<div class="vr-cal-card">
		<!-- Barra superior estilo Google Calendar -->
		<header class="vr-cal-toolbar">
			<div class="vr-cal-nav-group">
				<button
					type="button"
					class="btn btn-light btn-sm vr-cal-today-btn"
					:disabled="esMesActual && diaSeleccionado === hoy"
					@click="irAHoy()"
				>
					Hoy
				</button>
				<div class="vr-cal-arrows" role="group" aria-label="Cambiar de mes">
					<button
						type="button"
						class="vr-cal-arrow-btn"
						aria-label="Mes anterior"
						title="Mes anterior"
						@click="mesAnterior()"
					>
						<Icon nombre="chevron-left" :tamano="17" />
					</button>
					<button
						type="button"
						class="vr-cal-arrow-btn"
						aria-label="Mes siguiente"
						title="Mes siguiente"
						@click="mesSiguiente()"
					>
						<Icon nombre="chevron-right" :tamano="17" />
					</button>
				</div>
				<h2 class="vr-cal-month-title">{{ tituloMes }}</h2>
			</div>

			<div class="vr-cal-toolbar-right">
				<slot name="filtros" />

				<button
					v-if="proximoEventoOtroMes"
					type="button"
					class="vr-cal-jump-btn"
					@click="irAFecha(proximoEventoOtroMes.fecha)"
				>
					<Icon nombre="calendar" :tamano="13" />
					Próximo: {{ etiquetaProximo }}
				</button>

				<span class="vr-cal-month-count">
					{{ eventosDelMes.length }}
					{{ eventosDelMes.length === 1 ? 'evento' : 'eventos' }}
				</span>
			</div>
		</header>

		<!-- Cabecera de días de la semana -->
		<div class="vr-cal-weekdays" aria-hidden="true">
			<div
				v-for="(dia, idx) in DIAS_CORTOS"
				:key="dia"
				class="vr-cal-weekday"
				:class="{ 'is-weekend': idx === 5 || idx === 6 }"
			>
				<span class="d-none d-sm-inline">{{ dia }}</span>
				<span class="d-inline d-sm-none">{{ DIAS_MINI[idx] }}</span>
			</div>
		</div>

		<!-- Cuadrícula mensual -->
		<div class="vr-cal-grid" role="grid" :aria-label="`Calendario de ${tituloMes}`">
			<div
				v-for="celda in celdas"
				:key="celda.iso"
				role="gridcell"
				class="vr-cal-cell"
				:class="{
					'is-outside': !celda.esMesActual,
					'is-today': celda.esHoy,
					'is-weekend': celda.esFinDeSemana,
					'is-selected': celda.iso === diaSeleccionado,
					'has-events': celda.eventos.length > 0,
				}"
				@click="alPulsarCelda(celda)"
				@dblclick="alPulsarCrearCelda(celda)"
			>
				<div class="vr-cal-cell-head">
					<span
						class="vr-cal-day-num"
						:class="{ 'is-today': celda.esHoy }"
					>
						{{ celda.dia }}
					</span>
					<button
						v-if="puedeCrear"
						type="button"
						class="vr-cal-cell-add d-none d-md-inline-flex"
						:title="`${textoCrear} (${fechaLarga(celda.iso)})`"
						:aria-label="`${textoCrear} (${fechaLarga(celda.iso)})`"
						@click.stop="alPulsarCrearCelda(celda)"
					>
						<Icon nombre="plus" :tamano="13" />
					</button>
				</div>

				<!-- Vista escritorio: pastillas de eventos -->
				<div class="vr-cal-events d-none d-md-flex">
					<button
						v-for="evento in celda.eventos.slice(0, MAX_PILLS_CELDA)"
						:key="evento.id"
						type="button"
						class="vr-cal-pill"
						:class="claseTono(evento)"
						:title="
							evento.subtitulo
								? `${evento.titulo} · ${evento.subtitulo}`
								: evento.titulo
						"
						@click.stop="abrirEvento(evento)"
					>
						<span class="vr-cal-pill-title">{{ evento.titulo }}</span>
						<span v-if="evento.subtitulo" class="vr-cal-pill-sub">
							{{ evento.subtitulo }}
						</span>
					</button>

					<button
						v-if="celda.eventos.length > MAX_PILLS_CELDA"
						type="button"
						class="vr-cal-more-btn"
						@click.stop="abrirMasEventos(celda.iso)"
					>
						+{{ celda.eventos.length - MAX_PILLS_CELDA }} más
					</button>
				</div>

				<!-- Vista móvil: puntos indicadores -->
				<div v-if="celda.eventos.length > 0" class="vr-cal-dots d-flex d-md-none">
					<span
						v-for="evento in celda.eventos.slice(0, 3)"
						:key="evento.id"
						class="vr-cal-dot"
						:class="claseTono(evento)"
					></span>
					<span v-if="celda.eventos.length > 3" class="vr-cal-dot-more">+</span>
				</div>
			</div>
		</div>

		<!-- Panel inferior para móvil (eventos del día seleccionado + resumen del mes) -->
		<section class="vr-cal-mobile-panel d-md-none" aria-label="Eventos del día">
			<div class="vr-cal-mobile-head">
				<div>
					<p class="vr-eyebrow mb-0">Día seleccionado</p>
					<h3 class="vr-cal-mobile-title">{{ fechaLarga(diaSeleccionado) }}</h3>
				</div>
				<button
					v-if="puedeCrear"
					type="button"
					class="btn btn-primary btn-sm"
					@click="emit('crear', diaSeleccionado)"
				>
					<Icon nombre="plus" :tamano="14" class="me-1" />
					Agregar
				</button>
			</div>

			<div v-if="eventosDiaSeleccionado.length > 0" class="vr-cal-mobile-list">
				<button
					v-for="evento in eventosDiaSeleccionado"
					:key="evento.id"
					type="button"
					class="vr-cal-mobile-item"
					:class="claseTono(evento)"
					@click="abrirEvento(evento)"
				>
					<span class="vr-cal-mobile-bar"></span>
					<span class="vr-cal-mobile-body">
						<span class="vr-cal-mobile-item-title">{{ evento.titulo }}</span>
						<span v-if="evento.subtitulo" class="vr-cal-mobile-item-sub">
							{{ evento.subtitulo }}
						</span>
					</span>
					<span v-if="evento.etiqueta" class="badge badge-neutral">
						{{ evento.etiqueta }}
					</span>
					<Icon nombre="chevron-right" :tamano="16" class="vr-cal-mobile-chevron" />
				</button>
			</div>

			<p v-else class="vr-cal-mobile-empty">
				Sin eventos para esta fecha.
			</p>

			<!-- Acceso rápido a los demás eventos del mes en móvil -->
			<div
				v-if="eventosDelMes.length > 0 && eventosDiaSeleccionado.length === 0"
				class="vr-cal-mobile-month"
			>
				<p class="vr-cal-mobile-month-label">
					Eventos en {{ MESES[mesVisible].toLowerCase() }}
				</p>
				<div class="vr-cal-mobile-list">
					<button
						v-for="evento in eventosDelMes"
						:key="evento.id"
						type="button"
						class="vr-cal-mobile-item"
						:class="claseTono(evento)"
						@click="abrirEvento(evento)"
					>
						<span class="vr-cal-mobile-bar"></span>
						<span class="vr-cal-mobile-body">
							<span class="vr-cal-mobile-item-title">{{ evento.titulo }}</span>
							<span class="vr-cal-mobile-item-sub">
								{{ fechaLarga(evento.fecha) }}
								<template v-if="evento.subtitulo"> · {{ evento.subtitulo }}</template>
							</span>
						</span>
						<Icon nombre="chevron-right" :tamano="16" class="vr-cal-mobile-chevron" />
					</button>
				</div>
			</div>
		</section>

		<!-- Pie sutil con ayuda para escritorio -->
		<footer v-if="puedeCrear" class="vr-cal-footer d-none d-md-flex">
			<span>
				Pulsa un evento para ver sus detalles, o usa el botón <strong>+</strong> (o doble clic) en cualquier día para programar.
			</span>
		</footer>

		<!-- Modal de día con muchos eventos (+N más) -->
		<div v-if="modalDiaISO">
			<div class="modal-backdrop fade show" @click="cerrarModalDia()"></div>
			<div
				class="modal fade show d-block"
				tabindex="-1"
				role="dialog"
				aria-modal="true"
				aria-labelledby="vr-cal-dia-titulo"
				@click.self="cerrarModalDia()"
			>
				<div class="modal-dialog modal-dialog-centered">
					<div class="modal-content">
						<div class="modal-header">
							<div>
								<p class="vr-eyebrow mb-1">Eventos del día</p>
								<h2 id="vr-cal-dia-titulo" class="modal-title fs-5">
									{{ fechaLarga(modalDiaISO) }}
								</h2>
							</div>
							<button
								type="button"
								class="btn-close"
								aria-label="Cerrar"
								@click="cerrarModalDia()"
							></button>
						</div>
						<div class="modal-body">
							<div class="vr-cal-mobile-list">
								<button
									v-for="evento in eventosModalDia"
									:key="evento.id"
									type="button"
									class="vr-cal-mobile-item"
									:class="claseTono(evento)"
									@click="abrirEvento(evento)"
								>
									<span class="vr-cal-mobile-bar"></span>
									<span class="vr-cal-mobile-body">
										<span class="vr-cal-mobile-item-title">{{ evento.titulo }}</span>
										<span v-if="evento.subtitulo" class="vr-cal-mobile-item-sub">
											{{ evento.subtitulo }}
										</span>
									</span>
									<span v-if="evento.etiqueta" class="badge badge-neutral">
										{{ evento.etiqueta }}
									</span>
									<Icon nombre="chevron-right" :tamano="16" class="vr-cal-mobile-chevron" />
								</button>
							</div>
						</div>
						<div class="modal-footer">
							<button
								v-if="puedeCrear"
								type="button"
								class="btn btn-primary btn-sm me-auto"
								@click="emit('crear', modalDiaISO); cerrarModalDia()"
							>
								<Icon nombre="plus" :tamano="14" class="me-1" />
								{{ textoCrear }}
							</button>
							<button
								type="button"
								class="btn btn-secondary btn-sm"
								@click="cerrarModalDia()"
							>
								Cerrar
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped>
.vr-cal-card {
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
	overflow: hidden;
}

/* ---------- Barra superior ---------- */
.vr-cal-toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem 1rem;
	padding: 0.9rem 1.1rem;
	border-bottom: 1px solid var(--vr-border);
	background: var(--vr-surface);
}

.vr-cal-nav-group {
	display: flex;
	align-items: center;
	gap: 0.55rem;
	flex-wrap: wrap;
}

.vr-cal-today-btn {
	font-weight: 600;
}

.vr-cal-arrows {
	display: inline-flex;
	align-items: center;
	gap: 0.2rem;
}

.vr-cal-arrow-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 2rem;
	height: 2rem;
	padding: 0;
	border: 1px solid var(--vr-border);
	border-radius: 8px;
	background: var(--vr-surface);
	color: var(--vr-text);
	transition: background-color 0.15s ease, border-color 0.15s ease;
}

.vr-cal-arrow-btn:hover {
	background: var(--vr-surface-2);
	border-color: var(--vr-border-strong);
}

.vr-cal-month-title {
	margin: 0 0 0 0.25rem;
	font-size: clamp(1.05rem, 1.8vw, 1.28rem);
	font-weight: 680;
	letter-spacing: -0.02em;
}

.vr-cal-toolbar-right {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 0.5rem;
}

.vr-cal-jump-btn {
	display: inline-flex;
	align-items: center;
	gap: 0.35rem;
	padding: 0.3rem 0.65rem;
	border: 1px solid var(--vr-accent);
	border-radius: 999px;
	background: var(--vr-accent-soft);
	color: var(--vr-accent);
	font-size: 0.76rem;
	font-weight: 600;
	transition: background-color 0.15s ease;
}

.vr-cal-jump-btn:hover {
	background: var(--vr-accent-soft-2);
}

.vr-cal-month-count {
	display: inline-flex;
	align-items: center;
	padding: 0.28rem 0.65rem;
	border-radius: 999px;
	background: var(--vr-surface-2);
	color: var(--vr-muted);
	font-size: 0.76rem;
	font-weight: 600;
}

/* ---------- Cabecera días de la semana ---------- */
.vr-cal-weekdays {
	display: grid;
	grid-template-columns: repeat(7, minmax(0, 1fr));
	border-bottom: 1px solid var(--vr-border);
	background: var(--vr-surface-2);
}

.vr-cal-weekday {
	padding: 0.5rem 0.4rem;
	text-align: center;
	color: var(--vr-muted);
	font-size: 0.72rem;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
}

.vr-cal-weekday.is-weekend {
	color: var(--vr-accent);
}

/* ---------- Cuadrícula ---------- */
.vr-cal-grid {
	display: grid;
	grid-template-columns: repeat(7, minmax(0, 1fr));
	background: var(--vr-border);
	gap: 1px;
}

.vr-cal-cell {
	position: relative;
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 7.25rem;
	padding: 0.4rem 0.42rem 0.45rem;
	background: var(--vr-surface);
	transition: background-color 0.14s ease;
}

.vr-cal-cell.is-weekend {
	background: color-mix(in srgb, var(--vr-surface-2) 42%, var(--vr-surface));
}

.vr-cal-cell.is-outside {
	background: color-mix(in srgb, var(--vr-surface-2) 65%, var(--vr-surface));
}

.vr-cal-cell.is-outside .vr-cal-day-num {
	color: var(--vr-muted-2);
}

.vr-cal-cell.is-outside .vr-cal-pill {
	opacity: 0.62;
}

.vr-cal-cell.is-today {
	background: color-mix(in srgb, var(--vr-accent-soft) 55%, var(--vr-surface));
}

.vr-cal-cell:hover {
	background: color-mix(in srgb, var(--vr-accent-soft) 35%, var(--vr-surface));
}

.vr-cal-cell-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.25rem;
	margin-bottom: 0.3rem;
}

.vr-cal-day-num {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 1.65rem;
	height: 1.65rem;
	padding-inline: 0.25rem;
	border-radius: 999px;
	color: var(--vr-text);
	font-size: 0.8rem;
	font-weight: 620;
	line-height: 1;
}

.vr-cal-day-num.is-today {
	background: var(--vr-accent);
	color: #fff;
	font-weight: 700;
}

[data-bs-theme='dark'] .vr-cal-day-num.is-today {
	color: #07110c;
}

.vr-cal-cell-add {
	align-items: center;
	justify-content: center;
	width: 1.45rem;
	height: 1.45rem;
	padding: 0;
	border: 1px solid transparent;
	border-radius: 6px;
	background: transparent;
	color: var(--vr-muted);
	opacity: 0;
	transition: opacity 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.vr-cal-cell:hover .vr-cal-cell-add,
.vr-cal-cell:focus-within .vr-cal-cell-add {
	opacity: 1;
}

.vr-cal-cell-add:hover {
	background: var(--vr-accent-soft);
	border-color: var(--vr-accent);
	color: var(--vr-accent);
}

/* ---------- Pastillas de evento (escritorio) ---------- */
.vr-cal-events {
	flex-direction: column;
	gap: 0.24rem;
	min-width: 0;
}

.vr-cal-pill {
	--pill-bg: var(--vr-accent-soft);
	--pill-border: var(--vr-accent);
	--pill-text: var(--vr-accent-strong);
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	width: 100%;
	min-width: 0;
	padding: 0.22rem 0.42rem;
	border: 0;
	border-left: 3px solid var(--pill-border);
	border-radius: 5px;
	background: var(--pill-bg);
	color: var(--pill-text);
	text-align: left;
	line-height: 1.22;
	cursor: pointer;
	transition: filter 0.14s ease, transform 0.12s ease;
}

.vr-cal-pill:hover {
	filter: brightness(0.95);
	transform: translateY(-0.5px);
}

[data-bs-theme='dark'] .vr-cal-pill:hover {
	filter: brightness(1.15);
}

.vr-cal-pill-title {
	display: block;
	width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 0.75rem;
	font-weight: 650;
}

.vr-cal-pill-sub {
	display: block;
	width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 0.67rem;
	opacity: 0.82;
}

.vr-cal-more-btn {
	align-self: flex-start;
	padding: 0.1rem 0.35rem;
	border: 0;
	border-radius: 4px;
	background: transparent;
	color: var(--vr-muted);
	font-size: 0.72rem;
	font-weight: 650;
	cursor: pointer;
}

.vr-cal-more-btn:hover {
	background: var(--vr-surface-2);
	color: var(--vr-text);
}

/* ---------- Paleta de tonos (claro y oscuro) ---------- */
.is-tone-accent {
	--pill-bg: var(--vr-accent-soft);
	--pill-border: var(--vr-accent);
	--pill-text: var(--vr-accent-strong);
}

.is-tone-blue {
	--pill-bg: #eaf2ff;
	--pill-border: #2b6cb0;
	--pill-text: #1e4e8c;
}

.is-tone-amber {
	--pill-bg: #fef5e7;
	--pill-border: #c27803;
	--pill-text: #8c5200;
}

.is-tone-violet {
	--pill-bg: #f3eeff;
	--pill-border: #6d4aff;
	--pill-text: #4c2fc2;
}

.is-tone-teal {
	--pill-bg: #e6f7f5;
	--pill-border: #0f766e;
	--pill-text: #115e59;
}

.is-tone-rose {
	--pill-bg: #fdeef2;
	--pill-border: #be185d;
	--pill-text: #9d174d;
}

.is-tone-done {
	--pill-bg: var(--vr-accent-soft);
	--pill-border: var(--vr-accent);
	--pill-text: var(--vr-accent-strong);
}

.is-past {
	--pill-bg: var(--vr-surface-2);
	--pill-border: var(--vr-muted-2);
	--pill-text: var(--vr-muted);
}

[data-bs-theme='dark'] .is-tone-accent {
	--pill-bg: rgba(124, 201, 163, 0.16);
	--pill-border: #7cc9a3;
	--pill-text: #b7ebd0;
}

[data-bs-theme='dark'] .is-tone-blue {
	--pill-bg: rgba(96, 165, 250, 0.16);
	--pill-border: #60a5fa;
	--pill-text: #bfdbfe;
}

[data-bs-theme='dark'] .is-tone-amber {
	--pill-bg: rgba(251, 191, 36, 0.16);
	--pill-border: #fbbf24;
	--pill-text: #fde68a;
}

[data-bs-theme='dark'] .is-tone-violet {
	--pill-bg: rgba(167, 139, 250, 0.18);
	--pill-border: #a78bfa;
	--pill-text: #ddd6fe;
}

[data-bs-theme='dark'] .is-tone-teal {
	--pill-bg: rgba(45, 212, 191, 0.16);
	--pill-border: #2dd4bf;
	--pill-text: #99f6e4;
}

[data-bs-theme='dark'] .is-tone-rose {
	--pill-bg: rgba(244, 114, 182, 0.16);
	--pill-border: #f472b6;
	--pill-text: #fbcfe8;
}

/* ---------- Puntos y panel móvil ---------- */
.vr-cal-dots {
	align-items: center;
	justify-content: center;
	gap: 3px;
	margin-top: 0.25rem;
}

.vr-cal-dot {
	width: 6px;
	height: 6px;
	border-radius: 999px;
	background: var(--pill-border, var(--vr-accent));
}

.vr-cal-dot-more {
	color: var(--vr-muted);
	font-size: 0.65rem;
	font-weight: 700;
	line-height: 1;
}

.vr-cal-mobile-panel {
	padding: 1rem;
	border-top: 1px solid var(--vr-border);
	background: var(--vr-surface);
}

.vr-cal-mobile-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem;
	margin-bottom: 0.75rem;
}

.vr-cal-mobile-title {
	margin: 0.15rem 0 0;
	font-size: 1rem;
	font-weight: 650;
}

.vr-cal-mobile-list {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

.vr-cal-mobile-item {
	display: flex;
	align-items: center;
	gap: 0.65rem;
	width: 100%;
	padding: 0.65rem 0.75rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-sm);
	background: var(--vr-surface);
	color: var(--vr-text);
	text-align: left;
	transition: border-color 0.15s ease, background-color 0.15s ease;
}

.vr-cal-mobile-item:hover {
	border-color: var(--vr-border-strong);
	background: var(--vr-surface-2);
}

.vr-cal-mobile-bar {
	align-self: stretch;
	width: 4px;
	border-radius: 999px;
	background: var(--pill-border, var(--vr-accent));
	flex: 0 0 auto;
}

.vr-cal-mobile-body {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-width: 0;
}

.vr-cal-mobile-item-title {
	font-size: 0.9rem;
	font-weight: 620;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.vr-cal-mobile-item-sub {
	color: var(--vr-muted);
	font-size: 0.78rem;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.vr-cal-mobile-chevron {
	flex: 0 0 auto;
	color: var(--vr-muted-2);
}

.vr-cal-mobile-empty {
	margin: 0;
	color: var(--vr-muted);
	font-size: 0.86rem;
}

.vr-cal-mobile-month {
	margin-top: 1rem;
	padding-top: 0.85rem;
	border-top: 1px solid var(--vr-border);
}

.vr-cal-mobile-month-label {
	margin: 0 0 0.55rem;
	color: var(--vr-muted);
	font-size: 0.74rem;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
}

.vr-cal-footer {
	align-items: center;
	justify-content: space-between;
	padding: 0.6rem 1.1rem;
	border-top: 1px solid var(--vr-border);
	background: var(--vr-surface-2);
	color: var(--vr-muted);
	font-size: 0.78rem;
}

@media (max-width: 767.98px) {
	.vr-cal-toolbar {
		padding: 0.75rem 0.85rem;
	}

	.vr-cal-cell {
		min-height: 3.35rem;
		padding: 0.3rem 0.15rem;
		align-items: center;
		cursor: pointer;
	}

	.vr-cal-cell-head {
		justify-content: center;
		margin-bottom: 0;
	}

	.vr-cal-cell.is-selected {
		box-shadow: inset 0 0 0 2px var(--vr-accent);
		background: color-mix(in srgb, var(--vr-accent-soft) 70%, var(--vr-surface));
	}
}
</style>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { buscarDocumentos, user } from '@db'
import { fechaLarga, hoyISO, partesFecha } from '@/assets/js/fechas.js'
import Icon from '@/components/Icon.vue'

const grupos = ref([])
const conferenciantes = ref([])
const cargando = ref(true)

const accesosBase = [
	{
		titulo: 'Grupos',
		descripcion: 'Consulta los grupos y sus publicadores.',
		ruta: '/grupos',
		icono: 'users',
	},
	{
		titulo: 'Agenda',
		descripcion: 'Conferenciantes y asignaciones de la congregación.',
		ruta: '/agenda',
		icono: 'calendar',
	},
	{
		titulo: 'Ancianos',
		descripcion: 'Agendas personales de los ancianos.',
		ruta: '/agenda/ancianos',
		icono: 'book',
	},
	{
		titulo: 'Ministeriales',
		descripcion: 'Agendas personales de los ministeriales.',
		ruta: '/agenda/ministeriales',
		icono: 'user',
	},
	{
		titulo: 'Territorios',
		descripcion: 'Mapas generales y territorios aislados.',
		ruta: '/territorios',
		icono: 'map',
	},
	{
		titulo: 'Pendientes',
		descripcion: 'Tus conferencias, informes y tareas por hacer.',
		ruta: '/pendientes',
		icono: 'check',
		soloSesion: true,
	},
	{
		titulo: 'Informes',
		descripcion: 'Informe mensual de cada grupo y archivo histórico.',
		ruta: '/informes',
		icono: 'chart',
		soloSesion: true,
	},
]

const accesos = computed(() =>
	accesosBase.filter((acceso) => !acceso.soloSesion || user.value?.uid)
)

const proximas = computed(() =>
	conferenciantes.value
		.filter((conferenciante) => conferenciante.fecha >= hoyISO())
		.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))
		.slice(0, 3)
)

const totalGrupos = computed(() => grupos.value.length)

function fechaBadge(iso) {
	const partes = partesFecha(iso)
	return {
		dia: partes ? String(partes.dia).padStart(2, '0') : '—',
		mes: partes ? partes.mesCorto : '',
	}
}

onMounted(async () => {
	try {
		const [listaGrupos, listaConferenciantes] = await Promise.all([
			buscarDocumentos('grupos'),
			buscarDocumentos('conferenciantes'),
		])
		grupos.value = listaGrupos || []
		conferenciantes.value = listaConferenciantes || []
	} finally {
		cargando.value = false
	}
})
</script>

<template>
	<section class="vr-hero">
		<div class="container">
			<div class="vr-hero-grid">
				<div>
					<p class="vr-eyebrow">Congregación Villa Rocío</p>
					<h1 class="vr-hero-title">
						Todo lo que necesitas,
						<span>en un solo lugar.</span>
					</h1>
					<p class="vr-hero-text">
						Consulta los grupos, las agendas de ancianos y ministeriales, las
						conferencias programadas y los mapas de los territorios.
					</p>
					<div class="d-flex flex-wrap gap-2">
						<RouterLink to="/grupos" class="btn btn-primary">
							Ver grupos
							<Icon nombre="arrow-right" :tamano="17" class="ms-1" />
						</RouterLink>
						<RouterLink to="/agenda" class="btn btn-light">
							<Icon nombre="calendar" :tamano="17" class="me-1" />
							Consultar agenda
						</RouterLink>
					</div>
					<div class="vr-hero-meta">
						<span>
							<Icon nombre="users" :tamano="16" />
							{{ totalGrupos }} grupos
						</span>
						<span>
							<Icon nombre="calendar" :tamano="16" />
							Próximas conferencias
						</span>
						<span>
							<Icon nombre="map" :tamano="16" />
							3 territorios
						</span>
					</div>
				</div>

				<div class="vr-hero-visual" aria-hidden="true">
					<div class="vr-hero-mark">
						<img
							src="@/assets/img/favicon.png"
							alt=""
							width="120"
							height="120"
						/>
					</div>
					<div class="vr-hero-caption">
						<span class="vr-brand-title">Villa Rocío</span>
						<span class="vr-brand-sub">Congregación</span>
					</div>
					<span class="vr-hero-dot vr-hero-dot-1"></span>
					<span class="vr-hero-dot vr-hero-dot-2"></span>
					<span class="vr-hero-dot vr-hero-dot-3"></span>
				</div>
			</div>
		</div>
	</section>

	<div class="container">
		<section class="vr-section" aria-labelledby="accesos-titulo">
			<div class="vr-section-head">
				<div>
					<p class="vr-eyebrow mb-1">Navegación rápida</p>
					<h2 id="accesos-titulo" class="vr-section-title">Accesos rápidos</h2>
				</div>
			</div>

			<div class="vr-quick-grid">
				<RouterLink
					v-for="acceso in accesos"
					:key="acceso.ruta"
					:to="acceso.ruta"
					class="vr-quick-card vr-hover-lift"
				>
					<span class="vr-quick-icon"><Icon :nombre="acceso.icono" :tamano="21" /></span>
					<span class="vr-quick-body">
						<span class="vr-quick-title">{{ acceso.titulo }}</span>
						<span class="vr-quick-text">{{ acceso.descripcion }}</span>
					</span>
					<Icon nombre="arrow-right" :tamano="17" class="vr-quick-arrow" />
				</RouterLink>
			</div>
		</section>

		<section class="vr-section" aria-labelledby="proximas-titulo">
			<div class="vr-section-head">
				<div>
					<p class="vr-eyebrow mb-1">Agenda</p>
					<h2 id="proximas-titulo" class="vr-section-title">
						Próximas conferencias
					</h2>
					<p class="vr-section-text">
						Discursantes programados para las reuniones de la congregación.
					</p>
				</div>
				<RouterLink to="/agenda" class="btn btn-light btn-sm">
					Ver toda la agenda
					<Icon nombre="arrow-right" :tamano="15" class="ms-1" />
				</RouterLink>
			</div>

			<div v-if="cargando" class="vr-upcoming-grid">
				<div v-for="n in 3" :key="n" class="vr-panel">
					<div class="vr-skeleton mb-2" style="height: 1rem; width: 40%"></div>
					<div class="vr-skeleton" style="height: 1.4rem; width: 75%"></div>
				</div>
			</div>

			<div v-else-if="proximas.length === 0" class="vr-panel text-center py-4">
				<p class="mb-1 fw-semibold">No hay conferencias próximas programadas.</p>
				<p class="text-secondary small mb-0">
					Cuando se programe una, aparecerá aquí automáticamente.
				</p>
			</div>

			<div v-else class="vr-upcoming-grid">
				<article
					v-for="conferencia in proximas"
					:key="conferencia.id"
					class="vr-panel vr-upcoming-card"
				>
					<div class="vr-date-badge">
						<span class="vr-date-day">{{ fechaBadge(conferencia.fecha).dia }}</span>
						<span class="vr-date-month">{{ fechaBadge(conferencia.fecha).mes }}</span>
					</div>
					<div>
						<p class="vr-upcoming-date">
							{{ fechaLarga(conferencia.fecha) }}
						</p>
						<h3 class="vr-upcoming-name">{{ conferencia.nombre }}</h3>
						<p v-if="conferencia.comentario" class="vr-upcoming-text">
							{{ conferencia.comentario }}
						</p>
					</div>
				</article>
			</div>
		</section>

		<section class="vr-section" aria-labelledby="territorios-titulo">
			<div class="vr-section-head">
				<div>
					<p class="vr-eyebrow mb-1">Predicación</p>
					<h2 id="territorios-titulo" class="vr-section-title">Territorios</h2>
					<p class="vr-section-text">
						Mapa general y territorios aislados asignados a la congregación.
					</p>
				</div>
				<RouterLink to="/territorios" class="btn btn-light btn-sm">
					Abrir mapas
					<Icon nombre="arrow-right" :tamano="15" class="ms-1" />
				</RouterLink>
			</div>

			<div class="vr-quick-grid">
				<RouterLink to="/territorios" class="vr-territory-preview vr-hover-lift">
					<span class="vr-territory-icon"><Icon nombre="map" :tamano="21" /></span>
					<span class="vr-quick-title">Territorio general</span>
					<span class="vr-quick-text">Mapa completo y descarga.</span>
				</RouterLink>
				<RouterLink to="/territorios" class="vr-territory-preview vr-hover-lift">
					<span class="vr-territory-icon"><Icon nombre="map" :tamano="21" /></span>
					<span class="vr-quick-title">Santa Isabel, Sena</span>
					<span class="vr-quick-text">Territorio aislado.</span>
				</RouterLink>
				<RouterLink to="/territorios" class="vr-territory-preview vr-hover-lift">
					<span class="vr-territory-icon"><Icon nombre="map" :tamano="21" /></span>
					<span class="vr-quick-title">Sieneguita</span>
					<span class="vr-quick-text">Territorio aislado.</span>
				</RouterLink>
			</div>
		</section>

		<section class="vr-section" aria-labelledby="informacion-titulo">
			<div class="vr-info-panel">
				<div>
					<p class="vr-eyebrow mb-1">Sobre el sitio</p>
					<h2 id="informacion-titulo" class="vr-section-title">
						Información general
					</h2>
					<p class="vr-section-text mb-0">
						Este sitio reúne la información de la congregación. Puedes
						visualizar y descargar los mapas, consultar el registro de
						territorios, revisar los grupos y las agendas personales de
						conferencias.
					</p>
				</div>
				<div class="d-flex flex-wrap gap-2">
					<a
						href="https://docs.google.com/spreadsheets/d/1RlSSHVHKMvuBQzJ_xdrTpC4aTWLO7Ex2i3jPlC9uEJM/edit?usp=sharing"
						target="_blank"
						rel="noopener noreferrer"
						class="btn btn-light btn-sm"
					>
						Registro de territorios
						<Icon nombre="external" :tamano="14" class="ms-1" />
					</a>
					<RouterLink to="/territorios" class="btn btn-light btn-sm">
						Mapas
					</RouterLink>
				</div>
			</div>
		</section>
	</div>
</template>

<style scoped>
.vr-hero {
	padding: clamp(2.5rem, 7vw, 5.5rem) 0 clamp(2.5rem, 6vw, 4.5rem);
	border-bottom: 1px solid var(--vr-border);
	background: var(--vr-surface);
}

.vr-hero-grid {
	display: grid;
	grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
	align-items: center;
	gap: clamp(2rem, 6vw, 5rem);
}

.vr-hero-title {
	max-width: 13ch;
	margin: 0;
	font-size: clamp(2.4rem, 6vw, 4.3rem);
	font-weight: 700;
	letter-spacing: -0.055em;
	line-height: 1.02;
}

.vr-hero-title span {
	color: var(--vr-muted);
}

.vr-hero-text {
	max-width: 54ch;
	margin: 1.2rem 0 1.6rem;
	color: var(--vr-muted);
	font-size: clamp(1rem, 1.4vw, 1.12rem);
}

.vr-hero-meta {
	display: flex;
	flex-wrap: wrap;
	gap: 0.55rem 1.1rem;
	margin-top: 1.6rem;
	color: var(--vr-muted);
	font-size: 0.83rem;
	font-weight: 550;
}

.vr-hero-meta span {
	display: inline-flex;
	align-items: center;
	gap: 0.35rem;
}

.vr-hero-visual {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	min-height: 19rem;
	border: 1px solid var(--vr-border);
	border-radius: 28px;
	background: var(--vr-surface-2);
	overflow: hidden;
}

.vr-hero-mark {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 9rem;
	height: 9rem;
	border: 1px solid var(--vr-border);
	border-radius: 30px;
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow);
}

.vr-hero-mark img {
	width: 6rem;
	height: 6rem;
	object-fit: contain;
}

.vr-hero-caption {
	display: flex;
	flex-direction: column;
	align-items: center;
	margin-top: 1.2rem;
}

.vr-hero-caption .vr-brand-sub {
	font-size: 0.68rem;
}

.vr-hero-dot {
	position: absolute;
	width: 0.55rem;
	height: 0.55rem;
	border-radius: 999px;
	background: var(--vr-accent);
	opacity: 0.45;
}

.vr-hero-dot-1 {
	top: 12%;
	left: 14%;
}

.vr-hero-dot-2 {
	top: 24%;
	right: 16%;
	width: 0.35rem;
	height: 0.35rem;
}

.vr-hero-dot-3 {
	bottom: 16%;
	left: 22%;
	width: 0.3rem;
	height: 0.3rem;
}

.vr-quick-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
	gap: 1rem;
}

.vr-upcoming-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
	gap: 1rem;
}

.vr-quick-card {
	display: flex;
	align-items: flex-start;
	gap: 0.85rem;
	padding: 1.15rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
	color: var(--vr-text);
	text-decoration: none;
}

.vr-quick-card:hover {
	color: var(--vr-text);
}

.vr-quick-icon,
.vr-territory-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: 0 0 auto;
	width: 2.55rem;
	height: 2.55rem;
	border-radius: 10px;
	background: var(--vr-accent-soft);
	color: var(--vr-accent);
}

.vr-quick-body {
	display: flex;
	flex-direction: column;
	min-width: 0;
}

.vr-quick-title {
	font-size: 0.95rem;
	font-weight: 620;
}

.vr-quick-text {
	margin-top: 0.2rem;
	color: var(--vr-muted);
	font-size: 0.82rem;
	line-height: 1.45;
}

.vr-quick-arrow {
	margin-left: auto;
	flex: 0 0 auto;
	color: var(--vr-muted-2);
	transition: transform 0.18s ease, color 0.18s ease;
}

.vr-quick-card:hover .vr-quick-arrow {
	transform: translateX(2px);
	color: var(--vr-accent);
}

.vr-upcoming-card {
	display: flex;
	align-items: flex-start;
	gap: 0.95rem;
}

.vr-upcoming-date {
	margin: 0 0 0.2rem;
	color: var(--vr-muted);
	font-size: 0.76rem;
	font-weight: 600;
	letter-spacing: 0.02em;
}

.vr-upcoming-name {
	margin: 0;
	font-size: 1rem;
	font-weight: 620;
}

.vr-upcoming-text {
	margin: 0.3rem 0 0;
	color: var(--vr-muted);
	font-size: 0.84rem;
}

.vr-territory-preview {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 0.4rem;
	padding: 1.15rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
	color: var(--vr-text);
	text-decoration: none;
}

.vr-territory-preview:hover {
	color: var(--vr-text);
}

.vr-territory-preview .vr-territory-icon {
	margin-bottom: 0.35rem;
}

.vr-info-panel {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 1.5rem;
	padding: clamp(1.4rem, 4vw, 2rem);
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
}

@media (max-width: 991.98px) {
	.vr-hero-grid {
		grid-template-columns: 1fr;
	}

	.vr-hero-visual {
		min-height: 15rem;
	}

	.vr-hero-title {
		max-width: 18ch;
	}
}
</style>

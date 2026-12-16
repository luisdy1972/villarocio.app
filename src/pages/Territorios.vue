<script setup>
import { ref, computed } from 'vue'
import { RouterLink } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import Icon from '@/components/Icon.vue'
import mapaGeneral from '@/assets/img/TargetasTerritorio(Obtimizado).jpg'

const territorios = [
	{
		id: 'general',
		nombre: 'Territorio general',
		descripcion:
			'Mapa completo del territorio de la congregación. Puedes abrirlo o descargarlo desde Google Drive.',
		tipo: 'imagen',
		imagen: mapaGeneral,
		ver: 'https://drive.google.com/file/d/1n2xWHLw55sZ3drwQlXq14vzU2KWvdlX1yg/view',
		descargar:
			'https://drive.google.com/u/0/uc?id=1n2xWHLw55sZ3drwQlXq14vzU2KWvdlX1yg&export=download',
	},
	{
		id: 'santa-isabel',
		nombre: 'Santa Isabel, Sena',
		descripcion: 'Territorio aislado asignado a la congregación.',
		tipo: 'mapa',
		embed:
			'https://www.google.com/maps/d/u/0/embed?mid=1I6hkYNO73qSDyqLG1DlUXahzLPT11Tg&ehbc=2E312F',
		ver: 'https://www.google.com/maps/d/viewer?mid=1I6hkYNO73qSDyqLG1DlUXahzLPT11Tg',
	},
	{
		id: 'sieneguita',
		nombre: 'Sieneguita',
		descripcion: 'Territorio aislado de la congregación.',
		tipo: 'mapa',
		embed:
			'https://www.google.com/maps/d/embed?mid=1TQJN9o3nfdCAHwxYx5ZhDs39tiv9ODw&ehbc=2E312F',
		ver: 'https://www.google.com/maps/d/viewer?mid=1TQJN9o3nfdCAHwxYx5ZhDs39tiv9ODw',
	},
]

const seleccionadoId = ref('general')
const seleccionado = computed(
	() =>
		territorios.find((territorio) => territorio.id === seleccionadoId.value) ||
		territorios[0]
)
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Predicación"
			titulo="Territorios"
			descripcion="Mapa general y territorios aislados asignados a la congregación. Abre cada mapa para consultarlo o descargarlo."
		>
			<RouterLink to="/" class="btn btn-light btn-sm">
				<Icon nombre="arrow-left" :tamano="15" class="me-1" />
				Volver al inicio
			</RouterLink>
		</PageHeader>

		<div class="vr-territorios">
			<nav class="vr-territorios-lista" aria-label="Lista de territorios">
				<button
					v-for="territorio in territorios"
					:key="territorio.id"
					type="button"
					class="vr-territorio-btn"
					:class="{ active: territorio.id === seleccionadoId }"
					@click="seleccionadoId = territorio.id"
				>
					<span class="vr-territorio-btn-icon">
						<Icon nombre="map" :tamano="19" />
					</span>
					<span>
						<span class="vr-territorio-btn-title">{{ territorio.nombre }}</span>
						<span class="vr-territorio-btn-text">{{ territorio.descripcion }}</span>
					</span>
				</button>
			</nav>

			<section class="vr-territorio-viewer" aria-live="polite">
				<div class="vr-territorio-viewer-head">
					<div>
						<p class="vr-eyebrow mb-1">Territorio seleccionado</p>
						<h2 class="h5 mb-1">{{ seleccionado.nombre }}</h2>
						<p class="text-secondary small mb-0">
							{{ seleccionado.descripcion }}
						</p>
					</div>
					<div class="d-flex flex-wrap gap-2">
						<a
							:href="seleccionado.ver"
							target="_blank"
							rel="noopener noreferrer"
							class="btn btn-light btn-sm"
						>
							Abrir en Maps
							<Icon nombre="external" :tamano="14" class="ms-1" />
						</a>
						<a
							v-if="seleccionado.descargar"
							:href="seleccionado.descargar"
							target="_blank"
							rel="noopener noreferrer"
							class="btn btn-primary btn-sm"
						>
							<Icon nombre="download" :tamano="14" class="me-1" />
							Descargar
						</a>
					</div>
				</div>

				<div class="vr-territorio-media">
					<img
						v-if="seleccionado.tipo === 'imagen'"
						:src="seleccionado.imagen"
						:alt="`Mapa de ${seleccionado.nombre}`"
						loading="lazy"
					/>
					<iframe
						v-else
						:src="seleccionado.embed"
						:title="`Mapa de ${seleccionado.nombre}`"
						loading="lazy"
						referrerpolicy="no-referrer-when-downgrade"
						allowfullscreen
					></iframe>
				</div>

				<p class="text-secondary small mt-3 mb-0">
					<Icon nombre="info" :tamano="14" class="me-1" />
					Los mapas se abren desde Google Maps. Si el mapa no carga, usa el botón
					“Abrir en Maps”.
				</p>
			</section>
		</div>
	</div>
</template>

<style scoped>
.vr-territorios {
	display: grid;
	grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.28fr);
	gap: 1.25rem;
	align-items: start;
}

.vr-territorios-lista {
	display: flex;
	flex-direction: column;
	gap: 0.6rem;
}

.vr-territorio-btn {
	display: flex;
	align-items: flex-start;
	gap: 0.8rem;
	width: 100%;
	padding: 0.95rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface);
	color: var(--vr-text);
	text-align: left;
	transition: border-color 0.18s ease, background-color 0.18s ease,
		box-shadow 0.18s ease;
}

.vr-territorio-btn:hover {
	border-color: var(--vr-border-strong);
	box-shadow: var(--vr-shadow-sm);
}

.vr-territorio-btn.active {
	border-color: var(--vr-accent);
	background: var(--vr-accent-soft);
}

.vr-territorio-btn-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: 0 0 auto;
	width: 2.3rem;
	height: 2.3rem;
	border-radius: 9px;
	background: var(--vr-surface-2);
	color: var(--vr-muted);
}

.vr-territorio-btn.active .vr-territorio-btn-icon {
	background: var(--vr-surface);
	color: var(--vr-accent);
}

.vr-territorio-btn-title {
	display: block;
	font-size: 0.94rem;
	font-weight: 620;
}

.vr-territorio-btn-text {
	display: block;
	margin-top: 0.2rem;
	color: var(--vr-muted);
	font-size: 0.8rem;
	line-height: 1.4;
}

.vr-territorio-viewer {
	min-width: 0;
	padding: 1.2rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
}

.vr-territorio-viewer-head {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-start;
	justify-content: space-between;
	gap: 1rem;
	margin-bottom: 1rem;
}

.vr-territorio-media {
	overflow: hidden;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface-2);
}

.vr-territorio-media img {
	display: block;
	width: 100%;
	max-height: 34rem;
	object-fit: contain;
}

.vr-territorio-media iframe {
	display: block;
	width: 100%;
	height: clamp(22rem, 52vw, 34rem);
	border: 0;
}

@media (max-width: 991.98px) {
	.vr-territorios {
		grid-template-columns: 1fr;
	}

	.vr-territorios-lista {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
	}
}
</style>

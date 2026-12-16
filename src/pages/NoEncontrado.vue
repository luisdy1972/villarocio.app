<script setup>
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import { abrirBusqueda } from '@/assets/js/busquedaGlobal.js'
</script>

<template>
	<div class="container vr-page">
		<div class="vr-not-found">
			<div class="vr-not-found-code">404</div>
			<h1 class="vr-page-title">Esta página no existe</h1>
			<p class="vr-page-subtitle">
				Puede que el enlace haya cambiado o que la página se haya eliminado.
				Prueba desde el inicio o busca lo que necesitas.
			</p>
			<div class="d-flex flex-wrap justify-content-center gap-2 mt-4">
				<RouterLink to="/" class="btn btn-primary">
					<Icon nombre="home" :tamano="16" class="me-1" />
					Ir al inicio
				</RouterLink>
				<button type="button" class="btn btn-light" @click="abrirBusqueda()">
					<Icon nombre="search" :tamano="16" class="me-1" />
					Buscar en el sitio
				</button>
			</div>
		</div>
	</div>
</template>

<style scoped>
.vr-not-found {
	display: flex;
	flex-direction: column;
	align-items: center;
	max-width: 36rem;
	margin: 4rem auto;
	padding: 3rem 1.5rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
	text-align: center;
}

.vr-not-found-code {
	color: var(--vr-accent);
	font-size: clamp(4rem, 14vw, 7rem);
	font-weight: 750;
	letter-spacing: -0.07em;
	line-height: 1;
}

.vr-not-found .vr-page-title {
	font-size: clamp(1.6rem, 4vw, 2.2rem);
}

.vr-not-found .vr-page-subtitle {
	margin-inline: auto;
}
</style>

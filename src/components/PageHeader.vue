<script setup>
import { RouterLink } from 'vue-router'
import Icon from './Icon.vue'

defineProps({
	titulo: { type: String, required: true },
	descripcion: { type: String, default: '' },
	eyebrow: { type: String, default: '' },
	volver: { type: String, default: '' },
	volverTexto: { type: String, default: 'Volver' },
})
</script>

<template>
	<header class="vr-page-header">
		<RouterLink v-if="volver" :to="volver" class="vr-back-link">
			<Icon nombre="arrow-left" :tamano="16" />
			{{ volverTexto }}
		</RouterLink>

		<div class="d-flex flex-wrap justify-content-between align-items-end gap-3">
			<div class="vr-page-heading">
				<p v-if="eyebrow" class="vr-eyebrow">{{ eyebrow }}</p>
				<h1 class="vr-page-title">{{ titulo }}</h1>
				<p v-if="descripcion" class="vr-page-subtitle">{{ descripcion }}</p>
			</div>
			<div class="d-flex flex-wrap align-items-center gap-2">
				<slot />
			</div>
		</div>
	</header>
</template>

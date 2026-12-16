<script setup>
import Icon from './Icon.vue'

defineProps({
	icono: { type: String, default: 'info' },
	titulo: { type: String, default: 'No hay resultados' },
	mensaje: { type: String, default: '' },
})
</script>

<template>
	<div class="vr-empty">
		<span class="vr-empty-icon"><Icon :nombre="icono" :tamano="26" /></span>
		<h3 class="vr-empty-title">{{ titulo }}</h3>
		<p v-if="mensaje" class="vr-empty-text">{{ mensaje }}</p>
		<div v-if="$slots.default" class="mt-3">
			<slot />
		</div>
	</div>
</template>

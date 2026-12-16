<script setup>
import { computed } from 'vue'
import { tema, alternarTema } from '@/assets/js/tema.js'
import Icon from './Icon.vue'

const esOscuro = computed(() => tema.value === 'dark')
const etiqueta = computed(() =>
	esOscuro.value ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
)
</script>

<template>
	<button
		type="button"
		class="vr-icon-btn vr-theme-toggle"
		:class="{ 'is-dark': esOscuro }"
		:aria-label="etiqueta"
		:title="etiqueta"
		:aria-pressed="esOscuro"
		@click="alternarTema()"
	>
		<Icon :nombre="esOscuro ? 'sun' : 'moon'" :tamano="19" />
	</button>
</template>

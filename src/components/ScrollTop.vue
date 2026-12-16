<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import Icon from './Icon.vue'

const visible = ref(false)

function alDesplazar() {
	visible.value = window.scrollY > 500
}

function subir() {
	window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
	window.addEventListener('scroll', alDesplazar, { passive: true })
	alDesplazar()
})

onUnmounted(() => window.removeEventListener('scroll', alDesplazar))
</script>

<template>
	<button
		type="button"
		class="vr-icon-btn vr-to-top"
		:class="{ 'is-visible': visible }"
		aria-label="Volver arriba"
		title="Volver arriba"
		@click="subir()"
	>
		<Icon nombre="arrow-up" :tamano="18" />
	</button>
</template>

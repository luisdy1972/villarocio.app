<script setup>
import { watch, onMounted, onUnmounted } from 'vue'
import { confirmacion, responder } from '@/assets/js/confirmacion.js'

function alPresionarTecla(evento) {
	if (evento.key === 'Escape' && confirmacion.visible) responder(false)
}

// mientras está abierta no se desplaza la página de fondo
watch(
	() => confirmacion.visible,
	(visible) => {
		document.body.style.overflow = visible ? 'hidden' : ''
	}
)

onMounted(() => {
	window.addEventListener('keydown', alPresionarTecla)
})

onUnmounted(() => {
	window.removeEventListener('keydown', alPresionarTecla)
	document.body.style.overflow = ''
})
</script>

<template>
	<div v-if="confirmacion.visible">
		<div class="modal-backdrop fade show" @click="responder(false)"></div>
		<div
			class="modal fade show d-block"
			tabindex="-1"
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirmar-titulo"
		>
			<div class="modal-dialog modal-dialog-centered">
				<div class="modal-content">
					<div class="modal-header">
						<h2 class="modal-title fs-5" id="confirmar-titulo">
							{{ confirmacion.titulo }}
						</h2>
						<button
							type="button"
							class="btn-close"
							aria-label="Cerrar"
							@click="responder(false)"
						></button>
					</div>
					<div class="modal-body">{{ confirmacion.mensaje }}</div>
					<div class="modal-footer">
						<button
							type="button"
							class="btn btn-secondary"
							@click="responder(false)"
						>
							Cancelar
						</button>
						<button
							type="button"
							:class="`btn ${confirmacion.color}`"
							autofocus
							@click="responder(true)"
						>
							{{ confirmacion.etiqueta }}
						</button>
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped></style>

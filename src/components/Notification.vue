<script setup>
import { onMounted, onUnmounted } from 'vue'
import { avisos, cerrar, pausar, reanudar } from '@/assets/js/avisos.js'

// en rojo: errores y eliminaciones; en azul: el resto de aciertos
function esAlerta(notificacion) {
	return notificacion.error || notificacion.peligro
}

// Escape cierra el aviso más reciente
function alPresionarTecla(evento) {
	if (evento.key === 'Escape' && avisos.length > 0) {
		cerrar(avisos[avisos.length - 1].id)
	}
}

onMounted(() => {
	window.addEventListener('keydown', alPresionarTecla)
})

onUnmounted(() => {
	window.removeEventListener('keydown', alPresionarTecla)
})
</script>

<template>
	<div
		class="contenedor-avisos position-fixed bottom-0 start-0 p-3"
		aria-live="polite"
		aria-atomic="true"
	>
		<div
			v-for="notificacion in avisos"
			:key="notificacion.id"
			class="toast show mb-2"
			:class="
				esAlerta(notificacion) ? 'border-danger border-2' : 'border-primary border-2'
			"
			role="alert"
			@mouseenter="pausar(notificacion.id)"
			@mouseleave="reanudar(notificacion.id)"
		>
			<div class="toast-header">
				<!-- icono según el tipo de aviso -->
				<svg
					v-if="notificacion.error"
					xmlns="http://www.w3.org/2000/svg"
					width="16"
					height="16"
					fill="currentColor"
					class="bi bi-exclamation-octagon-fill text-danger me-2"
					viewBox="0 0 16 16"
				>
					<path
						d="M11.46.146a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-7-7a.5.5 0 0 1 .708-.708L.5 7.293V12.5A1.5 1.5 0 0 0 2 14h12a1.5 1.5 0 0 0 1.5-1.5V7.293l3.354-3.354a.5.5 0 0 0 0-.708l-7-7a.5.5 0 0 1-.708 0zM8 4a.5.5 0 0 1 .5.5v3a.5.5 0 0 1-1 0v-3A.5.5 0 0 1 8 4zm0 5a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"
					/>
				</svg>
				<svg
					v-else-if="notificacion.peligro"
					xmlns="http://www.w3.org/2000/svg"
					width="16"
					height="16"
					fill="currentColor"
					class="bi bi-trash text-danger me-2"
					viewBox="0 0 16 16"
				>
					<path
						d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5Zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5Zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6Z"
					/>
					<path
						d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1ZM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118ZM2.5 3h11V2h-11v1Z"
					/>
				</svg>
				<svg
					v-else
					xmlns="http://www.w3.org/2000/svg"
					width="16"
					height="16"
					fill="currentColor"
					class="bi bi-check-circle-fill text-primary me-2"
					viewBox="0 0 16 16"
				>
					<path
						d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0zm-3.97-3.03a.75.75 0 0 0-1.08.022L7.477 9.417 5.384 7.323a.75.75 0 0 0-1.06 1.06L6.97 11.03a.75.75 0 0 0 1.079-.02l3.992-4.99a.75.75 0 0 0-.01-1.05z"
					/>
				</svg>
				<strong
					class="me-auto"
					:class="esAlerta(notificacion) ? 'text-danger' : 'text-primary'"
				>
					{{ notificacion.titulo }}
				</strong>
				<button
					type="button"
					class="btn-close"
					aria-label="Cerrar"
					@click="cerrar(notificacion.id)"
				></button>
			</div>

			<div class="toast-body">{{ notificacion.mensaje }}</div>

			<!-- barra que muestra el tiempo que falta para cerrarse sola -->
			<div class="progreso">
				<div
					class="tiempo"
					:class="esAlerta(notificacion) ? 'bg-danger' : 'bg-primary'"
					:style="{ '--duracion': notificacion.duracion + 'ms' }"
				></div>
			</div>
		</div>
	</div>
</template>

<style scoped>
.contenedor-avisos {
	/* por encima de las ventanas modales (1055) y de los toasts de Bootstrap */
	z-index: 1100;
	/* deja espacio para que no tape el borde inferior de la página */
	margin-bottom: 1.25rem;
	width: min(100%, 23.5rem);
	/* solo los avisos reciben el cursor: el resto de la página sigue clicable */
	pointer-events: none;
}

.contenedor-avisos .toast {
	pointer-events: auto;
	width: 100%;
	overflow: hidden;
	cursor: default;
	animation: entrar 0.25s ease-out;
}

/* el título pesa más que el mensaje */
.toast-header strong {
	font-size: 0.95rem;
}

.progreso {
	height: 4px;
	background: rgba(0, 0, 0, 0.08);
}

.tiempo {
	height: 100%;
	width: 100%;
	animation: decaer var(--duracion) linear forwards;
}

/* al pasar el mouse se pausa tanto el tiempo como la barra */
.contenedor-avisos .toast:hover .tiempo {
	animation-play-state: paused;
}

@keyframes entrar {
	from {
		opacity: 0;
		transform: translateY(0.75rem);
	}
	to {
		opacity: 1;
		transform: none;
	}
}

@keyframes decaer {
	from {
		width: 100%;
	}
	to {
		width: 0%;
	}
}
</style>

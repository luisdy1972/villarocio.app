<script setup>
import { RouterLink } from 'vue-router'
import { user, eliminarDocumento } from '@db'
import { confirmar } from '@/assets/js/confirmacion.js'
import { notificar } from '@/assets/js/avisos.js'
import Icon from './Icon.vue'

const props = defineProps({
	numero: Number,
	responsable: String,
	id: String,
})

const emits = defineEmits(['eliminarGrupo'])

async function eliminarGrupo(idGrupo) {
	const confirmado = await confirmar({
		titulo: `Eliminar grupo ${props.numero}`,
		mensaje: `¿Seguro que quieres eliminar el grupo ${props.numero}? Esta acción no se puede deshacer.`,
	})
	if (!confirmado) return

	try {
		await eliminarDocumento('grupos', idGrupo)
		notificar(
			`Grupo ${props.numero} eliminado 🗑`,
			'El grupo y sus datos ya no aparecen en la lista.'
		)
		emits('eliminarGrupo')
	} catch (err) {
		console.error(err)
		notificar('No se pudo eliminar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

const ruta = `/grupos/${props.numero}`
</script>

<template>
	<article class="vr-group-card vr-hover-lift">
		<div class="d-flex align-items-start justify-content-between gap-2">
			<span class="vr-group-badge">Grupo {{ props.numero }}</span>
			<button
				v-if="user?.uid"
				type="button"
				class="vr-group-delete"
				:aria-label="`Eliminar grupo ${props.numero}`"
				title="Eliminar grupo"
				@click="eliminarGrupo(props.id)"
			>
				<Icon nombre="trash" :tamano="15" />
			</button>
		</div>

		<div class="vr-group-body">
			<p class="vr-group-label">Responsable</p>
			<h3 class="vr-group-name">{{ props.responsable || 'Sin responsable' }}</h3>
		</div>

		<RouterLink class="vr-group-link" :to="ruta">
			Ver listado
			<Icon nombre="arrow-right" :tamano="16" />
		</RouterLink>
	</article>
</template>

<style scoped>
.vr-group-card {
	display: flex;
	flex-direction: column;
	gap: 1.1rem;
	padding: 1.15rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius-lg);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
}

.vr-group-badge {
	display: inline-flex;
	align-items: center;
	padding: 0.28rem 0.55rem;
	border-radius: 6px;
	background: var(--vr-accent-soft);
	color: var(--vr-accent);
	font-size: 0.72rem;
	font-weight: 700;
	letter-spacing: 0.02em;
}

.vr-group-delete {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 1.9rem;
	height: 1.9rem;
	padding: 0;
	border: 1px solid transparent;
	border-radius: 7px;
	background: transparent;
	color: var(--vr-muted);
	opacity: 0;
	transition: opacity 0.16s ease, background-color 0.16s ease,
		color 0.16s ease;
}

.vr-group-card:hover .vr-group-delete,
.vr-group-delete:focus-visible {
	opacity: 1;
}

.vr-group-delete:hover {
	background: #fef2f2;
	color: #dc3545;
}

[data-bs-theme='dark'] .vr-group-delete:hover {
	background: rgba(220, 53, 69, 0.14);
}

.vr-group-body {
	flex: 1;
}

.vr-group-label {
	margin: 0 0 0.2rem;
	color: var(--vr-muted);
	font-size: 0.7rem;
	font-weight: 700;
	letter-spacing: 0.09em;
	text-transform: uppercase;
}

.vr-group-name {
	margin: 0;
	font-size: 1.05rem;
	font-weight: 620;
	line-height: 1.3;
}

.vr-group-link {
	display: inline-flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.5rem;
	padding-top: 0.9rem;
	border-top: 1px solid var(--vr-border);
	color: var(--vr-muted);
	font-size: 0.84rem;
	font-weight: 570;
	text-decoration: none;
}

.vr-group-link:hover {
	color: var(--vr-accent);
}

@media (hover: none) {
	.vr-group-delete {
		opacity: 1;
	}
}
</style>

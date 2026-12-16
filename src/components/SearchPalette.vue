<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { busquedaAbierta, cerrarBusqueda } from '@/assets/js/busquedaGlobal.js'
import { cargarIndice, buscar } from '@/assets/js/busqueda.js'
import Icon from './Icon.vue'

const router = useRouter()
const consulta = ref('')
const indice = ref(null)
const cargando = ref(false)
const seleccionado = ref(0)
const campo = ref(null)

const resultados = computed(() => buscar(consulta.value, indice.value))

watch(busquedaAbierta, async (abierta) => {
	if (abierta) {
		document.body.style.overflow = 'hidden'
		await nextTick()
		campo.value?.focus()
		if (!indice.value) {
			cargando.value = true
			indice.value = await cargarIndice()
			cargando.value = false
		}
	} else {
		document.body.style.overflow = ''
		consulta.value = ''
		seleccionado.value = 0
	}
})

watch(resultados, () => {
	seleccionado.value = 0
})

function mover(paso) {
	const total = resultados.value.length
	if (!total) return
	seleccionado.value = (seleccionado.value + paso + total) % total
	const activo = document.querySelector('.vr-search-result.is-active')
	activo?.scrollIntoView({ block: 'nearest' })
}

function ir(resultado) {
	if (!resultado) return
	cerrarBusqueda()
	router.push(resultado.ruta)
}

function alPresionarTecla(evento) {
	if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
		evento.preventDefault()
		busquedaAbierta.value = true
		return
	}

	if (evento.key === 'Escape' && busquedaAbierta.value) {
		cerrarBusqueda()
	}
}

onMounted(() => window.addEventListener('keydown', alPresionarTecla))
onUnmounted(() => {
	window.removeEventListener('keydown', alPresionarTecla)
	document.body.style.overflow = ''
})
</script>

<template>
	<Teleport to="body">
		<div
			v-if="busquedaAbierta"
			class="vr-search-backdrop"
			@click.self="cerrarBusqueda()"
		>
			<div
				class="vr-search-panel"
				role="dialog"
				aria-modal="true"
				aria-label="Buscador global"
			>
				<div class="vr-search-top">
					<Icon nombre="search" :tamano="19" />
					<input
						ref="campo"
						v-model="consulta"
						type="search"
						class="vr-search-input"
						placeholder="Buscar grupos, personas, publicadores…"
						aria-label="Buscar en el sitio"
						autocomplete="off"
						@keydown.down.prevent="mover(1)"
						@keydown.up.prevent="mover(-1)"
						@keydown.enter.prevent="ir(resultados[seleccionado])"
					/>
					<kbd class="vr-search-kbd">ESC</kbd>
					<button
						type="button"
						class="btn-ghost p-1"
						aria-label="Cerrar buscador"
						@click="cerrarBusqueda()"
					>
						<Icon nombre="x" :tamano="17" />
					</button>
				</div>

				<div class="vr-search-results">
					<div v-if="cargando" class="px-2 py-3">
						<div class="vr-skeleton mb-2" style="height: 2.5rem"></div>
						<div class="vr-skeleton mb-2" style="height: 2.5rem"></div>
						<div class="vr-skeleton" style="height: 2.5rem"></div>
					</div>

					<template v-else>
						<template
							v-for="(resultado, i) in resultados"
							:key="`${resultado.grupo}-${resultado.titulo}-${i}`"
						>
							<div
								v-if="i === 0 || resultados[i - 1].grupo !== resultado.grupo"
								class="vr-search-group-label"
							>
								{{ resultado.grupo }}
							</div>
							<button
								type="button"
								class="vr-search-result"
								:class="{ 'is-active': i === seleccionado }"
								@mouseenter="seleccionado = i"
								@click="ir(resultado)"
							>
								<span class="vr-search-result-icon">
									<Icon :nombre="resultado.icono" :tamano="17" />
								</span>
								<span class="vr-search-result-text">
									<span class="vr-search-result-title">
										{{ resultado.titulo }}
									</span>
									<span class="vr-search-result-sub">
										{{ resultado.subtitulo }}
									</span>
								</span>
								<Icon
									nombre="arrow-right"
									:tamano="15"
									class="ms-auto flex-shrink-0 text-secondary"
								/>
							</button>
						</template>

						<div v-if="resultados.length === 0" class="vr-search-empty">
							No encontramos resultados para “{{ consulta }}”.
							<br />
							Prueba con un nombre, un número de grupo o una sección.
						</div>
					</template>
				</div>

				<div class="vr-search-footer">
					<span><kbd class="vr-search-kbd">↑</kbd> <kbd class="vr-search-kbd">↓</kbd> navegar · <kbd class="vr-search-kbd">Enter</kbd> abrir</span>
					<span><kbd class="vr-search-kbd">Ctrl</kbd> + <kbd class="vr-search-kbd">K</kbd> abrir en cualquier momento</span>
				</div>
			</div>
		</div>
	</Teleport>
</template>

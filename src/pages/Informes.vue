<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import {
	buscarDocumentos,
	mesActual,
	nombreMes,
	ultimosMeses,
	informesDelMes,
} from '@db'
import { PageHeader, EmptyState, Icon } from '@components'

// Archivo de informes: elige un mes y mira cómo quedó cada grupo;
// desde ahí se entra al informe de cada grupo o a su historial.
const grupos = ref([])
const informes = ref([])
const cargando = ref(true)
const mes = ref(mesActual())

const meses = ultimosMeses(24)

const porNumero = computed(() => {
	const mapa = new Map(informes.value.map((informe) => [Number(informe.grupo), informe]))
	return mapa
})

const filas = computed(() =>
	[...grupos.value]
		.sort((a, b) => Number(a.numero) - Number(b.numero))
		.map((grupo) => {
			const informe = porNumero.value.get(Number(grupo.numero)) || null
			return {
				numero: grupo.numero,
				responsable: grupo.responsable || 'Sin responsable',
				informe,
				estado: !informe
					? 'sin'
					: informe.estado === 'cerrado'
						? 'cerrado'
						: 'borrador',
				totales: informe?.totales || null,
			}
		})
)

const resumen = computed(() => {
	const conInforme = filas.value.filter((fila) => fila.informe)
	return {
		grupos: filas.value.length,
		cerrados: filas.value.filter((fila) => fila.estado === 'cerrado').length,
		borradores: filas.value.filter((fila) => fila.estado === 'borrador').length,
		sin: filas.value.filter((fila) => fila.estado === 'sin').length,
		personas: conInforme.reduce(
			(total, fila) => total + Number(fila.totales?.personas || 0),
			0
		),
		estudios: conInforme.reduce(
			(total, fila) => total + Number(fila.totales?.estudios || 0),
			0
		),
		horas: conInforme.reduce(
			(total, fila) => total + Number(fila.totales?.horas || 0),
			0
		),
	}
})

const sinDatos = computed(() => !cargando.value && grupos.value.length === 0)

function etiquetaEstado(estado) {
	if (estado === 'cerrado') return { texto: 'Cerrado', clase: 'text-bg-success' }
	if (estado === 'borrador') return { texto: 'Borrador', clase: 'text-bg-warning' }
	return { texto: 'Sin informe', clase: 'text-bg-secondary' }
}

async function cargarMes(valor) {
	cargando.value = true
	try {
		informes.value = (await informesDelMes(valor)) || []
	} catch (err) {
		console.error(err)
		informes.value = []
	} finally {
		cargando.value = false
	}
}

function imprimir() {
	window.print()
}

watch(mes, (valor) => cargarMes(valor))

onMounted(async () => {
	try {
		grupos.value = (await buscarDocumentos('grupos')) || []
	} finally {
		cargando.value = false
	}
	await cargarMes(mes.value)
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Archivo"
			titulo="Informes"
			descripcion="Resumen mensual por grupo: elige un mes para ver los informes guardados, entrar al detalle o revisar el historial de cada grupo."
		>
			<div class="d-flex flex-wrap gap-2 align-items-center">
				<select
					v-model="mes"
					class="form-select form-select-sm w-auto no-print"
					aria-label="Elegir mes del archivo"
				>
					<option v-for="m in meses" :key="m" :value="m">
						{{ nombreMes(m) }}
					</option>
				</select>
				<button
					type="button"
					class="btn btn-light btn-sm no-print"
					@click="imprimir()"
				>
					<Icon nombre="download" :tamano="15" class="me-1" />
					Imprimir
				</button>
			</div>
		</PageHeader>

		<div v-if="cargando" class="row g-3">
			<div v-for="n in 4" :key="n" class="col-12 col-sm-6 col-xl-3">
				<div class="vr-panel">
					<div class="vr-skeleton mb-2" style="height: 0.8rem; width: 50%"></div>
					<div class="vr-skeleton" style="height: 2rem; width: 70%"></div>
				</div>
			</div>
		</div>

		<EmptyState
			v-else-if="sinDatos"
			icono="chart"
			titulo="Todavía no hay grupos"
			mensaje="Cuando existan grupos registrados, aquí aparecerá el resumen del mes elegido."
		/>

		<template v-else>
			<p class="vr-eyebrow mb-3">Resumen de {{ nombreMes(mes) }}</p>

			<section class="vr-stats" aria-label="Totales del mes">
				<article class="vr-stat">
					<span class="vr-stat-label">Grupos cerrados</span>
					<strong class="vr-stat-value">
						{{ resumen.cerrados }}/{{ resumen.grupos }}
					</strong>
					<span class="vr-stat-hint">informes archivados</span>
				</article>
				<article class="vr-stat">
					<span class="vr-stat-label">En borrador</span>
					<strong class="vr-stat-value">{{ resumen.borradores }}</strong>
					<span class="vr-stat-hint">pendientes de cerrar</span>
				</article>
				<article class="vr-stat">
					<span class="vr-stat-label">Sin informe</span>
					<strong class="vr-stat-value">{{ resumen.sin }}</strong>
					<span class="vr-stat-hint">grupos sin iniciar</span>
				</article>
				<article class="vr-stat">
					<span class="vr-stat-label">Horas del mes</span>
					<strong class="vr-stat-value">{{ resumen.horas }}</strong>
					<span class="vr-stat-hint">{{ resumen.estudios }} estudios</span>
				</article>
			</section>

			<section class="vr-panel mt-4" aria-labelledby="detalle-titulo">
				<div class="vr-section-head mb-3">
					<div>
						<p class="vr-eyebrow mb-1">Detalle</p>
						<h2 id="detalle-titulo" class="h5 mb-0">
							Informes por grupo · {{ nombreMes(mes) }}
						</h2>
					</div>
				</div>

				<div class="table-responsive">
					<table class="table table-hover align-middle">
						<thead>
							<tr>
								<th scope="col">Grupo</th>
								<th scope="col">Responsable</th>
								<th scope="col" class="text-center">Estado</th>
								<th scope="col" class="text-end">Personas</th>
								<th scope="col" class="text-end">Estudios</th>
								<th scope="col" class="text-end">Horas</th>
								<th scope="col" class="text-end no-print">Acciones</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="fila in filas" :key="fila.numero">
								<td class="fw-semibold">Grupo {{ fila.numero }}</td>
								<td>{{ fila.responsable }}</td>
								<td class="text-center">
									<span
										class="badge"
										:class="etiquetaEstado(fila.estado).clase"
									>
										{{ etiquetaEstado(fila.estado).texto }}
									</span>
								</td>
								<td class="text-end">
									{{ fila.totales ? fila.totales.personas : '—' }}
								</td>
								<td class="text-end">
									{{ fila.totales ? fila.totales.estudios : '—' }}
								</td>
								<td class="text-end">
									{{ fila.totales ? fila.totales.horas : '—' }}
								</td>
								<td class="text-end no-print">
									<div class="d-flex flex-wrap gap-1 justify-content-end">
										<RouterLink
											:to="`/grupos/${fila.numero}?mes=${mes}`"
											class="btn btn-sm btn-light"
										>
											{{ fila.informe ? 'Abrir' : 'Iniciar' }}
										</RouterLink>
										<RouterLink
											:to="`/grupos/${fila.numero}/historial`"
											class="btn btn-sm btn-outline-secondary"
										>
											Historial
										</RouterLink>
									</div>
								</td>
							</tr>
							<tr v-if="filas.length === 0">
								<td colspan="7" class="text-center text-secondary py-4">
									No hay grupos registrados.
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<p class="text-secondary small mt-3 mb-0">
					<Icon nombre="info" :tamano="14" class="me-1" />
					El mes se cierra desde la página de cada grupo: el responsable lo
					llena, el secretario (SC) o un administrador lo archivan.
				</p>
			</section>
		</template>
	</div>
</template>

<style scoped>
.vr-stats {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 0.9rem;
}

.vr-stat {
	display: flex;
	flex-direction: column;
	padding: 1.1rem 1.2rem;
	border: 1px solid var(--vr-border);
	border-radius: var(--vr-radius);
	background: var(--vr-surface);
	box-shadow: var(--vr-shadow-sm);
}

.vr-stat-label {
	color: var(--vr-muted);
	font-size: 0.72rem;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
}

.vr-stat-value {
	margin-top: 0.35rem;
	font-size: clamp(1.7rem, 3vw, 2.2rem);
	font-weight: 700;
	letter-spacing: -0.04em;
	line-height: 1;
}

.vr-stat-hint {
	margin-top: 0.4rem;
	color: var(--vr-muted);
	font-size: 0.76rem;
}

@media (max-width: 991.98px) {
	.vr-stats {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@media (max-width: 575.98px) {
	.vr-stats {
		grid-template-columns: 1fr;
	}
}

@media print {
	.no-print {
		display: none !important;
	}
}
</style>

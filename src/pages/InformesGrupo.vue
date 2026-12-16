<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { historialGrupo, nombreMes } from '@db'
import { PageHeader, EmptyState, Icon } from '@components'

// histórico de un grupo: todos sus informes cerrados y en borrador,
// mes a mes, con el detalle congelado de cada periodo
const route = useRoute()
const numeroGrupo = Number(route.params.numero)

const informes = ref([])
const cargando = ref(true)
const abierto = ref(null) // mes expandido con su detalle

const totalHoras = computed(() =>
	informes.value.reduce((total, informe) => total + Number(informe.totales?.horas || 0), 0)
)
const totalEstudios = computed(() =>
	informes.value.reduce(
		(total, informe) => total + Number(informe.totales?.estudios || 0),
		0
	)
)

function alternar(informe) {
	abierto.value = abierto.value === informe.id ? null : informe.id
}

function etiquetaEstado(informe) {
	return informe.estado === 'cerrado'
		? { texto: 'Cerrado', clase: 'text-bg-success' }
		: { texto: 'Borrador', clase: 'text-bg-warning' }
}

function sumaDetalle(informe, campo) {
	return (informe.detalle || []).reduce(
		(total, fila) => total + Number(fila[campo] || 0),
		0
	)
}

onMounted(async () => {
	try {
		informes.value = (await historialGrupo(numeroGrupo)) || []
	} catch (err) {
		console.error(err)
		informes.value = []
	} finally {
		cargando.value = false
	}
})
</script>

<template>
	<div class="container vr-page">
		<PageHeader
			eyebrow="Archivo"
			:titulo="`Historial · Grupo ${numeroGrupo}`"
			descripcion="Todos los informes del grupo mes a mes. Cada mes cerrado queda congelado tal como se archivó."
			:volver="`/grupos/${numeroGrupo}`"
			volver-texto="Volver al grupo"
		>
			<span class="vr-chip">
				<Icon nombre="folder" :tamano="14" />
				{{ informes.length }} {{ informes.length === 1 ? 'mes' : 'meses' }}
			</span>
			<RouterLink to="/informes" class="btn btn-light btn-sm">
				<Icon nombre="chart" :tamano="15" class="me-1" />
				Archivo general
			</RouterLink>
		</PageHeader>

		<div v-if="cargando" class="vr-panel">
			<div class="d-flex align-items-center gap-3">
				<div class="vr-skeleton" style="width: 3rem; height: 3rem; border-radius: 10px"></div>
				<div class="flex-grow-1">
					<div class="vr-skeleton mb-2" style="height: 0.9rem; width: 45%"></div>
					<div class="vr-skeleton" style="height: 0.8rem; width: 70%"></div>
				</div>
			</div>
		</div>

		<EmptyState
			v-else-if="informes.length === 0"
			icono="folder"
			:titulo="`El grupo ${numeroGrupo} todavía no tiene informes`"
			mensaje="Cuando el responsable inicie el primer mes, aparecerá aquí con su evolución mes a mes."
		>
			<RouterLink :to="`/grupos/${numeroGrupo}`" class="btn btn-primary btn-sm">
				Ir al grupo
			</RouterLink>
		</EmptyState>

		<template v-else>
			<div class="vr-history-stats" aria-label="Totales del historial">
				<div class="vr-panel">
					<span class="text-secondary small">Meses archivados</span>
					<strong class="h4 mb-0">
						{{ informes.filter((i) => i.estado === 'cerrado').length }}
					</strong>
				</div>
				<div class="vr-panel">
					<span class="text-secondary small">Horas acumuladas</span>
					<strong class="h4 mb-0">{{ totalHoras }}</strong>
				</div>
				<div class="vr-panel">
					<span class="text-secondary small">Estudios acumulados</span>
					<strong class="h4 mb-0">{{ totalEstudios }}</strong>
				</div>
			</div>

			<section
				v-for="informe in informes"
				:key="informe.id"
				class="vr-panel vr-month mt-3"
			>
				<button
					type="button"
					class="vr-month-head"
					:aria-expanded="abierto === informe.id"
					@click="alternar(informe)"
				>
					<span class="d-flex flex-wrap align-items-center gap-2">
						<span class="fw-semibold">{{ nombreMes(informe.mes) }}</span>
						<span class="badge" :class="etiquetaEstado(informe).clase">
							{{ etiquetaEstado(informe).texto }}
						</span>
					</span>
					<span class="d-flex flex-wrap align-items-center gap-3 text-secondary small">
						<span>{{ informe.totales?.personas ?? 0 }} personas</span>
						<span>{{ informe.totales?.estudios ?? 0 }} estudios</span>
						<span>{{ informe.totales?.horas ?? 0 }} horas</span>
						<Icon
							nombre="chevron-down"
							:tamano="16"
							:class="abierto === informe.id ? 'vr-rotate' : ''"
						/>
					</span>
				</button>

				<div v-if="abierto === informe.id" class="vr-month-body">
					<div class="table-responsive">
						<table class="table table-sm table-hover align-middle">
							<thead>
								<tr>
									<th scope="col">Publicador</th>
									<th scope="col" class="text-center">Informe</th>
									<th scope="col" class="text-center">Horas</th>
									<th scope="col" class="text-center">Estudios</th>
									<th scope="col">Nota</th>
								</tr>
							</thead>
							<tbody>
								<tr v-for="fila in informe.detalle || []" :key="fila.publicadorId">
									<td>
										{{ fila.nombre }}
										<span class="text-secondary small text-capitalize">
											· {{ fila.tipo }}
										</span>
									</td>
									<td class="text-center">
										<Icon
											:nombre="fila.informe ? 'check' : 'x'"
											:tamano="15"
											:class="fila.informe ? 'text-success' : 'text-secondary'"
										/>
									</td>
									<td class="text-center">
										{{ fila.tipo === 'publicador' ? '—' : fila.horas }}
									</td>
									<td class="text-center">{{ fila.estudios }}</td>
									<td>{{ fila.comentario || '—' }}</td>
								</tr>
							</tbody>
							<tfoot>
								<tr>
									<th>Total</th>
									<td class="text-center">
										{{ informe.totales?.conInforme ?? 0 }}/{{
											informe.detalle?.length || 0
										}}
									</td>
									<td class="text-center">
										<b>{{ sumaDetalle(informe, 'horas') }}</b>
									</td>
									<td class="text-center">
										<b>{{ sumaDetalle(informe, 'estudios') }}</b>
									</td>
									<td></td>
								</tr>
							</tfoot>
						</table>
					</div>
					<p class="small text-secondary mt-2 mb-0">
						Archivado el
						{{
							informe.cerradoEn && typeof informe.cerradoEn.toDate === 'function'
								? informe.cerradoEn.toDate().toLocaleDateString('es-CO')
								: '—'
						}}.
						<RouterLink
							:to="`/grupos/${numeroGrupo}?mes=${informe.mes}`"
							class="ms-1"
						>
							Abrir en la página del grupo
						</RouterLink>
					</p>
				</div>
			</section>
		</template>
	</div>
</template>

<style scoped>
.vr-history-stats {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 0.9rem;
}

.vr-month {
	padding: 0;
	overflow: hidden;
}

.vr-month-head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 0.75rem;
	width: 100%;
	padding: 0.95rem 1.1rem;
	border: 0;
	background: transparent;
	color: var(--vr-text);
	text-align: left;
	cursor: pointer;
}

.vr-month-head:hover {
	background: var(--vr-surface-2);
}

.vr-month-body {
	padding: 0 1.1rem 1.1rem;
	border-top: 1px solid var(--vr-border);
}

.vr-month-body .table-responsive {
	margin-top: 0.9rem;
}

.vr-rotate {
	transition: transform 0.18s ease;
	transform: rotate(180deg);
}

@media (max-width: 575.98px) {
	.vr-history-stats {
		grid-template-columns: 1fr;
	}
}
</style>

<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { esAdmin, user } from '@db'
import { abrirBusqueda } from '@/assets/js/busquedaGlobal.js'
import Icon from './Icon.vue'

const anio = computed(() => new Date().getFullYear())
</script>

<template>
	<footer class="vr-footer">
		<div class="container">
			<div class="vr-footer-grid">
				<div class="vr-footer-brand">
					<RouterLink to="/" class="vr-brand mb-3">
						<img
							class="vr-logo"
							src="@/assets/img/favicon.png"
							alt="Logotipo de Villa Rocío"
							width="38"
							height="38"
						/>
						<span class="vr-brand-text">
							<span class="vr-brand-title">Villa Rocío</span>
							<span class="vr-brand-sub">Congregación</span>
						</span>
					</RouterLink>
					<p class="text-secondary small mb-3" style="max-width: 30ch">
						Información, grupos, agendas y territorios de la congregación en un
						solo lugar.
					</p>
					<button type="button" class="btn btn-light btn-sm" @click="abrirBusqueda()">
						<Icon nombre="search" :tamano="15" class="me-1" />
						Buscar en el sitio
					</button>
				</div>

				<div>
					<h3 class="vr-footer-title">Navegación</h3>
					<ul class="vr-footer-list">
						<li><RouterLink to="/">Inicio</RouterLink></li>
						<li><RouterLink to="/grupos">Grupos</RouterLink></li>
						<li><RouterLink to="/agenda">Agenda</RouterLink></li>
						<li><RouterLink to="/territorios">Territorios</RouterLink></li>
						<li v-if="user?.uid">
							<RouterLink to="/informes">Informes</RouterLink>
						</li>
					</ul>
				</div>

				<div>
					<h3 class="vr-footer-title">Agenda</h3>
					<ul class="vr-footer-list">
						<li>
							<RouterLink to="/agenda">Congregación</RouterLink>
						</li>
						<li>
							<RouterLink to="/agenda/ancianos">Ancianos</RouterLink>
						</li>
						<li>
							<RouterLink to="/agenda/ministeriales">Ministeriales</RouterLink>
						</li>
					</ul>
				</div>

				<div>
					<h3 class="vr-footer-title">Administración</h3>
					<ul class="vr-footer-list">
						<li v-if="esAdmin">
							<RouterLink to="/usuarios">Usuarios y roles</RouterLink>
						</li>
						<li v-if="user?.uid && !esAdmin">
							<RouterLink to="/informes">Informes</RouterLink>
						</li>
						<li v-if="!user?.uid">
							<button
								type="button"
								data-bs-toggle="modal"
								data-bs-target="#login-modal"
							>
								Iniciar sesión
							</button>
						</li>
					</ul>
				</div>
			</div>

			<div class="vr-footer-bottom">
				<span>© {{ anio }} Villa Rocío. Todos los derechos reservados.</span>
				<span class="d-inline-flex align-items-center gap-1">
					Hecho con
					<Icon nombre="check" :tamano="14" />
					para la congregación
				</span>
			</div>
		</div>
	</footer>
</template>

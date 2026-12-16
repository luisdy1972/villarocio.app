<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Modal, Collapse } from 'bootstrap'
import {
	user,
	email,
	password,
	SignInEmail,
	EndSession,
	perfil,
	esAdmin,
	esCoordinador,
	esSecretario,
	pendientesCantidad,
	enviarRestablecerPassword,
} from '@db'
import { notificar } from '@/assets/js/avisos.js'
import { abrirBusqueda } from '@/assets/js/busquedaGlobal.js'
import ThemeToggle from './ThemeToggle.vue'
import Icon from './Icon.vue'

const route = useRoute()
const router = useRouter()
const entrando = ref(false)
const enviandoReset = ref(false)
const menuUsuarioAbierto = ref(false)
const dropdownRef = ref(null)

const sesionIniciada = computed(() => Boolean(user.value?.uid))
// aviso de "algo por hacer": el punto de la entrada Pendientes
const tituloPendientes = computed(() =>
	pendientesCantidad.value === 1
		? 'Tienes 1 cosa por hacer'
		: `Tienes ${pendientesCantidad.value} cosas por hacer`
)
const nombreUsuario = computed(
	() => perfil.value?.nombre || user.value?.email || 'Mi cuenta'
)
const iniciales = computed(() => {
	const nombre = perfil.value?.nombre || user.value?.email || 'VR'
	return nombre
		.split(' ')
		.filter(Boolean)
		.slice(0, 2)
		.map((parte) => parte[0])
		.join('')
		.toUpperCase()
})
const rol = computed(() => {
	if (esAdmin.value) return 'Administrador'
	if (esCoordinador.value) return 'Coordinador (CORC)'
	if (esSecretario.value) return 'Secretario (SC)'
	return 'Usuario'
})

// cierra el modal de sesión y limpia cualquier fondo (backdrop) que
// haya quedado pegado, para no bloquear la navegación tras iniciar sesión
function cerrarModalLogin() {
	const elemento = document.getElementById('login-modal')
	if (!elemento) return
	const instancia = Modal.getInstance(elemento) || Modal.getOrCreateInstance(elemento)
	instancia.hide()
	setTimeout(() => {
		if (!elemento.classList.contains('show')) {
			document.querySelectorAll('.modal-backdrop').forEach((fondo) => fondo.remove())
			document.body.classList.remove('modal-open')
			document.body.style.removeProperty('overflow')
			document.body.style.removeProperty('padding-right')
		}
	}, 500)
}

async function iniciarSesion() {
	if (entrando.value) return
	entrando.value = true
	try {
		await SignInEmail()
		notificar(
			'¡Bienvenido! 🤝',
			'Iniciaste sesión correctamente. Ya puedes colaborar con el contenido.'
		)
		email.value = ''
		password.value = ''
		cerrarModalLogin()
	} catch (error) {
		notificar(
			'Credenciales incorrectas 🚫',
			'Verifica el correo y la contraseña e inténtalo de nuevo.',
			true
		)
	} finally {
		entrando.value = false
	}
}

// Firebase envía un correo con el enlace para definir la contraseña
async function olvideContrasena() {
	const correo = (email.value || '').trim()
	if (!correo || enviandoReset.value) return
	enviandoReset.value = true
	try {
		await enviarRestablecerPassword(correo)
		notificar(
			'Correo enviado 📧',
			`Enviamos un enlace a ${correo} para que definas tu contraseña. Si no lo ves, revisa la carpeta de spam.`
		)
	} catch (error) {
		notificar(
			'No se pudo enviar el correo 🚫',
			error?.message || 'Verifica el correo e inténtalo de nuevo.',
			true
		)
	} finally {
		enviandoReset.value = false
	}
}

async function cerrarSesion() {
	menuUsuarioAbierto.value = false
	try {
		await EndSession()
		notificar('Sesión cerrada 👋', 'Cerraste sesión correctamente.')
		if (route.meta.admin || route.meta.sesion) {
			router.push('/')
		}
	} catch (error) {
		console.error(error)
		notificar('No se pudo cerrar sesión', 'Inténtalo de nuevo.', true)
	}
}

function toggleMenuUsuario() {
	menuUsuarioAbierto.value = !menuUsuarioAbierto.value
}

function manejarClickFuera(evento) {
	if (dropdownRef.value && !dropdownRef.value.contains(evento.target)) {
		menuUsuarioAbierto.value = false
	}
}

function manejarTecla(evento) {
	if (evento.key === 'Escape') {
		menuUsuarioAbierto.value = false
	}
}

function cerrarMenuMovil() {
	const menu = document.getElementById('menu-principal')
	if (!menu || !menu.classList.contains('show')) return
	Collapse.getOrCreateInstance(menu, { toggle: false }).hide()
	// respaldo: si el menú quedó en transición, se colapsa a mano
	setTimeout(() => {
		if (menu.classList.contains('show')) {
			menu.classList.remove('show')
			menu.style.height = ''
		}
	}, 400)
}

onMounted(() => {
	document.addEventListener('click', manejarClickFuera)
	document.addEventListener('keydown', manejarTecla)
})

onBeforeUnmount(() => {
	document.removeEventListener('click', manejarClickFuera)
	document.removeEventListener('keydown', manejarTecla)
})

watch(
	() => route.fullPath,
	() => {
		menuUsuarioAbierto.value = false
		cerrarMenuMovil()
	}
)
</script>

<template>
	<nav class="navbar navbar-expand-lg sticky-top vr-navbar">
		<div class="container">
			<RouterLink to="/" class="navbar-brand vr-brand">
				<img class="vr-logo" src="@/assets/img/favicon.png" alt="Logotipo de Villa Rocío" width="38"
					height="38" />
				<span class="vr-brand-text">
					<span class="vr-brand-title">Villa Rocío</span>
					<span class="vr-brand-sub d-none d-sm-block">Congregación</span>
				</span>
			</RouterLink>

			<div class="d-flex align-items-center gap-2 ms-auto order-lg-3">
				<button type="button" class="vr-icon-btn d-none d-sm-inline-flex" aria-label="Buscar en el sitio"
					title="Buscar (Ctrl + K)" @click="abrirBusqueda()">
					<Icon nombre="search" :tamano="19" />
				</button>

				<ThemeToggle />

				<div v-if="sesionIniciada" ref="dropdownRef" class="dropdown vr-nav-user-dropdown">
					<button type="button" class="vr-nav-user" :class="{ show: menuUsuarioAbierto }"
						:aria-expanded="menuUsuarioAbierto" aria-label="Menú de la cuenta"
						@click.stop="toggleMenuUsuario">
						<span class="vr-avatar">{{ iniciales }}</span>
						<span class="vr-nav-user-name d-none d-xl-inline">
							{{ nombreUsuario }}
						</span>
						<Icon nombre="chevron-down" :tamano="14" class="d-none d-sm-block" />
					</button>
					<ul class="dropdown-menu dropdown-menu-end mt-2" :class="{ show: menuUsuarioAbierto }">
						<li class="px-3 py-2">
							<div class="fw-semibold small">{{ nombreUsuario }}</div>
							<div class="text-secondary small mb-1">{{ user.email }}</div>
							<span class="badge badge-soft">{{ rol }}</span>
						</li>
						<li>
							<hr class="dropdown-divider" />
						</li>
						<li v-if="sesionIniciada">
							<RouterLink to="/pendientes" class="dropdown-item" @click="menuUsuarioAbierto = false">
								<Icon nombre="check" :tamano="16" class="me-2" />
								Mis pendientes
								<span
									v-if="pendientesCantidad > 0"
									class="vr-nav-dot"
									:title="tituloPendientes"
									aria-hidden="true"
								></span>
							</RouterLink>
						</li>
						<li v-if="esAdmin">
							<RouterLink to="/usuarios" class="dropdown-item" @click="menuUsuarioAbierto = false">
								<Icon nombre="shield" :tamano="16" class="me-2" />
								Usuarios
							</RouterLink>
						</li>
						<li>
							<RouterLink to="/informes" class="dropdown-item" @click="menuUsuarioAbierto = false">
								<Icon nombre="chart" :tamano="16" class="me-2" />
								Informes
							</RouterLink>
						</li>
						<li>
							<hr class="dropdown-divider" />
						</li>
						<li>
							<button type="button" class="dropdown-item text-danger" @click="cerrarSesion()">
								<Icon nombre="logout" :tamano="16" class="me-2" />
								Cerrar sesión
							</button>
						</li>
					</ul>
				</div>

				<button v-else type="button" class="btn btn-primary btn-sm d-inline-flex align-items-center gap-1"
					data-bs-toggle="modal" data-bs-target="#login-modal" aria-label="Iniciar sesión">
					<Icon nombre="login" :tamano="16" />
					<span class="d-none d-md-inline">Entrar</span>
				</button>

				<button class="navbar-toggler d-lg-none" type="button" data-bs-toggle="collapse"
					data-bs-target="#menu-principal" aria-controls="menu-principal" aria-expanded="false"
					aria-label="Abrir menú de navegación">
					<span class="navbar-toggler-icon"></span>
				</button>
			</div>

			<div id="menu-principal" class="collapse navbar-collapse order-lg-2">
				<div class="vr-menu-close d-flex d-lg-none justify-content-end">
					<button type="button" class="vr-icon-btn" aria-label="Cerrar menú" title="Cerrar menú"
						@click="cerrarMenuMovil()">
						<Icon nombre="x" :tamano="18" />
					</button>
				</div>
				<ul class="navbar-nav ms-lg-auto align-items-lg-center">
					<li class="nav-item">
						<RouterLink to="/" class="nav-link" active-class="" exact-active-class="active"
							@click="cerrarMenuMovil()">
							Inicio
						</RouterLink>
					</li>
					<li class="nav-item">
						<RouterLink to="/grupos" class="nav-link" active-class="active" @click="cerrarMenuMovil()">
							Grupos
						</RouterLink>
					</li>
					<li class="nav-item dropdown d-flex align-items-center">
						<RouterLink to="/agenda" class="nav-link vr-nav-agenda-link" active-class="active"
							@click="cerrarMenuMovil()">
							Agenda
						</RouterLink>
					</li>
					<li class="nav-item">
						<RouterLink to="/territorios" class="nav-link" active-class="active" @click="cerrarMenuMovil()">
							Territorios
						</RouterLink>
					</li>
					<li v-if="sesionIniciada" class="nav-item">
						<RouterLink to="/pendientes" class="nav-link" active-class="active" @click="cerrarMenuMovil()">
							Pendientes
							<span
								v-if="pendientesCantidad > 0"
								class="vr-nav-dot"
								:title="tituloPendientes"
								aria-hidden="true"
							></span>
						</RouterLink>
					</li>
					<li v-if="sesionIniciada" class="nav-item">
						<RouterLink to="/informes" class="nav-link" active-class="active" @click="cerrarMenuMovil()">
							Informes
						</RouterLink>
					</li>
					<li v-if="esAdmin" class="nav-item">
						<RouterLink to="/usuarios" class="nav-link" active-class="active" @click="cerrarMenuMovil()">
							Usuarios
						</RouterLink>
					</li>
					<li class="nav-item d-sm-none">
						<button type="button" class="nav-link w-100 text-start border-0 bg-transparent"
							@click="abrirBusqueda(); cerrarMenuMovil()">
							Buscar
						</button>
					</li>
				</ul>
			</div>
		</div>
	</nav>

	<!-- modal de inicio de sesión -->
	<form id="login-modal" class="modal fade vr-modal" tabindex="-1" aria-labelledby="login-modal-titulo"
		aria-hidden="true" @submit.prevent="iniciarSesion()">
		<div class="modal-dialog modal-dialog-centered">
			<div class="modal-content">
				<div class="modal-header">
					<div>
						<p class="vr-eyebrow mb-1">Cuenta</p>
						<h2 class="modal-title fs-5" id="login-modal-titulo">
							Iniciar sesión
						</h2>
					</div>
					<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
				</div>
				<div class="modal-body">
					<div class="mb-3">
						<label for="login-email" class="form-label">
							Correo electrónico
						</label>
						<input id="login-email" required type="email" class="form-control" placeholder="tu@correo.com"
							autocomplete="username" v-model="email" />
					</div>
					<div class="mb-3">
						<label for="login-password" class="form-label">Contraseña</label>
						<input id="login-password" required type="password" class="form-control"
							placeholder="Tu contraseña" autocomplete="current-password" v-model="password" />
						<div class="text-end mt-1">
							<button type="button" class="vr-link-btn"
								:disabled="entrando || enviandoReset || email.trim() === ''"
								@click="olvideContrasena()">
								<span v-if="enviandoReset" class="spinner-border spinner-border-sm me-1"
									aria-hidden="true"></span>
								{{ enviandoReset ? 'Enviando…' : '¿Olvidaste tu contraseña?' }}
							</button>
						</div>
					</div>
					<p class="small text-secondary mb-0">
						No hay registro público. Si necesitas una cuenta, pídesela a un
						administrador.
					</p>
				</div>
				<div class="modal-footer">
					<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
						Cancelar
					</button>
					<button type="submit" class="btn btn-primary" :disabled="entrando || email == '' || password == ''">
						<span v-if="entrando" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
						{{ entrando ? 'Entrando…' : 'Entrar' }}
					</button>
				</div>
			</div>
		</div>
	</form>
</template>

<style scoped>
.vr-menu-close {
	margin-bottom: 0.5rem;
}

.vr-link-btn {
	padding: 0;
	border: 0;
	background: transparent;
	color: var(--vr-accent);
	font-size: 0.85rem;
	text-decoration: none;
}

.vr-link-btn:hover:not(:disabled) {
	text-decoration: underline;
}

.vr-link-btn:disabled {
	color: var(--vr-muted);
	opacity: 0.6;
}

/* punto que se enciende mientras quede algo por hacer en Pendientes */
.vr-nav-dot {
	display: inline-block;
	width: 7px;
	height: 7px;
	margin-left: 0.35rem;
	border-radius: 50%;
	background: var(--bs-danger, #dc3545);
	vertical-align: middle;
	position: relative;
	top: -1px;
	box-shadow: 0 0 0 3px color-mix(in srgb, var(--bs-danger, #dc3545) 18%, transparent);
}
</style>

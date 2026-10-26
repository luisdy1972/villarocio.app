<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
	perfil,
	esAdmin,
	listarUsuarios,
	crearCuenta,
	cambiarRol,
	activarUsuario,
	enviarRestablecerPassword,
} from '@db'
import { Loading } from '@components'
import { notificar } from '@/assets/js/avisos.js'
import { confirmar } from '@/assets/js/confirmacion.js'

const router = useRouter()

const usuarios = ref([])
const cargando = ref(true)
const creando = ref(false)

const nuevo = ref({ nombre: '', email: '', password: '', rol: 'usuario' })

async function recargar() {
	cargando.value = true
	try {
		usuarios.value = await listarUsuarios()
	} catch (err) {
		console.error(err)
		notificar(
			'No se pudo cargar la lista 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		cargando.value = false
	}
}

async function guardarNuevoUsuario() {
	if (creando.value) return
	creando.value = true
	try {
		const creado = await crearCuenta(
			nuevo.value.email,
			nuevo.value.password,
			nuevo.value.nombre,
			nuevo.value.rol
		)
		notificar(
			'Usuario creado ✔',
			`La cuenta de ${creado.email} ya puede iniciar sesión con su contraseña.`
		)
		nuevo.value = { nombre: '', email: '', password: '', rol: 'usuario' }
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo crear el usuario 🚫', err.message, true)
	} finally {
		creando.value = false
	}
}

// roles disponibles en el panel
const ROLES = [
	{ valor: 'usuario', nombre: 'Usuario' },
	{ valor: 'corc', nombre: 'Coordinador (CORC)' },
	{ valor: 'admin', nombre: 'Administrador' },
]

function nombreRol(rol) {
	return ROLES.find((r) => r.valor === rol)?.nombre || 'Usuario'
}

function colorRol(rol) {
	if (rol === 'admin') return 'text-bg-primary'
	if (rol === 'corc') return 'text-bg-warning'
	return 'text-bg-secondary'
}

async function asignarRol(usuario, nuevoRol) {
	if (!nuevoRol || nuevoRol === usuario.rol) return
	try {
		await cambiarRol(usuario.id, nuevoRol)
		notificar('Rol actualizado ✔', `${usuario.email} ahora es ${nombreRol(nuevoRol)}.`)
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo cambiar el rol 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
		await recargar()
	}
}

async function eliminarUsuario(usuario) {
	const confirmado = await confirmar({
		titulo: 'Eliminar usuario',
		mensaje: `¿Seguro que quieres eliminar a ${usuario.email}? Su cuenta quedará desactivada y no podrá usar la aplicación; podrás reactivarla más adelante.`,
	})
	if (!confirmado) return

	try {
		await activarUsuario(usuario.id, false)
		notificar(
			'Usuario eliminado 🗑',
			`La cuenta de ${usuario.email} quedó desactivada; puede reactivarse cuando quieras.`,
			'eliminar'
		)
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo eliminar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

async function restaurarUsuario(usuario) {
	const confirmado = await confirmar({
		titulo: 'Reactivar usuario',
		mensaje: `¿Reactivar la cuenta de ${usuario.email}? Volverá a poder usar la aplicación.`,
		etiqueta: 'Reactivar',
		color: 'btn-primary',
	})
	if (!confirmado) return

	try {
		await activarUsuario(usuario.id, true)
		notificar('Usuario reactivado ✔', `${usuario.email} ya puede usar la aplicación.`)
		await recargar()
	} catch (err) {
		console.error(err)
		notificar('No se pudo reactivar 🚫', 'Ocurrió un error, inténtalo de nuevo.', true)
	}
}

async function restablecerContrasena(usuario) {
	try {
		await enviarRestablecerPassword(usuario.email)
		notificar(
			'Correo enviado 📧',
			`Se envió a ${usuario.email} el enlace para definir su contraseña.`
		)
	} catch (err) {
		console.error(err)
		notificar('No se pudo enviar el correo 🚫', err.message, true)
	}
}

function fechaCreacion(usuario) {
	if (!usuario.creadoEn || typeof usuario.creadoEn.toDate !== 'function') return '—'
	return usuario.creadoEn.toDate().toLocaleDateString('es-CO')
}

// si le quitan el rol de administrador estando en la página, se sale
watch(esAdmin, (esAdministrador) => {
	if (!esAdministrador) router.push('/')
})

onMounted(() => {
	recargar()
})
</script>

<template>
	<section class="container pb-5">
		<h2 class="pt-4 pb-3 border-bottom">Administración de usuarios</h2>

		<!-- crear usuario -->
		<div class="card mb-4">
			<div class="card-header">Crear usuario</div>
			<form @submit.prevent="guardarNuevoUsuario()">
				<div class="card-body d-flex flex-column">
					<div class="row g-3">
						<div class="col-12 col-md-6">
							<label class="form-label" for="usuario-nombre">Nombre</label>
							<input
								id="usuario-nombre"
								type="text"
								class="form-control"
								placeholder="Nombre y apellido"
								v-model="nuevo.nombre"
							/>
						</div>
						<div class="col-12 col-md-6">
							<label class="form-label" for="usuario-correo">
								Correo electrónico
							</label>
							<input
								id="usuario-correo"
								required
								type="email"
								class="form-control"
								placeholder="ejemplo@correo.com"
								v-model="nuevo.email"
							/>
						</div>
						<div class="col-12 col-md-6">
							<label class="form-label" for="usuario-clave">Contraseña</label>
							<input
								id="usuario-clave"
								required
								minlength="6"
								type="password"
								class="form-control"
								placeholder="Mínimo 6 caracteres"
								v-model="nuevo.password"
							/>
						</div>
						<div class="col-12 col-md-6">
							<label class="form-label" for="usuario-rol">Rol</label>
							<select id="usuario-rol" class="form-select" v-model="nuevo.rol">
								<option
									v-for="rol in ROLES"
									:key="rol.valor"
									:value="rol.valor"
								>
									{{ rol.nombre }}
								</option>
							</select>
						</div>
					</div>
					<div class="mt-3">
						<button
							type="submit"
							class="btn btn-primary"
							:disabled="creando || nuevo.email == '' || nuevo.password == ''"
						>
							<span
								v-if="creando"
								class="spinner-border spinner-border-sm me-1"
								aria-hidden="true"
							></span>
							{{ creando ? 'Creando…' : 'Crear usuario' }}
						</button>
					</div>
				</div>
			</form>
		</div>

		<div v-if="cargando" class="d-flex justify-content-center py-5">
			<Loading />
		</div>

		<div v-else>
			<div class="table-responsive">
				<table class="table table-bordered table-hover align-middle">
					<thead class="table-primary">
						<tr>
							<th scope="col">Nombre</th>
							<th scope="col">Correo</th>
							<th scope="col">Rol</th>
							<th scope="col">Estado</th>
							<th scope="col">Creado</th>
							<th scope="col" class="text-center">Acciones</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="usuario in usuarios" :key="usuario.id">
							<td>{{ usuario.nombre }}</td>
							<td>{{ usuario.email }}</td>
							<td>
								<span :class="`badge ${colorRol(usuario.rol)}`">
									{{ nombreRol(usuario.rol) }}
								</span>
							</td>
							<td>
								<span
									:class="`badge ${usuario.activo ? 'text-bg-success' : 'text-bg-danger'}`"
								>
									{{ usuario.activo ? 'Activo' : 'Desactivado' }}
								</span>
							</td>
							<td>{{ fechaCreacion(usuario) }}</td>
							<td>
								<div class="d-flex flex-wrap gap-1 justify-content-center">
									<select
										v-if="usuario.id != perfil?.uid"
										class="form-select form-select-sm w-auto"
										:value="usuario.rol"
										@change="asignarRol(usuario, $event.target.value)"
										:title="`Rol de ${usuario.email}`"
									>
										<option
											v-for="rol in ROLES"
											:key="rol.valor"
											:value="rol.valor"
										>
											{{ rol.nombre }}
										</option>
									</select>
									<button
										type="button"
										class="btn btn-sm btn-outline-info"
										@click="restablecerContrasena(usuario)"
									>
										Restablecer clave
									</button>
									<button
										v-if="usuario.activo"
										type="button"
										class="btn btn-sm btn-outline-danger"
										@click="eliminarUsuario(usuario)"
									>
										Eliminar
									</button>
									<button
										v-else
										type="button"
										class="btn btn-sm btn-outline-success"
										@click="restaurarUsuario(usuario)"
									>
										Reactivar
									</button>
								</div>
							</td>
						</tr>
						<tr v-if="usuarios.length == 0">
							<td colspan="6" class="text-center text-muted">
								Todavía no hay usuarios registrados.
							</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p class="text-muted small">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="14"
					height="14"
					fill="currentColor"
					class="bi bi-info-circle me-1"
					viewBox="0 0 16 16"
				>
					<path
						d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z"
					/>
					<path
						d="m8.93 6.588-2.29.287-.082.38.43.083c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.126-.414.18-.861.18-.345 0-.464-.119-.584-.315L8.93 6.588zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0z"
					/>
				</svg>
				Al eliminar un usuario su cuenta se <b>desactiva</b>: no podrá usar la
				aplicación, pero puedes reactivarla cuando quieras. Solo los
				administradores pueden crear, eliminar usuarios y cambiar sus roles.
				Los <b>coordinadores de conferencias (CORC)</b> y los administradores
				pueden editar las agendas de ancianos y ministeriales.
			</p>
		</div>
	</section>
</template>

<style scoped>
.table td {
	vertical-align: middle;
}
</style>

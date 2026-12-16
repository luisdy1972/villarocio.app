import { ref, computed } from 'vue'
import {
	collection,
	doc,
	getDoc,
	getDocs,
	setDoc,
	updateDoc,
	runTransaction,
	onSnapshot,
	serverTimestamp,
	query,
	where,
} from 'firebase/firestore'
import { signOut } from 'firebase/auth'
import { auth, db, firebaseConfig } from '@db'
import { user } from './user.js'
import { notificar } from '@/assets/js/avisos.js'

// perfil (documento de la colección `usuarios`) del usuario con sesión iniciada
const perfil = ref(null)
// true cuando ya se conoce el resultado de la carga del perfil
const perfilListo = ref(false)

const esAdmin = computed(() => perfil.value?.rol === 'admin')
const esCoordinador = computed(() => perfil.value?.rol === 'corc')
// secretario (SC): archiva y cierra los informes mensuales de los grupos
const esSecretario = computed(() => perfil.value?.rol === 'secretario')
const usuarioActivo = computed(
	() => user.value?.uid != undefined && perfil.value?.activo === true
)
// el secretario o el administrador cierran (archivan) el mes de un informe
const puedeCerrarInformes = computed(
	() =>
		usuarioActivo.value &&
		(perfil.value?.rol === 'admin' || perfil.value?.rol === 'secretario')
)
// administrador o coordinador de conferencias (CORC), con cuenta activa
const puedeEditarAgenda = computed(
	() =>
		usuarioActivo.value &&
		(perfil.value?.rol === 'admin' || perfil.value?.rol === 'corc')
)

let desuscribirPerfil = null

// roles válidos de la aplicación
const ROLES = ['usuario', 'corc', 'secretario', 'admin']

function rolValido(rol) {
	return ROLES.includes(rol) ? rol : 'usuario'
}

function datosPerfil(userLogin, rol, creadoPor) {
	return {
		uid: userLogin.uid,
		email: userLogin.email || '',
		nombre: userLogin.displayName || userLogin.email || 'Sin nombre',
		rol,
		activo: true,
		creadoPor: creadoPor || null,
		creadoEn: serverTimestamp(),
	}
}

function perfilLocal(datos) {
	return {
		uid: datos.uid,
		email: datos.email,
		nombre: datos.nombre,
		rol: datos.rol,
		activo: datos.activo,
		// vínculo con un anciano o ministerial y con los grupos donde sirve
		personaId: datos.personaId || null,
		personaTipo: datos.personaTipo || null,
		grupos: Array.isArray(datos.grupos) ? datos.grupos : [],
		creadoEn: datos.creadoEn,
		creadoPor: datos.creadoPor,
	}
}

function perderSuscripcion() {
	if (typeof desuscribirPerfil === 'function') desuscribirPerfil()
	desuscribirPerfil = null
}

// escucha cambios del perfil propio: si un administrador lo desactiva,
// se expulsa de la aplicación en ese momento
function escucharPerfil(uid) {
	perderSuscripcion()
	desuscribirPerfil = onSnapshot(
		doc(db, 'usuarios', uid),
		(snap) => {
			if (!snap.exists()) return
			const datos = { id: snap.id, ...snap.data() }
			perfil.value = perfilLocal(datos)
			if (datos.activo === false) expulsarPorDesactivacion()
		},
		(err) => {
			console.error(err)
		}
	)
}

async function expulsarPorDesactivacion() {
	perderSuscripcion()
	perfil.value = null
	user.value = {}
	try {
		await signOut(auth)
	} catch (err) {
		console.error(err)
	}
	notificar(
		'Cuenta desactivada 🚫',
		'Tu cuenta fue desactivada por un administrador; comunícate con él para más información.',
		true
	)
}

// el primer usuario que inicia sesión se autopromueve a administrador;
// la transacción garantiza que solo uno logre el puesto
async function reclamarPrimerAdmin(userLogin) {
	try {
		return await runTransaction(db, async (transaction) => {
			const referencia = doc(db, 'config', 'aplicacion')
			const config = await transaction.get(referencia)
			if (config.exists() && config.data().primerAdminAsignado === true) {
				return false
			}
			transaction.set(
				referencia,
				{
					primerAdminAsignado: true,
					primerAdminUid: userLogin.uid,
					asignadoEn: serverTimestamp(),
				},
				{ merge: true }
			)
			return true
		})
	} catch (err) {
		console.error(err)
		return false
	}
}

// carga el perfil del usuario con sesión iniciada y lo mantiene al día
async function cargarPerfil(userLogin) {
	perderSuscripcion()
	perfil.value = null
	perfilListo.value = false

	if (!userLogin) {
		perfilListo.value = true
		return
	}

	const miDocumento = doc(db, 'usuarios', userLogin.uid)

	try {
		const snap = await getDoc(miDocumento)

		if (snap.exists()) {
			perfil.value = perfilLocal(snap.data())
			if (perfil.value.activo === false) {
				await expulsarPorDesactivacion()
				return
			}
			escucharPerfil(userLogin.uid)
			return
		}

		// primer inicio de sesión: se crea el perfil del usuario
		const config = await getDoc(doc(db, 'config', 'aplicacion'))
		let creadoPor = 'registro'

		if (!config.exists()) {
			if (await reclamarPrimerAdmin(userLogin)) creadoPor = 'bootstrap'
		} else if (config.data().primerAdminUid === userLogin.uid) {
			// reparación: reclamó el puesto pero no se llegó a crear el perfil
			creadoPor = 'bootstrap'
		}

		const rolInicial = creadoPor === 'bootstrap' ? 'admin' : 'usuario'
		const nuevosDatos = datosPerfil(userLogin, rolInicial, creadoPor)

		await setDoc(miDocumento, nuevosDatos)
		perfil.value = perfilLocal(nuevosDatos)
		escucharPerfil(userLogin.uid)
	} catch (err) {
		console.error(err)
		notificar(
			'No se pudo cargar tu perfil 🤔',
			'Verifica tu conexión e inténtalo de nuevo.',
			true
		)
	} finally {
		perfilListo.value = true
	}
}

/* ---------- operaciones del administrador de usuarios ---------- */

async function listarUsuarios() {
	const snap = await getDocs(collection(db, 'usuarios'))
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	lista.sort((a, b) => (a.nombre > b.nombre ? 1 : a.nombre < b.nombre ? -1 : 0))
	return lista
}

// crea la cuenta en Firebase Authentication por la API REST para que la
// sesión del administrador no se vea alterada (el token devuelto se descarta)
async function crearCuenta(emailNuevo, passwordNueva, nombre, rol, vinculo) {
	const respuesta = await fetch(
		`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseConfig.apiKey}`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				email: emailNuevo,
				password: passwordNueva,
				returnSecureToken: true,
			}),
		}
	)
	const datos = await respuesta.json()

	if (!respuesta.ok) throw new Error(mensajeError(datos?.error?.message))

	const nuevoUsuario = {
		uid: datos.localId,
		email: emailNuevo,
		nombre: nombre || emailNuevo,
		rol: rolValido(rol),
		activo: true,
		personaId: vinculo?.personaId || null,
		personaTipo: vinculo?.personaId ? vinculo.personaTipo : null,
		grupos: normalizarGrupos(vinculo?.grupos),
		creadoPor: user.value?.uid || null,
		creadoEn: serverTimestamp(),
	}
	await setDoc(doc(db, 'usuarios', datos.localId), nuevoUsuario)

	return nuevoUsuario
}

async function cambiarRol(uid, rol) {
	await updateDoc(doc(db, 'usuarios', uid), { rol: rolValido(rol) })
}

/* ---------- vínculo usuario ↔ anciano/ministerial ↔ grupos ---------- */

function normalizarGrupos(grupos) {
	if (!Array.isArray(grupos)) return []
	return [...new Set(grupos.map(Number).filter((n) => Number.isFinite(n) && n > 0))].sort(
		(a, b) => a - b
	)
}

// cuenta (si existe) vinculada a una persona; la relación es 1 a 1
async function usuarioDePersona(personaId) {
	if (!personaId) return null
	const snap = await getDocs(
		query(collection(db, 'usuarios'), where('personaId', '==', personaId))
	)
	let encontrado = null
	snap.forEach((documento) => {
		encontrado = { id: documento.id, ...documento.data() }
	})
	return encontrado
}

// asocia una cuenta con un anciano o ministerial y con los grupos donde
// sirve (solo administradores; las reglas de Firestore lo verifican)
async function actualizarVinculo(uid, vinculo) {
	const personaId = vinculo?.personaId || null
	const personaTipo = personaId ? vinculo.personaTipo : null
	const grupos = normalizarGrupos(vinculo?.grupos)

	// una persona solo puede tener una cuenta: si otra cuenta la tenía,
	// se le quita el enlace
	if (personaId && personaTipo) {
		const dueno = await usuarioDePersona(personaId)
		if (dueno && dueno.id !== uid) {
			await updateDoc(doc(db, 'usuarios', dueno.id), {
				personaId: null,
				personaTipo: null,
			})
		}
	}

	const actual = await getDoc(doc(db, 'usuarios', uid))
	const anteriorId = actual.data()?.personaId || null
	const anteriorTipo = actual.data()?.personaTipo || null

	// se limpia el enlace inverso de la persona anterior
	if (anteriorId && anteriorTipo && anteriorId !== personaId) {
		await updateDoc(doc(db, anteriorTipo, anteriorId), { usuarioUid: null })
	}

	await updateDoc(doc(db, 'usuarios', uid), { personaId, personaTipo, grupos })

	// enlace inverso en la persona: permite saber (sin leer `usuarios`)
	// si un anciano o ministerial ya tiene cuenta, por ejemplo para
	// asignarle sus conferencias como pendientes
	if (personaId && personaTipo) {
		await updateDoc(doc(db, personaTipo, personaId), { usuarioUid: uid })
	}
}

// "eliminar" un usuario lo desactiva: no podrá usar la aplicación,
// pero la cuenta puede volver a activarse
async function activarUsuario(uid, activo) {
	await updateDoc(doc(db, 'usuarios', uid), { activo })
}

// Firebase envía al usuario un correo oficial para que defina su contraseña
async function enviarRestablecerPassword(emailUsuario) {
	const respuesta = await fetch(
		`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${firebaseConfig.apiKey}`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				requestType: 'PASSWORD_RESET',
				email: emailUsuario,
			}),
		}
	)
	const datos = await respuesta.json()

	if (!respuesta.ok) throw new Error(mensajeError(datos?.error?.message))

	return true
}

function mensajeError(codigo) {
	const texto = String(codigo || '')
	const mensajes = {
		EMAIL_EXISTS: 'Ese correo electrónico ya está registrado.',
		INVALID_EMAIL: 'El correo electrónico no es válido.',
		EMAIL_NOT_FOUND: 'No existe ninguna cuenta con ese correo.',
		TOO_MANY_ATTEMPTS_TRY_LATER: 'Demasiados intentos, inténtalo más tarde.',
		OPERATION_NOT_ALLOWED:
			'La creación de cuentas está deshabilitada en la consola de Firebase.',
	}
	if (mensajes[texto]) return mensajes[texto]
	if (texto.startsWith('WEAK_PASSWORD')) {
		return 'La contraseña debe tener al menos 6 caracteres.'
	}
	return `No se pudo completar la operación. (${texto || 'error desconocido'})`
}

export {
	perfil,
	perfilListo,
	esAdmin,
	esCoordinador,
	esSecretario,
	puedeCerrarInformes,
	puedeEditarAgenda,
	usuarioActivo,
	cargarPerfil,
	listarUsuarios,
	crearCuenta,
	cambiarRol,
	activarUsuario,
	enviarRestablecerPassword,
	usuarioDePersona,
	actualizarVinculo,
}

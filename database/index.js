import { initializeApp } from 'firebase/app'
import { getAuth, onAuthStateChanged } from 'firebase/auth'
import { firebaseConfig } from './firebaseConfig'
import {
	getFirestore,
	collection,
	doc,
	query,
	getDocs,
	addDoc,
	setDoc,
	deleteDoc,
	where,
	updateDoc,
} from 'firebase/firestore'

import { user, email, password, SignInEmail, EndSession } from './user.js'
import {
	perfil,
	perfilListo,
	esAdmin,
	esCoordinador,
	puedeEditarAgenda,
	usuarioActivo,
	cargarPerfil,
	listarUsuarios,
	crearCuenta,
	cambiarRol,
	activarUsuario,
	enviarRestablecerPassword,
} from './usuarios.js'

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
auth.languageCode = 'es'
const db = getFirestore(app)

// se resuelve cuando se conoce la sesión y el perfil del usuario;
// el router la usa antes de permitir rutas de administración
let resolverSesion
const sesionLista = new Promise((resolver) => {
	resolverSesion = resolver
})

// evento que vigila la autenticación
onAuthStateChanged(auth, async (userLogin) => {
	try {
		if (!userLogin) {
			user.value = {}
		} else {
			user.value = userLogin
		}
		await cargarPerfil(userLogin)
	} catch (err) {
		console.error(err)
	} finally {
		resolverSesion()
	}
})

async function buscarDocumentos(colle, condition) {
	// el id del documento en una pripiedad del documento
	let documentos = []
	if (condition) {
		try {
			const consulta = await getDocs(
				query(
					collection(db, colle),
					where(condition[0], condition[1], condition[2])
				)
			)
			consulta.forEach((doc) => {
				let documento = doc.data()
				documento.id = doc.id
				documentos.push(documento)
			})
			return documentos
		} catch (err) {
			console.error(err)
		}
	} else {
		// el id del documento en una pripiedad del documento
		try {
			const consulta = await getDocs(query(collection(db, colle)))
			consulta.forEach((doc) => {
				let documento = doc.data()
				documento.id = doc.id
				documentos.push(documento)
			})
			return documentos
		} catch (err) {
			console.error(err)
		}
	}
}

async function actualizarDocumento(colle, id, data) {
	try {
		return await updateDoc(doc(db, colle, id), data)
	} catch (error) {
		console.error(error)
	}
}

async function guardarActualizarDocumento(colle, data, id) {
	try {
		if (!id) {
			return await addDoc(collection(db, colle), data)
		} else {
			return await setDoc(doc(db, colle, id), data)
		}
	} catch (error) {
		console.error(error)
	}
}

async function eliminarDocumento(colle, id) {
	try {
		return await deleteDoc(doc(db, colle, id))
	} catch (error) {
		console.error(error)
	}
}

export {
	firebaseConfig,
	app,
	auth,
	db,
	user,
	email,
	password,
	SignInEmail,
	EndSession,
	sesionLista,
	// usuarios y roles
	perfil,
	perfilListo,
	esAdmin,
	esCoordinador,
	puedeEditarAgenda,
	usuarioActivo,
	listarUsuarios,
	crearCuenta,
	cambiarRol,
	activarUsuario,
	enviarRestablecerPassword,
	// contenido
	buscarDocumentos,
	guardarActualizarDocumento,
	actualizarDocumento,
	eliminarDocumento,
}

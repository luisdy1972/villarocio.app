import { ref } from 'vue'
import {
	collection,
	doc,
	getDocs,
	query,
	where,
	addDoc,
	updateDoc,
	deleteDoc,
	serverTimestamp,
} from 'firebase/firestore'
import { db } from '@db'
import { user } from './user.js'
import { perfil } from './usuarios.js'
import { mesActual, informesDelMes } from './informes.js'

// Pendientes manuales (`pendientes`): las asigna el administrador y las
// completa el usuario de destino. Las conferencias (asignaciones de la
// agenda) y los informes de grupo NO se guardan aquí: se consultan en su
// colección de origen para no duplicar datos.

// cantidad de cosas por hacer del usuario con sesión; la barra de
// navegación la usa para encender el punto en la entrada "Pendientes"
const pendientesCantidad = ref(0)

// convierte un snapshot de Firestore en la lista de documentos
function traerLista(snap) {
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista
}

// mismo cálculo que la página /pendientes: conferencias sin marcar,
// tareas sin terminar y grupos a cargo cuyo informe del mes sigue abierto
async function refrescarPendientes() {
	const uid = user.value?.uid
	if (!uid) {
		pendientesCantidad.value = 0
		return
	}

	try {
		const [asignaciones, tareas, grupos, informes] = await Promise.all([
			asignacionesDeUsuario(uid),
			pendientesDe(uid),
			getDocs(collection(db, 'grupos')).then(traerLista),
			informesDelMes(mesActual()),
		])

		const conferencias = asignaciones.filter(
			(item) => (item.estado || 'pendiente') === 'pendiente'
		).length
		const misTareas = tareas.filter((item) => item.estado !== 'hecho').length

		// grupos donde soy responsable (su informe sin cerrar cuenta) más
		// los informes del mes que me quedaron en borrador
		const misGrupos = grupos
			.filter((grupo) => grupo.responsableUid === uid)
			.map((grupo) => Number(grupo.numero))
		const gruposAbiertos = new Set(misGrupos)
		for (const informe of informes) {
			const numero = Number(informe.grupo)
			if (
				informe.estado !== 'cerrado' &&
				(misGrupos.includes(numero) ||
					(informe.responsableUids || []).includes(uid))
			) {
				gruposAbiertos.add(numero)
			}
		}

		pendientesCantidad.value = conferencias + misTareas + gruposAbiertos.size
	} catch (err) {
		// sin conexión o permisos: el punto simplemente no se enciende
		console.error(err)
	}
}

async function crearPendiente(datos) {
	const pendiente = {
		tipo: datos.tipo || 'tarea',
		titulo: String(datos.titulo || '').trim(),
		detalle: String(datos.detalle || '').trim(),
		uidDestino: datos.uidDestino,
		fechaLimite: datos.fechaLimite || null,
		estado: 'pendiente',
		creadoEn: serverTimestamp(),
		creadoPor: user.value?.uid || null,
		creadorNombre: perfil.value?.nombre || null,
	}
	if (!pendiente.titulo || !pendiente.uidDestino) {
		throw new Error('El pendiente necesita un título y un usuario destino.')
	}
	const referencia = await addDoc(collection(db, 'pendientes'), pendiente)
	return { id: referencia.id, ...pendiente }
}

async function marcarHecho(id) {
	await updateDoc(doc(db, 'pendientes', id), {
		estado: 'hecho',
		completadoEn: serverTimestamp(),
	})
}

async function marcarPendiente(id) {
	await updateDoc(doc(db, 'pendientes', id), {
		estado: 'pendiente',
		completadoEn: null,
	})
}

async function eliminarPendiente(id) {
	await deleteDoc(doc(db, 'pendientes', id))
}

async function pendientesDe(uid) {
	const snap = await getDocs(
		query(collection(db, 'pendientes'), where('uidDestino', '==', uid))
	)
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista.sort((a, b) => {
		if (a.estado !== b.estado) return a.estado === 'pendiente' ? -1 : 1
		return String(a.fechaLimite || '9999') < String(b.fechaLimite || '9999')
			? -1
			: 1
	})
}

async function todosPendientes() {
	const snap = await getDocs(collection(db, 'pendientes'))
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista
}

// asignaciones de la agenda de una persona con cuenta vinculada:
// llegan a su lista de pendientes denormalizadas con `uid`
async function asignacionesDeUsuario(uid) {
	const snap = await getDocs(
		query(collection(db, 'asignaciones'), where('uid', '==', uid))
	)
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista
}

async function marcarAsignacion(id, estado) {
	await updateDoc(doc(db, 'asignaciones', id), {
		estado,
		completadoEn: estado === 'hecho' ? serverTimestamp() : null,
	})
}

export {
	crearPendiente,
	marcarHecho,
	marcarPendiente,
	eliminarPendiente,
	pendientesDe,
	todosPendientes,
	asignacionesDeUsuario,
	marcarAsignacion,
	pendientesCantidad,
	refrescarPendientes,
}

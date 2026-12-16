import {
	collection,
	doc,
	getDoc,
	getDocs,
	setDoc,
	updateDoc,
	query,
	where,
	orderBy,
	serverTimestamp,
} from 'firebase/firestore'
import { db } from '@db'
import { user } from './user.js'
import { MESES } from '@/assets/js/fechas.js'

// El informe de cada grupo vive en `informes/{grupo}-{mes}` (por ejemplo
// `informes/3-2026-10`): el responsable lo llena durante el mes y el
// secretario (SC) lo cierra; una vez cerrado ya no se toca y sirve de
// archivo histórico mes a mes.

// mes actual en formato AAAA-MM
function mesActual() {
	const hoy = new Date()
	return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
}

function idInforme(grupo, mes) {
	return `${Number(grupo)}-${mes}`
}

// "octubre de 2026" para mostrar en la interfaz
function nombreMes(mes) {
	const partes = String(mes || '').split('-').map(Number)
	if (partes.length !== 2 || !partes[0] || !partes[1]) return mes || '—'
	return `${MESES[partes[1] - 1] || '—'} de ${partes[0]}`
}

// los últimos N meses (incluido el actual), del más reciente al más antiguo
function ultimosMeses(cantidad = 12) {
	const lista = []
	const [anio, mes] = mesActual().split('-').map(Number)
	for (let i = 0; i < cantidad; i++) {
		const d = new Date(anio, mes - 1 - i, 1)
		lista.push(
			`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
		)
	}
	return lista
}

// el primer mes de un informe se siembra con los datos actuales de la
// ficha de los publicadores (horas, estudios y si entregó informe)
function detalleInicial(publicadores) {
	return (publicadores || []).map((pub) => ({
		publicadorId: pub.id,
		nombre: pub.nombre || '',
		tipo: pub.auxiliar ? 'auxiliar' : pub.regular ? 'regular' : 'publicador',
		informe: Boolean(pub.informe),
		horas: Number(pub.horas || 0),
		estudios: Number(pub.estudios || 0),
		comentario: pub.comentario || '',
	}))
}

function calcularTotales(detalle) {
	const filas = Array.isArray(detalle) ? detalle : []
	const contar = (tipo) => filas.filter((fila) => fila.tipo === tipo).length
	return {
		personas: filas.length,
		publicadores: contar('publicador'),
		auxiliares: contar('auxiliar'),
		regulares: contar('regular'),
		conInforme: filas.filter((fila) => fila.informe).length,
		estudios: filas.reduce((total, fila) => total + Number(fila.estudios || 0), 0),
		// las horas solo las reportan los precursores
		horas: filas.reduce(
			(total, fila) =>
				fila.tipo === 'publicador'
					? total
					: total + Number(fila.horas || 0),
			0
		),
	}
}

function armarInforme(grupo, mes, detalle, responsableUids) {
	return {
		grupo: Number(grupo),
		mes,
		estado: 'borrador',
		detalle,
		totales: calcularTotales(detalle),
		responsableUids: (responsableUids || []).filter(Boolean),
		creadoEn: serverTimestamp(),
		creadoPor: user.value?.uid || null,
	}
}

async function buscarInforme(grupo, mes) {
	const snap = await getDoc(doc(db, 'informes', idInforme(grupo, mes)))
	if (!snap.exists()) return null
	return { id: snap.id, ...snap.data() }
}

// crea el informe del mes (si aún no existe) a partir de las fichas actuales
async function iniciarInforme(grupo, mes, publicadores, responsableUids) {
	const existente = await buscarInforme(grupo, mes)
	if (existente) return existente

	const informe = armarInforme(
		grupo,
		mes,
		detalleInicial(publicadores),
		responsableUids
	)
	const id = idInforme(grupo, mes)
	await setDoc(doc(db, 'informes', id), informe)
	return { id, ...informe }
}

// guarda el detalle del mes y recalcula los totales
async function guardarInforme(informe) {
	const datos = {
		grupo: Number(informe.grupo),
		mes: informe.mes,
		estado: informe.estado,
		detalle: informe.detalle,
		totales: calcularTotales(informe.detalle),
		responsableUids: informe.responsableUids || [],
		actualizadoEn: serverTimestamp(),
		actualizadoPor: user.value?.uid || null,
	}
	await updateDoc(doc(db, 'informes', informe.id), datos)
	return datos
}

// 'cerrado' lo archiva; 'borrador' lo reabre (solo secretario o admin)
async function cambiarEstadoInforme(id, estado) {
	const cambios = {
		estado,
		actualizadoEn: serverTimestamp(),
		actualizadoPor: user.value?.uid || null,
	}
	if (estado === 'cerrado') {
		cambios.cerradoEn = serverTimestamp()
		cambios.cerradoPor = user.value?.uid || null
	} else {
		cambios.cerradoEn = null
		cambios.cerradoPor = null
	}
	await updateDoc(doc(db, 'informes', id), cambios)
	return cambios
}

async function informesDelMes(mes) {
	const snap = await getDocs(
		query(collection(db, 'informes'), where('mes', '==', mes))
	)
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista.sort((a, b) => Number(a.grupo) - Number(b.grupo))
}

// evolución de un grupo mes a mes (del más reciente al más antiguo)
async function historialGrupo(grupo) {
	const snap = await getDocs(
		query(
			collection(db, 'informes'),
			where('grupo', '==', Number(grupo)),
			orderBy('mes', 'desc')
		)
	)
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista
}

// informes donde el usuario es responsable de grupo
async function informesDeUsuario(uid) {
	const snap = await getDocs(
		query(
			collection(db, 'informes'),
			where('responsableUids', 'array-contains', uid)
		)
	)
	const lista = []
	snap.forEach((documento) => {
		lista.push({ id: documento.id, ...documento.data() })
	})
	return lista.sort((a, b) => (a.mes < b.mes ? 1 : a.mes > b.mes ? -1 : 0))
}

export {
	mesActual,
	idInforme,
	nombreMes,
	ultimosMeses,
	detalleInicial,
	calcularTotales,
	buscarInforme,
	iniciarInforme,
	guardarInforme,
	cambiarEstadoInforme,
	informesDelMes,
	historialGrupo,
	informesDeUsuario,
}

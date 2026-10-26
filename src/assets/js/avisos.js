import { reactive } from 'vue'

// cola de notificaciones globales: las muestra <Notification /> (montado en
// Layout) para que cualquier parte de la app (router, páginas, base de datos)
// pueda avisar sin perder los avisos anteriores
const avisos = reactive([])

const DURACION = 6500 // milisegundos que se muestra cada aviso
const MAXIMO = 4 // máximo de avisos en pantalla al mismo tiempo

let contador = 0
const pendientes = new Map() // id -> temporizador en curso

// tipos de aviso:
//  - sin tipo, 'exito' o 'success' → acierto (azul primary)
//  - 'eliminar' → acción destructiva (rojo, icono de papelera)
//  - cualquier otro valor → error (rojo, icono de alerta)
function esPeligro(tipo) {
	return tipo === 'eliminar'
}

function esError(tipo) {
	return (
		Boolean(tipo) &&
		!esPeligro(tipo) &&
		tipo !== 'exito' &&
		tipo !== 'success'
	)
}

function programarCierre(notificacion) {
	notificacion.inicio = Date.now()
	const temporizador = setTimeout(
		() => cerrar(notificacion.id),
		notificacion.restante
	)
	pendientes.set(notificacion.id, temporizador)
}

function notificar(titulo, mensaje, tipo) {
	// con demasiados avisos en pantalla se cierra el más antiguo
	while (avisos.length >= MAXIMO) cerrar(avisos[0].id)

	const id = ++contador
	const notificacion = {
		id,
		titulo: titulo || 'Aviso',
		mensaje: mensaje || '',
		error: esError(tipo),
		peligro: esPeligro(tipo),
		duracion: DURACION,
		restante: DURACION,
		inicio: 0,
	}

	avisos.push(notificacion)
	programarCierre(notificacion)
}

function cerrar(id) {
	const indice = avisos.findIndex((notificacion) => notificacion.id === id)
	if (indice === -1) return

	avisos.splice(indice, 1)

	const temporizador = pendientes.get(id)
	if (temporizador) {
		clearTimeout(temporizador)
		pendientes.delete(id)
	}
}

// el usuario dejó el mouse encima: el cierre automático se detiene
function pausar(id) {
	const notificacion = avisos.find((notificacion) => notificacion.id === id)
	const temporizador = pendientes.get(id)
	if (!notificacion || !temporizador) return

	clearTimeout(temporizador)
	pendientes.delete(id)
	notificacion.restante = Math.max(
		0,
		notificacion.restante - (Date.now() - notificacion.inicio)
	)
}

// el mouse salió: el cierre automático continúa donde quedó
function reanudar(id) {
	const notificacion = avisos.find((notificacion) => notificacion.id === id)
	if (!notificacion) return

	if (notificacion.restante <= 0) {
		cerrar(id)
		return
	}
	programarCierre(notificacion)
}

export { avisos, notificar, cerrar, pausar, reanudar }

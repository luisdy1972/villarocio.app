import { fechaLarga } from './fechas.js'

// Avisos por WhatsApp mediante enlaces wa.me: abren WhatsApp (web o app)
// con el mensaje ya escrito; quien pulsa el botón solo debe darle enviar.
// No hace falta backend ni servicios de pago.

// Prefijo internacional de la congregación (Colombia). Si el número
// guardado no lo trae, se completa automáticamente al enviar el aviso.
const PREFIJO_PAIS = '57'

// deja solo dígitos (quita espacios, guiones, paréntesis y el '+')
function soloDigitos(telefono) {
	return String(telefono || '').replace(/\D/g, '')
}

// número listo para wa.me: solo dígitos y con prefijo internacional
function normalizarTelefono(telefono) {
	let digitos = soloDigitos(telefono)
	if (!digitos) return ''
	// número local escrito con cero inicial (0320 123 4567): se quita el 0
	digitos = digitos.replace(/^0+(?=\d{7,})/, '')
	// si no trae el prefijo del país, se agrega
	if (!digitos.startsWith(PREFIJO_PAIS)) {
		digitos = PREFIJO_PAIS + digitos
	}
	return digitos
}

// abre WhatsApp con el mensaje precargado; devuelve false si no hay número
function abrirWhatsApp(telefono, mensaje) {
	const numero = normalizarTelefono(telefono)
	if (!numero) return false
	const texto = encodeURIComponent(String(mensaje || '').trim())
	window.open(`https://wa.me/${numero}?text=${texto}`, '_blank', 'noopener')
	return true
}

// recordatorio de un discurso en la agenda de la congregación
function mensajeConferencia(conferenciante) {
	const lineas = [
		`Hola Hermano ${conferenciante.nombre},`,
		'',
		'Para recordarle su conferencia en la Congregación Villa Rocío:',
		` ${fechaLarga(conferenciante.fecha)}`,
	]
	if (conferenciante.congregacion) {
		lineas.push(`🏛 Congregación: ${conferenciante.congregacion}`)
	}
	if (conferenciante.tema) {
		let tema = `🎤 Tema: "${conferenciante.tema}"`
		if (conferenciante.cancion) tema += ` · Canción ${conferenciante.cancion}`
		lineas.push(tema)
	}
	if (conferenciante.comentario) {
		lineas.push(`📝 ${conferenciante.comentario}`)
	}
	lineas.push('', '¡Gracias de antemano!')
	return lineas.join('\n')
}

// recordatorio de una asignación en la agenda personal de un anciano o siervo ministerial
function mensajeAsignacion(asignacion, nombre) {
	const lineas = [
		`Hola ${nombre},`,
		'',
		'Te recuerdo tu asignación:',
		`📅 ${fechaLarga(asignacion.fecha)}`,
		`🏛 Congregación: ${asignacion.congregacion}`,
	]
	if (asignacion.comentario) {
		lineas.push(`📝 ${asignacion.comentario}`)
	}
	lineas.push('', '¡Gracias y de antemano!')
	return lineas.join('\n')
}

export {
	PREFIJO_PAIS,
	soloDigitos,
	normalizarTelefono,
	abrirWhatsApp,
	mensajeConferencia,
	mensajeAsignacion,
}

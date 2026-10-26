import { reactive } from 'vue'

// consulta de confirmación global: se muestra desde <Confirmar /> (Layout)
const confirmacion = reactive({
	visible: false,
	titulo: 'Confirmar',
	mensaje: '',
	etiqueta: 'Eliminar',
	color: 'btn-danger',
})

let resolverPendiente = null

// devuelve una promesa que se resuelve en `true` cuando el usuario confirma
function confirmar({
	titulo,
	mensaje,
	etiqueta = 'Eliminar',
	color = 'btn-danger',
} = {}) {
	// si ya había una consulta abierta, se descarta como cancelada
	if (resolverPendiente) responder(false)

	confirmacion.titulo = titulo
	confirmacion.mensaje = mensaje
	confirmacion.etiqueta = etiqueta
	confirmacion.color = color
	confirmacion.visible = true

	return new Promise((resolver) => {
		resolverPendiente = resolver
	})
}

function responder(respuesta) {
	confirmacion.visible = false
	if (!resolverPendiente) return
	const resolver = resolverPendiente
	resolverPendiente = null
	resolver(respuesta)
}

export { confirmacion, confirmar, responder }

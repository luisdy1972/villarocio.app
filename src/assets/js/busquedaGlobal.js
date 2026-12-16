import { ref } from 'vue'

// estado compartido entre el navbar y la paleta de búsqueda
const busquedaAbierta = ref(false)

function abrirBusqueda() {
	busquedaAbierta.value = true
}

function cerrarBusqueda() {
	busquedaAbierta.value = false
}

export { busquedaAbierta, abrirBusqueda, cerrarBusqueda }

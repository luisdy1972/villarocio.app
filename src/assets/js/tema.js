import { ref } from 'vue'

// El modo claro es el predeterminado. Solo se usa el oscuro si el usuario
// lo eligió explícitamente y quedó guardado en este navegador.
const CLAVE = 'villarocio-tema'
const tema = ref('light')

const COLOR_BARRA = {
	light: '#fafaf9',
	dark: '#0b0d0c',
}

function aplicarTema(valor) {
	const modo = valor === 'dark' ? 'dark' : 'light'
	tema.value = modo

	if (typeof document !== 'undefined') {
		document.documentElement.setAttribute('data-bs-theme', modo)
		document.documentElement.style.colorScheme = modo
		const meta = document.querySelector('meta[name="theme-color"]')
		if (meta) meta.setAttribute('content', COLOR_BARRA[modo])
	}

	return modo
}

function iniciarTema() {
	let guardado = null
	try {
		guardado = window.localStorage.getItem(CLAVE)
	} catch (error) {
		// almacenamiento bloqueado: se queda en claro
	}
	return aplicarTema(guardado === 'dark' ? 'dark' : 'light')
}

function alternarTema() {
	const siguiente = tema.value === 'dark' ? 'light' : 'dark'
	aplicarTema(siguiente)
	try {
		window.localStorage.setItem(CLAVE, siguiente)
	} catch (error) {
		// si no se puede guardar, el cambio sigue funcionando en esta visita
	}
	return siguiente
}

export { tema, iniciarTema, aplicarTema, alternarTema }

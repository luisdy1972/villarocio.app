// Abre el selector de fechas nativo en cuanto se pulsa el campo.
// De forma predeterminada los navegadores (Chrome, Firefox, Safari) solo lo
// abren desde el pequeño ícono del calendario; con `showPicker()` todo el
// campo abre el calendario de inmediato.
function abrirSelector(evento) {
	const campo = evento.currentTarget
	if (!campo || typeof campo.showPicker !== 'function') return // navegador antiguo
	try {
		campo.showPicker()
	} catch (error) {
		// si el navegador lo bloquea por alguna razón, no pasa nada:
		// el calendario sigue pudiendo abrirse desde el ícono
	}
}

const directivaCalendario = {
	mounted(campo) {
		campo.addEventListener('click', abrirSelector)
	},
	unmounted(campo) {
		campo.removeEventListener('click', abrirSelector)
	},
}

export default directivaCalendario

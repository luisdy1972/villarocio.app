const DIAS = [
	'Domingo',
	'Lunes',
	'Martes',
	'Miércoles',
	'Jueves',
	'Viernes',
	'Sábado',
]

const MESES = [
	'Enero',
	'Febrero',
	'Marzo',
	'Abril',
	'Mayo',
	'Junio',
	'Julio',
	'Agosto',
	'Septiembre',
	'Octubre',
	'Noviembre',
	'Diciembre',
]

const MESES_CORTOS = [
	'Ene',
	'Feb',
	'Mar',
	'Abr',
	'May',
	'Jun',
	'Jul',
	'Ago',
	'Sep',
	'Oct',
	'Nov',
	'Dic',
]

// fecha de hoy en formato local AAAA-MM-DD (sin desfase por huso horario)
function hoyISO() {
	const hoy = new Date()
	const mes = String(hoy.getMonth() + 1).padStart(2, '0')
	const dia = String(hoy.getDate()).padStart(2, '0')
	return `${hoy.getFullYear()}-${mes}-${dia}`
}

function partesFecha(iso) {
	if (!iso) return null
	const partes = String(iso).split('-').map(Number)
	if (partes.length !== 3 || partes.some((parte) => Number.isNaN(parte))) {
		return null
	}

	const [anio, mes, dia] = partes
	const fecha = new Date(anio, mes - 1, dia)
	if (
		fecha.getFullYear() !== anio ||
		fecha.getMonth() !== mes - 1 ||
		fecha.getDate() !== dia
	) {
		return null
	}

	return {
		anio,
		mes,
		dia,
		diaSemana: DIAS[fecha.getDay()],
		mesNombre: MESES[mes - 1],
		mesCorto: MESES_CORTOS[mes - 1],
	}
}

// "Sábado 31-10-2026"
function fechaLarga(iso) {
	const partes = partesFecha(iso)
	if (!partes) return iso || '—'
	return `${partes.diaSemana} ${String(partes.dia).padStart(2, '0')}-${String(
		partes.mes
	).padStart(2, '0')}-${partes.anio}`
}

// "31 oct 2026"
function fechaCorta(iso) {
	const partes = partesFecha(iso)
	if (!partes) return iso || '—'
	return `${partes.dia} ${partes.mesCorto.toLowerCase()} ${partes.anio}`
}

function pasada(iso) {
	return Boolean(iso) && String(iso) < hoyISO()
}

function compararFechas(a, b) {
	return String(a || '') < String(b || '')
		? -1
		: String(a || '') > String(b || '')
			? 1
			: 0
}

export {
	DIAS,
	MESES,
	MESES_CORTOS,
	hoyISO,
	partesFecha,
	fechaLarga,
	fechaCorta,
	pasada,
	compararFechas,
}

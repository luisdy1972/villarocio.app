import { esAdmin, user, buscarDocumentos } from '@db'

const CACHE_MS = 5 * 60 * 1000

let cache = null
let cacheEn = 0
let cargaEnCurso = null

const PAGINAS = [
	{
		grupo: 'Ir a',
		titulo: 'Inicio',
		subtitulo: 'Página principal',
		ruta: '/',
		icono: 'home',
		claves: 'inicio home principal',
	},
	{
		grupo: 'Ir a',
		titulo: 'Grupos',
		subtitulo: 'Grupos y publicadores',
		ruta: '/grupos',
		icono: 'users',
		claves: 'grupos publicadores',
	},
	{
		grupo: 'Ir a',
		titulo: 'Agenda de la congregación',
		subtitulo: 'Conferenciantes programados',
		ruta: '/agenda',
		icono: 'calendar',
		claves: 'agenda congregacion conferencias discursantes',
	},
	{
		grupo: 'Ir a',
		titulo: 'Agenda de ancianos',
		subtitulo: 'Asignaciones de ancianos',
		ruta: '/agenda/ancianos',
		icono: 'calendar',
		claves: 'agenda ancianos asignaciones',
	},
	{
		grupo: 'Ir a',
		titulo: 'Agenda de ministeriales',
		subtitulo: 'Asignaciones de ministeriales',
		ruta: '/agenda/ministeriales',
		icono: 'calendar',
		claves: 'agenda ministeriales asignaciones',
	},
	{
		grupo: 'Ir a',
		titulo: 'Territorios',
		subtitulo: 'Mapas de la congregación',
		ruta: '/territorios',
		icono: 'map',
		claves: 'territorios mapas territorio',
	},
	{
		grupo: 'Ir a',
		titulo: 'Mis pendientes',
		subtitulo: 'Conferencias, informes y tareas por hacer',
		ruta: '/pendientes',
		icono: 'check',
		claves: 'pendientes tareas informes conferencias hechas por hacer',
		soloSesion: true,
	},
	{
		grupo: 'Ir a',
		titulo: 'Informes',
		subtitulo: 'Informe mensual por grupo y archivo histórico',
		ruta: '/informes',
		icono: 'chart',
		claves: 'informes archivo reportes estadisticas totales mes historial',
		soloSesion: true,
	},
	{
		grupo: 'Ir a',
		titulo: 'Administración de usuarios',
		subtitulo: 'Usuarios, roles y contraseñas',
		ruta: '/usuarios',
		icono: 'shield',
		claves: 'usuarios administracion roles permisos',
		soloAdmin: true,
	},
]

function normalizar(valor) {
	return String(valor || '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.trim()
}

function coincide(valor, consulta) {
	return normalizar(valor).includes(consulta)
}

function cargarIndice() {
	const vigente = cache && Date.now() - cacheEn < CACHE_MS
	if (vigente) return Promise.resolve(cache)
	if (cargaEnCurso) return cargaEnCurso

	cargaEnCurso = Promise.all([
		buscarDocumentos('grupos'),
		buscarDocumentos('ancianos'),
		buscarDocumentos('ministeriales'),
		buscarDocumentos('publicadores'),
		buscarDocumentos('conferenciantes'),
	])
		.then(([grupos, ancianos, ministeriales, publicadores, conferenciantes]) => {
			cache = {
				grupos: grupos || [],
				ancianos: ancianos || [],
				ministeriales: ministeriales || [],
				publicadores: publicadores || [],
				conferenciantes: conferenciantes || [],
			}
			cacheEn = Date.now()
			return cache
		})
		.catch((error) => {
			console.error(error)
			return {
				grupos: [],
				ancianos: [],
				ministeriales: [],
				publicadores: [],
				conferenciantes: [],
			}
		})
		.finally(() => {
			cargaEnCurso = null
		})

	return cargaEnCurso
}

function resultadosPaginas(consulta) {
	return PAGINAS.filter((pagina) => {
		if (pagina.soloAdmin && !esAdmin.value) return false
		if (pagina.soloSesion && !user.value?.uid) return false
		if (!consulta) return true
		return coincide(
			`${pagina.titulo} ${pagina.subtitulo} ${pagina.claves}`,
			consulta
		)
	})
}

function buscar(consulta, indice) {
	const q = normalizar(consulta)

	if (!q) {
		return resultadosPaginas('').map((pagina) => ({
			...pagina,
			grupo: 'Ir a',
		}))
	}

	const resultados = [...resultadosPaginas(q)]

	const grupos = (indice?.grupos || [])
		.filter(
			(grupo) =>
				coincide(grupo.numero, q) ||
				coincide(grupo.responsable, q) ||
				coincide(`grupo ${grupo.numero}`, q)
		)
		.slice(0, 4)
		.map((grupo) => ({
			grupo: 'Grupos',
			titulo: `Grupo ${grupo.numero}`,
			subtitulo: grupo.responsable || 'Sin responsable',
			ruta: `/grupos/${grupo.numero}`,
			icono: 'users',
		}))

	const personas = [
		...(indice?.ancianos || []).map((persona) => ({
			...persona,
			tipo: 'ancianos',
			tipoNombre: 'Anciano',
		})),
		...(indice?.ministeriales || []).map((persona) => ({
			...persona,
			tipo: 'ministeriales',
			tipoNombre: 'Ministerial',
		})),
	]
		.filter((persona) => coincide(persona.nombre, q))
		.slice(0, 5)
		.map((persona) => ({
			grupo: 'Personas',
			titulo: persona.nombre,
			subtitulo: `${persona.tipoNombre} · abrir agenda`,
			ruta: `/agenda/${persona.tipo}/${persona.id}`,
			icono: 'user',
		}))

	const publicadores = (indice?.publicadores || [])
		.filter(
			(publicador) =>
				coincide(publicador.nombre, q) || coincide(publicador.comentario, q)
		)
		.slice(0, 5)
		.map((publicador) => ({
			grupo: 'Publicadores',
			titulo: publicador.nombre,
			subtitulo: publicador.grupo
				? `Grupo ${publicador.grupo}`
				: 'Sin grupo asignado',
			ruta: publicador.grupo ? `/grupos/${publicador.grupo}` : '/grupos',
			icono: 'users',
		}))

	const conferenciantes = (indice?.conferenciantes || [])
		.filter(
			(conferenciante) =>
				coincide(conferenciante.nombre, q) ||
				coincide(conferenciante.congregacion, q) ||
				coincide(conferenciante.fecha, q)
		)
		.slice(0, 4)
		.map((conferenciante) => ({
			grupo: 'Conferencias',
			titulo: conferenciante.nombre,
			subtitulo: `${conferenciante.fecha || 'Sin fecha'}${
				conferenciante.congregacion ? ` · ${conferenciante.congregacion}` : ''
			}`,
			ruta: '/agenda',
			icono: 'calendar',
		}))

	return [
		...resultados,
		...grupos,
		...personas,
		...publicadores,
		...conferenciantes,
	].slice(0, 18)
}

function invalidarIndice() {
	cache = null
	cacheEn = 0
}

export { cargarIndice, buscar, invalidarIndice }

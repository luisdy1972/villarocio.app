import { createRouter, createWebHistory } from 'vue-router'
import {
	Home,
	Grupos,
	Agenda,
	AgendaPersona,
	Ancianos,
	Ministeriales,
	Grupo,
	Usuarios,
	Territorios,
	Informes,
	InformesGrupo,
	Pendientes,
	NoEncontrado,
} from '@/pages'
import { Layout } from '@/view'
import { user, esAdmin, sesionLista } from '@db'
import { notificar } from '@/assets/js/avisos.js'

const TITULO_BASE = 'Villa Rocío'

const router = createRouter({
	history: createWebHistory(),
	routes: [
		{
			path: '/',
			component: Layout,
			children: [
				{
					path: '',
					name: 'inicio',
					component: Home,
					meta: { titulo: 'Inicio' },
				},
				{
					path: 'grupos',
					name: 'grupos',
					component: Grupos,
					meta: { titulo: 'Grupos' },
				},
				{
					path: 'grupos/:numero',
					name: 'grupo',
					component: Grupo,
					meta: { titulo: 'Detalle del grupo' },
				},
				{
					path: 'grupos/:numero/historial',
					name: 'grupo-historial',
					component: InformesGrupo,
					meta: { titulo: 'Historial de informes', sesion: true },
				},
				{
					path: 'agenda',
					name: 'agenda',
					component: Agenda,
					meta: { titulo: 'Agenda de la congregación' },
				},
				{
					path: 'agenda/ancianos',
					name: 'ancianos',
					component: Ancianos,
					meta: { titulo: 'Agenda de ancianos' },
				},
				{
					path: 'agenda/ministeriales',
					name: 'ministeriales',
					component: Ministeriales,
					meta: { titulo: 'Agenda de ministeriales' },
				},
				{
					// agenda personal de un anciano o ministerial
					path: 'agenda/:tipo/:id',
					name: 'agenda-persona',
					component: AgendaPersona,
					meta: { titulo: 'Agenda personal' },
				},
				{
					path: 'territorios',
					name: 'territorios',
					component: Territorios,
					meta: { titulo: 'Territorios' },
				},
				{
					path: 'informes',
					name: 'informes',
					component: Informes,
					meta: { titulo: 'Informes', sesion: true },
				},
				{
					path: 'pendientes',
					name: 'pendientes',
					component: Pendientes,
					meta: { titulo: 'Mis pendientes', sesion: true },
				},
				{
					path: 'usuarios',
					name: 'usuarios',
					component: Usuarios,
					meta: { titulo: 'Usuarios', admin: true },
				},
				{
					path: ':pathMatch(.*)*',
					name: 'no-encontrado',
					component: NoEncontrado,
					meta: { titulo: 'Página no encontrada' },
				},
			],
		},
	],
	scrollBehavior(to, from, savedPosition) {
		if (savedPosition) return savedPosition
		if (to.hash) {
			return { el: to.hash, top: 96, behavior: 'smooth' }
		}
		return { top: 0 }
	},
})

// rutas privadas: la administración es solo para administradores y los
// informes requieren una sesión iniciada
function esperarSesion(maximo = 4000) {
	// si Firebase tarda o no hay conexión, no dejamos la navegación colgada
	return Promise.race([
		sesionLista,
		new Promise((resolver) => setTimeout(resolver, maximo)),
	])
}

router.beforeEach(async (to) => {
	if (!to.meta.admin && !to.meta.sesion) return true

	await esperarSesion()

	if (!user.value || user.value.uid == undefined) {
		notificar(
			'Inicia sesión 🚪',
			'Debes iniciar sesión para acceder a esta sección.',
			true
		)
		return '/'
	}

	if (to.meta.admin && !esAdmin.value) {
		notificar(
			'Acceso restringido 🚫',
			'Esta sección es solo para administradores.',
			true
		)
		return '/'
	}

	return true
})

router.afterEach((to) => {
	document.title = to.meta.titulo
		? `${to.meta.titulo} · ${TITULO_BASE}`
		: TITULO_BASE
})

export default router

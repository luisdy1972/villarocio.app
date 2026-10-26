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
} from '@/pages'
import { Layout } from '@/view'
import { user, esAdmin, sesionLista } from '@db'
import { notificar } from '@/assets/js/avisos.js'

const router = createRouter({
	history: createWebHistory(),
	routes: [
		{
			path: '/',
			component: Layout,
			children: [
				{ path: '/', component: Home },
				{
					path: '/grupos',
					component: Grupos,
				},
				{
					path: '/grupos/:numero',
					meta: { id: 'lista' },
					component: Grupo,
				},
				{
					path: '/agenda',
					component: Agenda,
					children: [
						{ path: '/agenda/ancianos', component: Ancianos },
						{ path: '/agenda/ministeriales', component: Ministeriales },
					],
				},
				{
					// agenda personal de un anciano o ministerial
					path: '/agenda/:tipo/:id',
					component: AgendaPersona,
				},
				{
					path: '/usuarios',
					component: Usuarios,
					meta: { admin: true },
				},
			],
		},
	],
	scrollBehavior(to, from, savedPosition) {
		// console.log(to, from)
		if (to.path == '/agenda/ancianos' || to.path == '/agenda/ministeriales') {
			return { el: '#asignaciones', top: 150 }
		} else {
			return { top: 0 }
		}
	},
})

// solo los administradores pueden entrar a la administración de usuarios
router.beforeEach(async (to, from) => {
	if (!to.meta.admin) return true

	await sesionLista

	if (!user.value || user.value.uid == undefined) {
		notificar(
			'Inicia sesión 🚪',
			'Debes iniciar sesión para acceder a esta sección.',
			true
		)
		return '/'
	}

	if (!esAdmin.value) {
		notificar(
			'Acceso restringido 🚫',
			'Esta sección es solo para administradores.',
			true
		)
		return '/'
	}

	return true
})

export default router

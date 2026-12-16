import { createApp } from 'vue'
import router from './router'
import App from './App.vue'
import calendario from './assets/js/calendario.js'
import { iniciarTema } from './assets/js/tema.js'

import 'bootstrap/dist/js/bootstrap.bundle'
import 'bootstrap/dist/css/bootstrap.css'
import './assets/css/theme.css'

// el tema se aplica antes del montaje para evitar destellos blancos
iniciarTema()

const app = createApp(App)
app.config.performance = true

app
	.use(router)
	// v-calendario: al pulsar un campo de fecha se abre el calendario
	.directive('calendario', calendario)
	.mount('#app')

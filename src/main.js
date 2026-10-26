import { createApp } from 'vue'
import router from './router'
import App from './App.vue'
import calendario from './assets/js/calendario.js'

import 'bootstrap/dist/js/bootstrap'
import 'bootstrap/dist/css/bootstrap.css'

createApp(App)
	.use(router)
	// v-calendario: al pulsar un campo de fecha se abre el calendario
	.directive('calendario', calendario)
	.mount('#app')

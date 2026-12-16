<script setup>
import {
	NavBar,
	Footer,
	Confirmar,
	Notification,
	SearchPalette,
	ScrollTop,
} from '@components'
</script>

<template>
	<div class="vr-app">
		<a class="vr-skip-link" href="#contenido">Saltar al contenido</a>
		<NavBar />
		<main id="contenido" class="vr-main">
			<RouterView />
		</main>
		<Footer />
		<ScrollTop />
		<Notification />
		<Confirmar />
		<SearchPalette />
	</div>
</template>

<script setup>
import { NavBar, Footer, Confirmar, Notification } from '@components'
</script>

<template>
	<div>
		<NavBar></NavBar>
	</div>
	<div style="margin-top: 4rem">
		<RouterView></RouterView>
	</div>
	<Footer></Footer>
	<Notification></Notification>
	<Confirmar></Confirmar>
</template>

<style scoped></style>

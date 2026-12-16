<script setup>
import { RouterLink } from 'vue-router'
</script>

<template>
	<nav class="vr-tabs" aria-label="Secciones de la agenda">
		<RouterLink
			to="/agenda"
			class="vr-tab"
			active-class=""
			exact-active-class="active"
		>
			Congregación
		</RouterLink>
		<RouterLink to="/agenda/ancianos" class="vr-tab" active-class="active">
			Ancianos
		</RouterLink>
		<RouterLink to="/agenda/ministeriales" class="vr-tab" active-class="active">
			Ministeriales
		</RouterLink>
	</nav>
</template>

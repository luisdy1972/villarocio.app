import { ref } from 'vue'
import { auth } from '@db'
import { signInWithEmailAndPassword, signOut } from 'firebase/auth'

// usuario y credenciales
const user = ref({})
const email = ref('')
const password = ref('')

async function SignInEmail() {
	return await signInWithEmailAndPassword(auth, email.value, password.value)
}

async function EndSession() {
	return await signOut(auth)
}

export { user, email, password, EndSession, SignInEmail }

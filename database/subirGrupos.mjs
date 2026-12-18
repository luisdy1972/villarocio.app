import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import { initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import {
	getFirestore,
	collection,
	doc,
	getDocs,
	writeBatch,
} from 'firebase/firestore'
import { firebaseConfig } from './firebaseConfig.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const RAIZ = path.resolve(__dirname, '..')
const ARCHIVO_ENV = path.join(RAIZ, '.env')
const ARCHIVO_JSON = path.join(__dirname, 'grupos-villa-rocio.json')
const ARCHIVO_BACKUP = path.join(__dirname, 'backup-grupos-anterior.json')

function cargarEnv() {
	if (!fs.existsSync(ARCHIVO_ENV)) return
	const lineas = fs.readFileSync(ARCHIVO_ENV, 'utf8').split(/\r?\n/)
	for (const linea of lineas) {
		const limpia = linea.trim()
		if (!limpia || limpia.startsWith('#')) continue
		const idx = limpia.indexOf('=')
		if (idx === -1) continue
		const clave = limpia.slice(0, idx).trim()
		const valor = limpia
			.slice(idx + 1)
			.trim()
			.replace(/^['"]|['"]$/g, '')
		if (clave && !(clave in process.env)) {
			process.env[clave] = valor
		}
	}
}

function preguntar(texto) {
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
	})
	return new Promise((resolver) => {
		rl.question(texto, (respuesta) => {
			rl.close()
			resolver(respuesta.trim())
		})
	})
}

function preguntarOculto(texto) {
	return new Promise((resolver) => {
		const stdin = process.stdin
		const stdout = process.stdout
		stdout.write(texto)
		stdin.resume()
		if (stdin.isTTY) stdin.setRawMode(true)
		let valor = ''

		function alDato(chunk) {
			const str = chunk.toString('utf8')
			for (const ch of str) {
				if (ch === '\r' || ch === '\n') {
					if (stdin.isTTY) stdin.setRawMode(false)
					stdin.pause()
					stdin.removeListener('data', alDato)
					stdout.write('\n')
					resolver(valor)
					return
				}
				if (ch === '\u0003') {
					process.exit(1)
				}
				if (ch === '\u007f' || ch === '\b') {
					if (valor.length > 0) {
						valor = valor.slice(0, -1)
						stdout.write('\b \b')
					}
				} else {
					valor += ch
					stdout.write('*')
				}
			}
		}

		stdin.on('data', alDato)
	})
}

async function leerColeccion(db, nombre) {
	const snap = await getDocs(collection(db, nombre))
	return snap.docs
}

async function borrarDocs(db, docs) {
	for (let i = 0; i < docs.length; i += 400) {
		const batch = writeBatch(db)
		for (const d of docs.slice(i, i + 400)) {
			batch.delete(d.ref)
		}
		await batch.commit()
	}
}

async function subirColeccion(db, nombre, items) {
	for (let i = 0; i < items.length; i += 400) {
		const batch = writeBatch(db)
		for (const item of items.slice(i, i + 400)) {
			batch.set(doc(collection(db, nombre)), item)
		}
		await batch.commit()
	}
}

async function main() {
	cargarEnv()
	const sinAuth = process.argv.includes('--sin-auth')
	const datos = JSON.parse(fs.readFileSync(ARCHIVO_JSON, 'utf8'))
	console.log(
		`Archivo cargado: ${datos.grupos.length} grupos y ${datos.publicadores.length} publicadores.`
	)

	const app = initializeApp(firebaseConfig)
	const db = getFirestore(app)

	if (!sinAuth) {
		const email =
			process.env.FIREBASE_EMAIL ||
			(await preguntar('Correo de tu cuenta activa en la app: '))
		const password =
			process.env.FIREBASE_PASSWORD || (await preguntarOculto('Contraseña: '))

		if (!email || !password) {
			console.error('Se requiere correo y contraseña para escribir en Firestore.')
			process.exit(1)
		}

		const auth = getAuth(app)
		console.log('Iniciando sesión en Firebase...')
		await signInWithEmailAndPassword(auth, email, password)
		console.log('Sesión iniciada correctamente.')
	} else {
		console.log('Ejecutando sin inicio de sesión (--sin-auth)...')
	}

	console.log('Respaldando colecciones anteriores (grupos y publicadores)...')
	const [docsGrupos, docsPublicadores] = await Promise.all([
		leerColeccion(db, 'grupos'),
		leerColeccion(db, 'publicadores'),
	])

	fs.writeFileSync(
		ARCHIVO_BACKUP,
		JSON.stringify(
			{
				fecha: new Date().toISOString(),
				grupos: docsGrupos.map((d) => ({ id: d.id, ...d.data() })),
				publicadores: docsPublicadores.map((d) => ({ id: d.id, ...d.data() })),
			},
			null,
			'\t'
		) + '\n',
		'utf8'
	)
	console.log(
		`Respaldo guardado en ${ARCHIVO_BACKUP} (${docsGrupos.length} grupos, ${docsPublicadores.length} publicadores).`
	)

	console.log('Borrando datos anteriores...')
	await borrarDocs(db, docsGrupos)
	await borrarDocs(db, docsPublicadores)

	console.log('Subiendo nuevos grupos y publicadores...')
	await subirColeccion(db, 'grupos', datos.grupos)
	await subirColeccion(db, 'publicadores', datos.publicadores)

	const [checkGrupos, checkPubs] = await Promise.all([
		getDocs(collection(db, 'grupos')),
		getDocs(collection(db, 'publicadores')),
	])

	console.log(
		`¡Listo! Firestore ahora tiene ${checkGrupos.size} grupos y ${checkPubs.size} publicadores.`
	)
	process.exit(0)
}

main().catch((err) => {
	console.error('Error al subir los datos:', err?.message || err)
	process.exit(1)
})

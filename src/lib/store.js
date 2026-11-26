import { useCallback, useEffect, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { collection, deleteDoc, doc, getDocs, onSnapshot, setDoc, writeBatch } from 'firebase/firestore'
import { auth, db, firebaseActivo } from './firebase'

export const AJUSTES_BASE = {
  metaSemanal: 0,
  kmPorLitroManual: 0,
  kmUltimoService: 0,
  intervaloService: 10000,
  kmUltimoAceite: 0,
  intervaloAceite: 10000,
  costoService: 0,
  costoAceite: 0,
  autoConfigurado: false,
  tipoAuto: 'propio',
  alquilerMonto: 0,
  alquilerPeriodo: 'semana',
  alquilerDesde: '',
  combustible: 'nafta',
  modoKm: 'cuentakm',
  plataformas: ['Uber', 'Didi'],
}

/* ---------- Modo local (sin Firebase) ---------- */

const bus = new EventTarget()
const clave = (nombre) => `balance:${nombre}`

function leerLocal(nombre, porDefecto) {
  try {
    const v = localStorage.getItem(clave(nombre))
    return v ? JSON.parse(v) : porDefecto
  } catch {
    return porDefecto
  }
}

function escribirLocal(nombre, valor) {
  try {
    localStorage.setItem(clave(nombre), JSON.stringify(valor))
  } catch (e) {
    console.error('No se pudo guardar en este navegador', e)
  }
  bus.dispatchEvent(new Event(nombre))
}

const nuevoId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`

/* ---------- Sesión (mail y contraseña) ---------- */

const MENSAJES = {
  'auth/invalid-credential': 'Mail o contraseña incorrectos.',
  'auth/wrong-password': 'Mail o contraseña incorrectos.',
  'auth/user-not-found': 'No hay ninguna cuenta con ese mail.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese mail. Probá entrar.',
  'auth/weak-password': 'La contraseña tiene que tener al menos 6 caracteres.',
  'auth/invalid-email': 'Ese mail no es válido.',
  'auth/missing-password': 'Escribí la contraseña.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá un rato y probá de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Probá cuando tengas señal.',
  'auth/operation-not-allowed': 'Falta habilitar el acceso con mail en Firebase.',
  'auth/requires-recent-login': 'Por seguridad, cerrá sesión, volvé a entrar y probá de nuevo.',
}
export const mensajeError = (e) => MENSAJES[e?.code] ?? 'Algo salió mal. Probá de nuevo.'

export function useAuth() {
  const [estado, setEstado] = useState(() =>
    firebaseActivo
      ? { user: null, cargando: true }
      : { user: { uid: 'local', displayName: null, email: null }, cargando: false },
  )

  useEffect(() => {
    if (!firebaseActivo) return
    return onAuthStateChanged(auth, (user) => setEstado({ user, cargando: false }))
  }, [])

  const entrar = useCallback((mail, clave) => signInWithEmailAndPassword(auth, mail.trim(), clave), [])
  const registrar = useCallback((mail, clave) => createUserWithEmailAndPassword(auth, mail.trim(), clave), [])
  const recuperar = useCallback((mail) => sendPasswordResetEmail(auth, mail.trim()), [])
  const salir = useCallback(() => (firebaseActivo ? signOut(auth) : null), [])

  return { ...estado, entrar, registrar, recuperar, salir }
}

/* ---------- Datos ---------- */

export function useColeccion(user, nombre) {
  const [items, setItems] = useState([])
  const uid = user?.uid

  useEffect(() => {
    if (!uid) {
      setItems([])
      return
    }
    if (!firebaseActivo) {
      const cargar = () => setItems(leerLocal(nombre, []))
      cargar()
      bus.addEventListener(nombre, cargar)
      return () => bus.removeEventListener(nombre, cargar)
    }
    return onSnapshot(
      collection(db, 'users', uid, nombre),
      (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err),
    )
  }, [uid, nombre])

  return items
}

// No se espera (await) la escritura a propósito: sin señal, Firestore la guarda
// en el celu al instante y la sube sola cuando vuelve internet.
export function guardar(user, nombre, datos) {
  const { id, ...resto } = datos
  const registro = { ...resto, actualizado: Date.now() }

  if (!firebaseActivo) {
    const lista = leerLocal(nombre, [])
    const nueva = id
      ? lista.map((x) => (x.id === id ? { ...registro, id } : x))
      : [...lista, { ...registro, id: nuevoId() }]
    escribirLocal(nombre, nueva)
    return
  }
  const ref = id
    ? doc(db, 'users', user.uid, nombre, id)
    : doc(collection(db, 'users', user.uid, nombre))
  setDoc(ref, registro).catch((e) => console.error(e))
}

export function borrar(user, nombre, id) {
  if (!firebaseActivo) {
    escribirLocal(
      nombre,
      leerLocal(nombre, []).filter((x) => x.id !== id),
    )
    return
  }
  deleteDoc(doc(db, 'users', user.uid, nombre, id)).catch((e) => console.error(e))
}

export function useAjustes(user) {
  const [ajustes, setAjustes] = useState(AJUSTES_BASE)
  const [cargado, setCargado] = useState(false)
  const uid = user?.uid

  useEffect(() => {
    if (!uid) return
    if (!firebaseActivo) {
      const cargar = () => setAjustes({ ...AJUSTES_BASE, ...leerLocal('ajustes', {}) })
      cargar()
      setCargado(true)
      bus.addEventListener('ajustes', cargar)
      return () => bus.removeEventListener('ajustes', cargar)
    }
    // Si en este celu todavía no hay nada guardado, esperamos la respuesta del servidor
    // (o 5 segundos, por si no hay señal) antes de decidir que la cuenta es nueva.
    const espera = setTimeout(() => setCargado(true), 5000)
    const corte = onSnapshot(
      doc(db, 'users', uid, 'config', 'ajustes'),
      (s) => {
        setAjustes({ ...AJUSTES_BASE, ...(s.data() ?? {}) })
        if (s.exists() || !s.metadata.fromCache) setCargado(true)
      },
      (err) => { console.error(err); setCargado(true) },
    )
    return () => { clearTimeout(espera); corte() }
  }, [uid])

  const guardarAjustes = useCallback(
    (cambios) => {
      if (!firebaseActivo) {
        escribirLocal('ajustes', { ...leerLocal('ajustes', {}), ...cambios })
        return
      }
      setDoc(doc(db, 'users', uid, 'config', 'ajustes'), cambios, { merge: true }).catch((e) =>
        console.error(e),
      )
    },
    [uid],
  )

  return [ajustes, guardarAjustes, cargado]
}

/* ---------- Borrar cuenta ---------- */

// Borra todos los datos de la cuenta y la cuenta misma. Pide la contraseña para confirmar.
export async function borrarCuenta(clave) {
  if (!firebaseActivo) {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('balance:')).forEach((k) => localStorage.removeItem(k))
    } catch { /* nada */ }
    window.location.reload()
    return
  }
  const user = auth.currentUser
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, clave))
  const refs = []
  for (const nombre of ['jornadas', 'cargas', 'gastos']) {
    const snap = await getDocs(collection(db, 'users', user.uid, nombre))
    snap.forEach((d) => refs.push(d.ref))
  }
  refs.push(doc(db, 'users', user.uid, 'config', 'ajustes'))
  for (let i = 0; i < refs.length; i += 400) {
    const lote = writeBatch(db)
    refs.slice(i, i + 400).forEach((r) => lote.delete(r))
    await lote.commit()
  }
  await deleteUser(user)
}

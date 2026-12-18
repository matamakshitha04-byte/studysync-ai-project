// Optional: Firebase Auth + Firestore. Inactive unless VITE_FIREBASE_* variables are set.
const e = import.meta.env
export const firebaseEnabled = Boolean(e.VITE_FIREBASE_API_KEY && e.VITE_FIREBASE_PROJECT_ID)
let fb
async function init() {
  if (fb) return fb
  const { initializeApp } = await import('firebase/app')
  const auth = await import('firebase/auth')
  const fs = await import('firebase/firestore')
  const app = initializeApp({ apiKey: e.VITE_FIREBASE_API_KEY, authDomain: e.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: e.VITE_FIREBASE_PROJECT_ID, appId: e.VITE_FIREBASE_APP_ID })
  fb = { auth, fs, a: auth.getAuth(app), db: fs.getFirestore(app) }
  return fb
}
export async function signIn() {
  const f = await init()
  return (await f.auth.signInWithPopup(f.a, new f.auth.GoogleAuthProvider())).user
}
export async function signOutUser() { const f = await init(); await f.auth.signOut(f.a) }
export async function saveRemote(uid, data) {
  const f = await init(); await f.fs.setDoc(f.fs.doc(f.db, 'students', uid), data)
}
export async function loadRemote(uid) {
  const f = await init(); const s = await f.fs.getDoc(f.fs.doc(f.db, 'students', uid)); return s.exists() ? s.data() : null
}

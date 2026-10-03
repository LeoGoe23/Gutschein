import {
	browserLocalPersistence, browserSessionPersistence, getAuth, indexedDBLocalPersistence,
	initializeAuth, type Auth,
} from 'firebase/auth';
import { firebaseApp } from './firebaseApp';

let auth: Auth;
try {
	auth = initializeAuth(firebaseApp, {
		persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
	});
} catch (error) {
	if ((error as { code?: string }).code !== 'auth/already-initialized') throw error;
	auth = getAuth(firebaseApp);
}

export { auth };
import { initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { firebaseApp } from './firebaseApp';
export { auth } from './firebaseAuth';

// Fuer clientseitige Firestore-Schreibzugriffe (Lead-Formulare) sowie Auth/Storage im /profil-Bereich.
export const db = initializeFirestore(firebaseApp, { ignoreUndefinedProperties: true });
export const storage = getStorage(firebaseApp);

import { collection, doc, getFirestore, increment, setDoc, updateDoc } from 'firebase/firestore/lite';
import { firebaseApp } from '../../firebaseApp';

export async function recordWebsiteHit(userId: string) {
  const db = getFirestore(firebaseApp);
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const day = `${now.getFullYear()}-${String(now.getDate()).padStart(2, '0')}`;
  const statsRef = doc(db, 'admin_stats', 'globalAdmin');
  const monthRef = doc(collection(statsRef, 'Details'), month);

  await updateDoc(doc(db, 'users', userId), {
    'Einnahmen.gesamtHits': increment(1),
    [`Einnahmen.monatlich.${month}.hits`]: increment(1),
  });
  await setDoc(statsRef, { gesamtHits: increment(1) }, { merge: true });
  await setDoc(monthRef, { monatsHits: increment(1) }, { merge: true });
  await setDoc(doc(collection(monthRef, 'Tage'), day), { tagesHits: increment(1) }, { merge: true });
}
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../../firebase';

// Konvertiere File zu Blob falls noetig (Base64-String oder bereits ein File/Blob)
const fileToBlob = (file: File | string): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    if (typeof file === 'string') {
      fetch(file)
        .then((res) => res.blob())
        .then(resolve)
        .catch(reject);
    } else {
      resolve(file);
    }
  });
};

export const uploadImageToStorage = async (file: File | string, path: string): Promise<string> => {
  const blob = await fileToBlob(file);
  const storageRef = ref(storage, path);
  const snapshot = await uploadBytes(storageRef, blob);
  return getDownloadURL(snapshot.ref);
};

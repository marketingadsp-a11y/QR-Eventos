import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { storage } from '../firebase';
import {
  buildStorageObjectPath,
  dataUrlToBytes,
  formatFirebaseStorageError,
  getVideoExtension,
  isFirebaseStorageUrl,
  MAX_VIDEO_BYTES,
} from './storageHelpers';

const STORAGE_BUCKET = firebaseConfig.storageBucket;

/**
 * Uploads a compressed image data URL directly to Firebase Storage and returns its public HTTPS download URL.
 */
export async function uploadImageDataUrlToStorage(imageDataUrl: string): Promise<string> {
  const { bytes, contentType, ext } = dataUrlToBytes(imageDataUrl);
  const objectPath = buildStorageObjectPath('photo', ext);
  const storageRef = ref(storage, objectPath);

  try {
    const snap = await uploadBytes(storageRef, bytes, {
      contentType,
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(snap.ref);
  } catch (err) {
    throw new Error(formatFirebaseStorageError(err));
  }
}

/**
 * Uploads an MP4/WebM/MOV video file (guest clip or projection background) directly to Firebase Storage
 * and returns its permanent public HTTPS download URL.
 */
export async function uploadVideoFileToStorage(
  file: File,
  kind: 'background' | 'clip' = 'clip'
): Promise<string> {
  if (!file || file.size === 0) {
    throw new Error('El archivo de video está vacío.');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error('El video supera el límite máximo de 60 MB.');
  }

  const contentType = file.type || 'video/mp4';
  const ext = getVideoExtension(contentType, file.name);
  const objectPath = buildStorageObjectPath(kind, ext);
  const storageRef = ref(storage, objectPath);

  try {
    const snap = await uploadBytes(storageRef, file, {
      contentType,
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(snap.ref);
  } catch (err) {
    throw new Error(formatFirebaseStorageError(err));
  }
}

/**
 * Best-effort cleanup of a Firebase Storage object when its corresponding item is deleted.
 */
export async function deleteFromFirebaseStorage(url?: string): Promise<void> {
  if (!isFirebaseStorageUrl(url, STORAGE_BUCKET) || !url) return;
  try {
    const storageRef = ref(storage, url);
    await deleteObject(storageRef);
  } catch {
    // Non-fatal: object may already be removed or lack delete permission
  }
}

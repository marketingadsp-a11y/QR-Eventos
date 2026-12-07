export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024;

export interface DecodedDataUrl {
  bytes: Uint8Array;
  contentType: string;
  ext: 'jpg' | 'png' | 'webp';
}

/**
 * Pure parser converting a base64 image data URL into raw bytes + MIME metadata.
 * Enforces supported image formats and the 10 MB ceiling before uploading to Firebase Storage.
 */
export function dataUrlToBytes(dataUrl: string): DecodedDataUrl {
  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    throw new Error('Formato de imagen inválido. Usá JPG, PNG o WebP.');
  }

  const rawMime = match[1];
  const contentType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext: 'jpg' | 'png' | 'webp' =
    contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';

  const base64 = match[2];
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } else {
    const binary = atob(base64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  }

  if (bytes.byteLength === 0) {
    throw new Error('La imagen seleccionada está vacía.');
  }
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('La imagen supera el límite máximo de 10 MB.');
  }

  return { bytes, contentType, ext };
}

export function getVideoExtension(
  mimeType: string,
  fileName: string = ''
): 'mp4' | 'webm' | 'ogv' | 'mov' {
  const lowerMime = (mimeType || '').toLowerCase();
  const lowerName = (fileName || '').toLowerCase();
  if (lowerMime.includes('webm') || lowerName.endsWith('.webm')) return 'webm';
  if (lowerMime.includes('ogg') || lowerName.endsWith('.ogv') || lowerName.endsWith('.ogg')) {
    return 'ogv';
  }
  if (lowerMime.includes('quicktime') || lowerName.endsWith('.mov')) return 'mov';
  return 'mp4';
}

export type StorageMediaKind = 'photo' | 'clip' | 'background';

export function buildStorageObjectPath(
  kind: StorageMediaKind,
  ext: string,
  nowMs: number = Date.now(),
  rand: string = Math.random().toString(36).slice(2, 10)
): string {
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const safeRand = rand.replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'ev';
  if (kind === 'photo') {
    return `everest-live/photos/photo_${nowMs}_${safeRand}.${safeExt}`;
  }
  if (kind === 'background') {
    return `everest-live/backgrounds/bgvideo_${nowMs}_${safeRand}.${safeExt}`;
  }
  return `everest-live/videos/clip_${nowMs}_${safeRand}.${safeExt}`;
}

export function isFirebaseStorageUrl(url?: string, bucket?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://firebasestorage.googleapis.com/')) {
    return false;
  }
  if (bucket && !trimmed.includes(`/b/${bucket}/o/`)) {
    return false;
  }
  return true;
}

export function formatFirebaseStorageError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
    return 'Firebase Storage rechazó la subida por permisos. Activá las reglas de Storage en tu consola de Firebase para permitir everest-live/**.';
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return 'El bucket de Firebase Storage aún no está activado en el proyecto qr-fotos-eventos-90507. Habilitá Storage en Firebase Console.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'Se alcanzó el límite de cuota de Firebase Storage.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'No se pudo conectar con Firebase Storage (revisá si Storage está habilitado y con CORS/reglas activas en Firebase Console).';
  }
  if (code === 'storage/canceled') {
    return 'La subida a Firebase Storage fue cancelada.';
  }
  if (msg.toLowerCase().includes('cors') || msg.toLowerCase().includes('failed to fetch')) {
    return 'Error de red o permisos al subir a Firebase Storage. Verificá que Storage esté activado en Firebase Console.';
  }
  return msg || 'No se pudo subir el archivo a Firebase Storage.';
}

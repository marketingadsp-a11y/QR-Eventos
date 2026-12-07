import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStorageObjectPath,
  dataUrlToBytes,
  formatFirebaseStorageError,
  getVideoExtension,
  isFirebaseStorageUrl,
} from './storageHelpers';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('dataUrlToBytes decodes valid PNG/JPEG/WebP data URLs and rejects invalid formats', () => {
  const decoded = dataUrlToBytes(TINY_PNG_DATA_URL);
  assert.equal(decoded.contentType, 'image/png');
  assert.equal(decoded.ext, 'png');
  assert.ok(decoded.bytes.byteLength > 20);

  assert.throws(() => dataUrlToBytes('data:text/plain;base64,SGVsbG8='), /inválido/i);
  assert.throws(() => dataUrlToBytes('https://example.com/a.jpg'), /inválido/i);
});

test('getVideoExtension resolves mime types and filename extensions cleanly', () => {
  assert.equal(getVideoExtension('video/mp4'), 'mp4');
  assert.equal(getVideoExtension('video/webm'), 'webm');
  assert.equal(getVideoExtension('video/quicktime'), 'mov');
  assert.equal(getVideoExtension('', 'fondo.webm'), 'webm');
  assert.equal(getVideoExtension('application/octet-stream', 'clip.mp4'), 'mp4');
});

test('buildStorageObjectPath organizes photos, clips, and background videos under everest-live/', () => {
  assert.equal(
    buildStorageObjectPath('photo', 'jpg', 1700000000000, 'abc123'),
    'everest-live/photos/photo_1700000000000_abc123.jpg'
  );
  assert.equal(
    buildStorageObjectPath('clip', 'mp4', 1700000000000, 'xyz999'),
    'everest-live/videos/clip_1700000000000_xyz999.mp4'
  );
  assert.equal(
    buildStorageObjectPath('background', 'webm', 1700000000000, 'bg01'),
    'everest-live/backgrounds/bgvideo_1700000000000_bg01.webm'
  );
});

test('isFirebaseStorageUrl distinguishes cloud Storage URLs from local /uploads paths', () => {
  const cloudUrl =
    'https://firebasestorage.googleapis.com/v0/b/qr-fotos-eventos-90507.firebasestorage.app/o/everest-live%2Fphotos%2Fphoto_1.jpg?alt=media&token=abc';
  assert.equal(
    isFirebaseStorageUrl(cloudUrl, 'qr-fotos-eventos-90507.firebasestorage.app'),
    true
  );
  assert.equal(
    isFirebaseStorageUrl(cloudUrl, 'other-bucket.appspot.com'),
    false
  );
  assert.equal(isFirebaseStorageUrl('/uploads/photo_1.jpg'), false);
  assert.equal(isFirebaseStorageUrl(undefined), false);
});

test('formatFirebaseStorageError returns clear Spanish guidance for permission and bucket errors', () => {
  assert.match(
    formatFirebaseStorageError({ code: 'storage/unauthorized', message: '403' }),
    /permisos/i
  );
  assert.match(
    formatFirebaseStorageError({ code: 'storage/bucket-not-found', message: '404' }),
    /no está activado/i
  );
});

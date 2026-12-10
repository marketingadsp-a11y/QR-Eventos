import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GUEST_AUTHOR,
  buildFloatingBubbleLanes,
  computeEventStats,
  formatRelativeTimeEs,
  getAuthorInitials,
  getCarousel3DSlotTransform,
  getCollageGridSpec,
  getCollagePageItems,
  getCommentBubbleSizeSpec,
  getNextSlideIndex,
  getPolaroidTiltDeg,
  parseBackgroundVideoSource,
  parseGuestTierParam,
  resolveGuestAuthor,
  selectProjectionCommentStream,
  selectProjectionPlaylist,
  selectProjectionVisualPlaylist,
  shouldDisplayAuthorOnScreen,
  upsertItemIdempotent,
  validateGuestSubmission,
} from './projectionLogic';
import type { Album, MediaItem, ProjectionSettings } from '../types/event';

const baseSettings: ProjectionSettings = {
  eventName: 'Gala Everest 2026',
  eventSubtitle: 'Juntos a la cima',
  activeAlbumId: 'album-live',
  rhythm: 'all',
  collageCount: 3,
  mediaOrientation: 'vertical',
  transition: 'fade',
  background: 'cumbre',
  backgroundVideoUrl: '',
  backgroundVideoDim: 0.45,
  ambientEffect: 'snow',
  intervalSeconds: 7,
  isPaused: false,
  moderationMode: 'auto',
  showQrOverlay: true,
  showEvaristoHost: true,
  showThumbnailRain: false,
  showMessageRibbon: true,
  commentLayout: 'sidebar',
  commentBubbleSize: 'md',
  spotlightItemId: null,
};

const sampleItems: MediaItem[] = [
  {
    id: '1',
    albumId: 'album-live',
    type: 'photo',
    imageUrl: '/photo1.jpg',
    author: 'Sofía',
    message: 'Gran noche',
    status: 'approved',
    createdAt: '2026-12-04T20:00:00.000Z',
    likes: 3,
  },
  {
    id: '2',
    albumId: 'album-live',
    type: 'photo',
    imageUrl: '/photo2.jpg',
    author: 'Martín',
    message: 'Brindando',
    status: 'approved',
    createdAt: '2026-12-04T20:05:00.000Z',
    likes: 5,
  },
  {
    id: '3',
    albumId: 'album-live',
    type: 'message',
    author: 'Lucía',
    message: '¡Éxitos equipo!',
    status: 'pending',
    createdAt: '2026-12-04T20:10:00.000Z',
    likes: 0,
  },
  {
    id: '4',
    albumId: 'album-institucional',
    type: 'video',
    videoUrl: '/uploads/clip.mp4',
    author: 'Everest',
    message: 'Cumbre anual',
    status: 'approved',
    createdAt: '2026-12-04T20:02:00.000Z',
    likes: 2,
  },
];

test('selectProjectionPlaylist filters approved items by active album and sorts newest first', () => {
  const list = selectProjectionPlaylist(sampleItems, baseSettings);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, '2');
  assert.equal(list[1].id, '1');
});

test('selectProjectionPlaylist respects rhythm modes (latest and recent5)', () => {
  const latestOnly = selectProjectionPlaylist(sampleItems, {
    ...baseSettings,
    rhythm: 'latest',
  });
  assert.equal(latestOnly.length, 1);
  assert.equal(latestOnly[0].id, '2');

  const allAlbums = selectProjectionPlaylist(sampleItems, {
    ...baseSettings,
    activeAlbumId: 'all',
    rhythm: 'recent5',
  });
  assert.equal(allAlbums.length, 3);
});

test('selectProjectionPlaylist prioritizes spotlight item when approved', () => {
  const spotlight = selectProjectionPlaylist(sampleItems, {
    ...baseSettings,
    spotlightItemId: '4',
  });
  assert.equal(spotlight.length, 1);
  assert.equal(spotlight[0].id, '4');

  const ignoredPending = selectProjectionPlaylist(sampleItems, {
    ...baseSettings,
    spotlightItemId: '3',
  });
  assert.equal(ignoredPending.length, 2);
});

test('getCollagePageItems paginates and wraps cleanly across collageCount', () => {
  const page0 = getCollagePageItems(sampleItems, 0, 3);
  assert.deepEqual(
    page0.map((i) => i.id),
    ['1', '2', '3']
  );
  const page1 = getCollagePageItems(sampleItems, 1, 3);
  assert.deepEqual(
    page1.map((i) => i.id),
    ['4', '1', '2']
  );
});

test('getCollageGridSpec returns portrait-friendly columns for vertical vs horizontal orientation', () => {
  assert.equal(getCollageGridSpec(3, 'vertical').cols, 3);
  assert.equal(getCollageGridSpec(4, 'vertical').cols, 4);
  assert.equal(getCollageGridSpec(4, 'vertical').rows, 1);
  assert.equal(getCollageGridSpec(4, 'horizontal').cols, 2);
  assert.equal(getCollageGridSpec(4, 'horizontal').rows, 2);
  assert.equal(getCollageGridSpec(6, 'vertical').rows, 2);
});

test('parseBackgroundVideoSource parses uploaded paths, MP4 links, YouTube links, and rejects unsafe URLs', () => {
  assert.deepEqual(parseBackgroundVideoSource(''), { kind: 'none' });
  assert.deepEqual(parseBackgroundVideoSource('/uploads/bg-123.mp4'), {
    kind: 'direct',
    url: '/uploads/bg-123.mp4',
  });
  assert.deepEqual(parseBackgroundVideoSource('https://cdn.example.com/loop.mp4'), {
    kind: 'direct',
    url: 'https://cdn.example.com/loop.mp4',
  });
  const yt = parseBackgroundVideoSource('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt.kind, 'youtube');
  if (yt.kind === 'youtube') {
    assert.equal(yt.videoId, 'dQw4w9WgXcQ');
    assert.ok(yt.embedUrl.includes('autoplay=1'));
  }
  assert.deepEqual(parseBackgroundVideoSource('javascript:alert(1)'), { kind: 'none' });
});

test('getNextSlideIndex wraps cleanly in both directions', () => {
  assert.equal(getNextSlideIndex(0, 3, 'next'), 1);
  assert.equal(getNextSlideIndex(2, 3, 'next'), 0);
  assert.equal(getNextSlideIndex(0, 3, 'prev'), 2);
  assert.equal(getNextSlideIndex(5, 0, 'next'), 0);
});

test('validateGuestSubmission treats author as optional and accepts photo, video, or message', () => {
  const empty = validateGuestSubmission({
    author: '   ',
    message: '',
    hasPhoto: false,
    hasVideo: false,
    albumId: 'album-live',
    validAlbumIds: ['album-live'],
  });
  assert.equal(empty.valid, false);
  assert.equal(empty.errors.author, undefined);
  assert.ok(empty.errors.content);

  const validAnonymousMessage = validateGuestSubmission({
    author: '',
    message: '¡Excelente evento!',
    hasPhoto: false,
    hasVideo: false,
    albumId: 'album-live',
    validAlbumIds: ['album-live'],
  });
  assert.equal(validAnonymousMessage.valid, true);

  const validVideoOnly = validateGuestSubmission({
    author: 'Carlos',
    message: '',
    hasPhoto: false,
    hasVideo: true,
    albumId: 'album-live',
    validAlbumIds: ['album-live'],
  });
  assert.equal(validVideoOnly.valid, true);

  assert.equal(resolveGuestAuthor('   '), DEFAULT_GUEST_AUTHOR);
  assert.equal(resolveGuestAuthor('  Sofía · Mesa 4  '), 'Sofía · Mesa 4');
});

test('parseGuestTierParam and shouldDisplayAuthorOnScreen distinguish Normal vs Premium panels', () => {
  assert.equal(parseGuestTierParam(null), 'normal');
  assert.equal(parseGuestTierParam('normal'), 'normal');
  assert.equal(parseGuestTierParam('premium'), 'premium');
  assert.equal(parseGuestTierParam('PREMIUM'), 'premium');

  assert.equal(shouldDisplayAuthorOnScreen({ guestTier: 'normal', hideAuthorOnScreen: true }), false);
  assert.equal(shouldDisplayAuthorOnScreen({ guestTier: 'normal' }), false);
  assert.equal(shouldDisplayAuthorOnScreen({ guestTier: 'premium', hideAuthorOnScreen: false }), true);
  assert.equal(shouldDisplayAuthorOnScreen({}), true);
});

test('upsertItemIdempotent updates existing items without duplicating on reconnect', () => {
  const updated = upsertItemIdempotent(sampleItems, { ...sampleItems[0], likes: 99 });
  assert.equal(updated.length, sampleItems.length);
  assert.equal(updated.find((i) => i.id === '1')?.likes, 99);

  const inserted = upsertItemIdempotent(sampleItems, {
    ...sampleItems[0],
    id: 'new-99',
  });
  assert.equal(inserted.length, sampleItems.length + 1);
  assert.equal(inserted[0].id, 'new-99');
});

test('computeEventStats tallies statuses, photos, videos, messages, and approved counts per album', () => {
  const albums: Album[] = [
    { id: 'album-live', name: 'En Vivo', description: '', kind: 'live', createdAt: '' },
    { id: 'album-institucional', name: 'Institucional', description: '', kind: 'curated', createdAt: '' },
  ];
  const stats = computeEventStats(sampleItems, albums);
  assert.equal(stats.total, 4);
  assert.equal(stats.approved, 3);
  assert.equal(stats.pending, 1);
  assert.equal(stats.photos, 2);
  assert.equal(stats.videos, 1);
  assert.equal(stats.messages, 1);
  assert.equal(stats.byAlbum['album-live'], 2);
  assert.equal(stats.byAlbum['album-institucional'], 1);
});

test('formatRelativeTimeEs formats Spanish relative times', () => {
  const now = new Date('2026-12-04T20:10:00.000Z').getTime();
  assert.equal(formatRelativeTimeEs('2026-12-04T20:09:40.000Z', now), 'hace un momento');
  assert.equal(formatRelativeTimeEs('2026-12-04T20:05:00.000Z', now), 'hace 5 min');
  assert.equal(formatRelativeTimeEs('2026-12-04T18:10:00.000Z', now), 'hace 2 h');
});

test('getCarousel3DSlotTransform produces symmetric 3D coverflow angles with center forward', () => {
  const left = getCarousel3DSlotTransform(0, 3);
  const center = getCarousel3DSlotTransform(1, 3);
  const right = getCarousel3DSlotTransform(2, 3);

  assert.equal(left.rotateY, 30);
  assert.equal(center.rotateY, 0);
  assert.equal(right.rotateY, -30);
  assert.equal(center.isCenter, true);
  assert.equal(left.isCenter, false);
  assert.ok(center.translateZ > left.translateZ);
  assert.ok(center.scale > left.scale);
});

test('getPolaroidTiltDeg returns distinct alternating non-zero organic angles', () => {
  const tilts = [0, 1, 2, 3, 4, 5].map((i) => getPolaroidTiltDeg(i));
  assert.ok(tilts.every((deg) => Math.abs(deg) >= 3));
  assert.ok(tilts[0] < 0 && tilts[1] > 0);
});

test('selectProjectionVisualPlaylist excludes text-only message items from the 3/4 photo stage', () => {
  const withApprovedMsg: MediaItem[] = [
    ...sampleItems,
    {
      id: 'msg-approved',
      albumId: 'album-live',
      type: 'message',
      author: 'Elena',
      message: '¡Saludos a todos!',
      status: 'approved',
      createdAt: '2026-12-04T20:15:00.000Z',
      likes: 1,
    },
  ];
  const visuals = selectProjectionVisualPlaylist(withApprovedMsg, baseSettings);
  assert.equal(visuals.every((i) => i.type === 'photo' || i.type === 'video'), true);
  assert.equal(visuals.some((i) => i.id === 'msg-approved'), false);

  const comments = selectProjectionCommentStream(withApprovedMsg, 'album-live');
  assert.equal(comments[0].id, 'msg-approved');
  assert.equal(comments.length, 3);
});

test('getAuthorInitials derives clean two-letter monogram ignoring table suffix', () => {
  assert.equal(getAuthorInitials('Camila Mendoza · Mesa 4'), 'CM');
  assert.equal(getAuthorInitials('Evaristo'), 'EV');
});

test('getCommentBubbleSizeSpec scales monotonically from sm to xl and caps visible count for larger sizes', () => {
  const sm = getCommentBubbleSizeSpec('sm');
  const md = getCommentBubbleSizeSpec('md');
  const lg = getCommentBubbleSizeSpec('lg');
  const xl = getCommentBubbleSizeSpec('xl');

  assert.ok(sm.scaleFactor < md.scaleFactor);
  assert.ok(md.scaleFactor < lg.scaleFactor);
  assert.ok(lg.scaleFactor < xl.scaleFactor);
  assert.ok(sm.sidebarMaxVisible > xl.sidebarMaxVisible);
  assert.ok(sm.floatingMaxCount > xl.floatingMaxCount);
});

test('buildFloatingBubbleLanes distributes bubbles across distinct non-clumping lanes with negative stagger', () => {
  const lanes = buildFloatingBubbleLanes(sampleItems, 4, 'lg');
  assert.equal(lanes.length, 4);
  const uniqueLefts = new Set(lanes.map((l) => l.leftPercent));
  assert.equal(uniqueLefts.size, 4);
  assert.ok(lanes.every((l) => l.leftPercent >= 5 && l.leftPercent <= 62));
  assert.ok(lanes.every((l) => l.delaySec < 0));
  assert.equal(lanes[0].variant, 'gold');
  assert.equal(lanes[1].variant, 'navy');
});




import type {
  Album,
  CommentBubbleSize,
  GuestTier,
  MediaItem,
  MediaOrientation,
  ProjectionSettings,
} from '../types/event';

export interface GuestSubmissionInput {
  author: string;
  message: string;
  hasPhoto: boolean;
  hasVideo?: boolean;
  albumId: string;
  validAlbumIds: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: {
    author?: string;
    content?: string;
    albumId?: string;
  };
}

export const DEFAULT_GUEST_AUTHOR = 'Invitado Everest';
export const GUEST_AUTHOR_STORAGE_KEY = 'everest_live_guest_author_v1';

export function parseGuestTierParam(raw: string | null | undefined): GuestTier {
  return (raw || '').trim().toLowerCase() === 'premium' ? 'premium' : 'normal';
}

export function shouldDisplayAuthorOnScreen(
  item: Pick<MediaItem, 'hideAuthorOnScreen' | 'guestTier'>
): boolean {
  if (item.hideAuthorOnScreen === true) return false;
  if (item.hideAuthorOnScreen === false) return true;
  return item.guestTier !== 'normal';
}

export function resolveGuestAuthor(rawAuthor: string): string {
  const trimmed = (rawAuthor || '').trim().slice(0, 42);
  return trimmed || DEFAULT_GUEST_AUTHOR;
}

export function readSavedGuestAuthor(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return '';
    return (window.localStorage.getItem(GUEST_AUTHOR_STORAGE_KEY) || '').slice(0, 42);
  } catch {
    return '';
  }
}

export function writeSavedGuestAuthor(rawAuthor: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clamped = (rawAuthor || '').slice(0, 42);
    if (clamped.trim()) {
      window.localStorage.setItem(GUEST_AUTHOR_STORAGE_KEY, clamped);
    } else {
      window.localStorage.removeItem(GUEST_AUTHOR_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function validateGuestSubmission(input: GuestSubmissionInput): ValidationResult {
  const errors: ValidationResult['errors'] = {};
  const trimmedAuthor = input.author.trim();
  const trimmedMessage = input.message.trim();
  const hasMedia = Boolean(input.hasPhoto || input.hasVideo);

  if (trimmedAuthor.length > 42) {
    errors.author = 'El nombre no puede superar los 42 caracteres.';
  }

  if (!hasMedia && !trimmedMessage) {
    errors.content = 'Subí una foto, un video o escribí un mensaje para el muro en vivo.';
  } else if (trimmedMessage.length > 220) {
    errors.content = 'El mensaje no puede superar los 220 caracteres.';
  }

  if (!input.albumId || !input.validAlbumIds.includes(input.albumId)) {
    errors.albumId = 'Seleccioná un álbum válido del evento.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function selectProjectionPlaylist(
  items: MediaItem[],
  settings: ProjectionSettings
): MediaItem[] {
  const approved = items
    .filter((item) => item.status === 'approved')
    .filter((item) =>
      settings.activeAlbumId === 'all' ? true : item.albumId === settings.activeAlbumId
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (settings.spotlightItemId) {
    const spotlightItem = items.find(
      (item) => item.id === settings.spotlightItemId && item.status === 'approved'
    );
    if (spotlightItem) {
      return [spotlightItem];
    }
  }

  if (approved.length === 0) {
    return [];
  }

  switch (settings.rhythm) {
    case 'latest':
      return [approved[0]];
    case 'recent5':
      return approved.slice(0, 5);
    case 'collage':
      return approved;
    case 'all':
    default:
      return approved;
  }
}

export function getCollagePageItems(
  playlist: MediaItem[],
  pageIndex: number,
  collageCount: number
): MediaItem[] {
  if (playlist.length === 0) return [];
  const count = Math.min(6, Math.max(1, Math.round(collageCount)));
  if (playlist.length <= count) return playlist;
  const start = (pageIndex * count) % playlist.length;
  const result: MediaItem[] = [];
  for (let i = 0; i < count; i++) {
    result.push(playlist[(start + i) % playlist.length]);
  }
  return result;
}

export interface CollageGridSpec {
  cols: number;
  rows: number;
  maxWidthClass: string;
}

export function getCollageGridSpec(
  count: number,
  orientation: MediaOrientation
): CollageGridSpec {
  const clamped = Math.min(6, Math.max(1, Math.round(count)));

  if (orientation === 'vertical') {
    switch (clamped) {
      case 1:
        return { cols: 1, rows: 1, maxWidthClass: 'max-w-[440px]' };
      case 2:
        return { cols: 2, rows: 1, maxWidthClass: 'max-w-[820px]' };
      case 3:
        return { cols: 3, rows: 1, maxWidthClass: 'max-w-[1160px]' };
      case 4:
        return { cols: 4, rows: 1, maxWidthClass: 'max-w-full' };
      case 5:
        return { cols: 5, rows: 1, maxWidthClass: 'max-w-full' };
      case 6:
      default:
        return { cols: 3, rows: 2, maxWidthClass: 'max-w-[1040px]' };
    }
  }

  // Horizontal orientation grids
  switch (clamped) {
    case 1:
      return { cols: 1, rows: 1, maxWidthClass: 'max-w-5xl' };
    case 2:
      return { cols: 2, rows: 1, maxWidthClass: 'max-w-full' };
    case 3:
      return { cols: 3, rows: 1, maxWidthClass: 'max-w-full' };
    case 4:
      return { cols: 2, rows: 2, maxWidthClass: 'max-w-5xl' };
    case 5:
      return { cols: 3, rows: 2, maxWidthClass: 'max-w-full' };
    case 6:
    default:
      return { cols: 3, rows: 2, maxWidthClass: 'max-w-full' };
  }
}

export type ParsedBackgroundVideo =
  | { kind: 'none' }
  | { kind: 'direct'; url: string }
  | { kind: 'youtube'; embedUrl: string; videoId: string };

export function parseBackgroundVideoSource(rawUrl: string): ParsedBackgroundVideo {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { kind: 'none' };

  // Local uploaded video served by our server
  if (trimmed.startsWith('/uploads/')) {
    return { kind: 'direct', url: trimmed };
  }

  // Only allow safe http/https URLs
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'none' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { kind: 'none' };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

  // YouTube watch / shorts / youtu.be / embed links
  let ytId: string | null = null;
  if (host === 'youtu.be') {
    ytId = parsed.pathname.slice(1).split('/')[0] || null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (parsed.pathname === '/watch') {
      ytId = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/shorts/')) {
      ytId = parsed.pathname.split('/')[2] || null;
    } else if (parsed.pathname.startsWith('/embed/')) {
      ytId = parsed.pathname.split('/')[2] || null;
    }
  }

  if (ytId && /^[A-Za-z0-9_-]{6,20}$/.test(ytId)) {
    const embedUrl = `https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&controls=0&rel=0&modestbranding=1&playsinline=1`;
    return { kind: 'youtube', embedUrl, videoId: ytId };
  }

  return { kind: 'direct', url: parsed.toString() };
}

export function getNextSlideIndex(
  currentIndex: number,
  playlistLength: number,
  direction: 'next' | 'prev' = 'next'
): number {
  if (playlistLength <= 0) return 0;
  const normalized = ((currentIndex % playlistLength) + playlistLength) % playlistLength;
  if (direction === 'prev') {
    return (normalized - 1 + playlistLength) % playlistLength;
  }
  return (normalized + 1) % playlistLength;
}

export function upsertItemIdempotent(items: MediaItem[], incoming: MediaItem): MediaItem[] {
  const index = items.findIndex((item) => item.id === incoming.id);
  if (index === -1) {
    return [incoming, ...items];
  }
  const next = items.slice();
  next[index] = incoming;
  return next;
}

export interface EventStats {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  photos: number;
  videos: number;
  messages: number;
  byAlbum: Record<string, number>;
}

export function computeEventStats(items: MediaItem[], albums: Album[]): EventStats {
  const byAlbum: Record<string, number> = {};
  for (const album of albums) {
    byAlbum[album.id] = 0;
  }

  let approved = 0;
  let pending = 0;
  let rejected = 0;
  let photos = 0;
  let videos = 0;
  let messages = 0;

  for (const item of items) {
    if (item.status === 'approved') approved++;
    else if (item.status === 'pending') pending++;
    else if (item.status === 'rejected') rejected++;

    if (item.type === 'photo') photos++;
    else if (item.type === 'video') videos++;
    else messages++;

    if (item.status === 'approved') {
      byAlbum[item.albumId] = (byAlbum[item.albumId] || 0) + 1;
    }
  }

  return {
    total: items.length,
    approved,
    pending,
    rejected,
    photos,
    videos,
    messages,
    byAlbum,
  };
}

export function formatRelativeTimeEs(isoString: string, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoString).getTime()) / 1000));
  if (diffSec < 45) return 'hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  return `hace ${diffDays} d`;
}

export interface Carousel3DSlot {
  rotateY: number;
  scale: number;
  translateZ: number;
  zIndex: number;
  opacity: number;
  isCenter: boolean;
}

/**
 * Computes deterministic 3D Coverflow arc transforms for any slot in a 1..6 card layout.
 * Outer cards angle inward with negative depth; center card(s) pop forward.
 */
export function getCarousel3DSlotTransform(index: number, total: number): Carousel3DSlot {
  if (total <= 1) {
    return { rotateY: 0, scale: 1.02, translateZ: 40, zIndex: 20, opacity: 1, isCenter: true };
  }
  const center = (total - 1) / 2;
  const offset = index - center;
  const maxOffset = Math.max(1, center);
  const normalized = offset / maxOffset; // -1 (leftmost) .. 0 (center) .. +1 (rightmost)
  const absNorm = Math.abs(normalized);

  // Left cards rotateY positive (angled toward center); right cards rotateY negative
  const rotateY = Math.round(-normalized * 30) || 0;
  const scale = Number((1.04 - absNorm * 0.14).toFixed(3));
  const translateZ = Math.round(48 - absNorm * 90);
  const zIndex = Math.round(20 - absNorm * 10);
  const opacity = Number((1 - absNorm * 0.18).toFixed(2));

  return {
    rotateY,
    scale,
    translateZ,
    zIndex,
    opacity,
    isCenter: absNorm < 0.35,
  };
}

const POLAROID_TILTS = [-5.2, 4.1, -3.4, 4.8, -4.2, 3.6];

export function getPolaroidTiltDeg(index: number): number {
  return POLAROID_TILTS[((index % POLAROID_TILTS.length) + POLAROID_TILTS.length) % POLAROID_TILTS.length];
}

/**
 * Selects approved visual items (photos & videos only) for the Left 3/4 projection stage.
 */
export function selectProjectionVisualPlaylist(
  items: MediaItem[],
  settings: ProjectionSettings
): MediaItem[] {
  const visualOnly = items.filter((item) => item.type === 'photo' || item.type === 'video');
  return selectProjectionPlaylist(visualOnly, settings);
}

/**
 * Selects approved text comments for the Right 1/4 3D chat bubble column.
 * Prioritizes standalone text messages first (newest first), followed by photo/video captions.
 */
export function selectProjectionCommentStream(
  items: MediaItem[],
  activeAlbumId: string = 'all'
): MediaItem[] {
  const withText = items.filter((item) => {
    if (item.status !== 'approved') return false;
    if (!item.message || item.message.trim().length === 0) return false;
    if (activeAlbumId !== 'all' && item.type !== 'message' && item.albumId !== activeAlbumId) {
      return false;
    }
    return true;
  });

  const standaloneMessages = withText
    .filter((i) => i.type === 'message')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const mediaCaptions = withText
    .filter((i) => i.type !== 'message')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return [...standaloneMessages, ...mediaCaptions].slice(0, 24);
}

export function getAuthorInitials(author: string): string {
  const cleaned = author.split('·')[0].trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'EV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export interface CommentBubbleSizeSpec {
  size: CommentBubbleSize;
  sidebarMaxVisible: number;
  floatingMaxCount: number;
  floatingWidthClass: string;
  floatingPaddingClass: string;
  sidebarPaddingClass: string;
  sidebarGapClass: string;
  authorTextClass: string;
  messageTextClass: string;
  avatarSizeClass: string;
  timestampTextClass: string;
  scaleFactor: number;
}

export function getCommentBubbleSizeSpec(
  size: CommentBubbleSize = 'md'
): CommentBubbleSizeSpec {
  switch (size) {
    case 'sm':
      return {
        size: 'sm',
        sidebarMaxVisible: 6,
        floatingMaxCount: 7,
        floatingWidthClass: 'w-[225px] lg:w-[255px]',
        floatingPaddingClass: 'px-3 py-2',
        sidebarPaddingClass: 'px-2.5 py-2',
        sidebarGapClass: 'gap-2.5',
        authorTextClass: 'text-[11px]',
        messageTextClass: 'text-xs',
        avatarSizeClass: 'h-5 w-5 text-[9px]',
        timestampTextClass: 'text-[9px]',
        scaleFactor: 0.88,
      };
    case 'lg':
      return {
        size: 'lg',
        sidebarMaxVisible: 4,
        floatingMaxCount: 5,
        floatingWidthClass: 'w-[335px] lg:w-[395px]',
        floatingPaddingClass: 'px-5 py-3.5',
        sidebarPaddingClass: 'px-4 py-3',
        sidebarGapClass: 'gap-4',
        authorTextClass: 'text-sm',
        messageTextClass: 'text-base',
        avatarSizeClass: 'h-8 w-8 text-xs',
        timestampTextClass: 'text-[11px]',
        scaleFactor: 1.15,
      };
    case 'xl':
      return {
        size: 'xl',
        sidebarMaxVisible: 3,
        floatingMaxCount: 4,
        floatingWidthClass: 'w-[385px] lg:w-[465px]',
        floatingPaddingClass: 'px-6 py-4',
        sidebarPaddingClass: 'px-4 py-3.5',
        sidebarGapClass: 'gap-4',
        authorTextClass: 'text-base',
        messageTextClass: 'text-lg lg:text-xl',
        avatarSizeClass: 'h-9 w-9 text-sm',
        timestampTextClass: 'text-xs',
        scaleFactor: 1.32,
      };
    case 'md':
    default:
      return {
        size: 'md',
        sidebarMaxVisible: 5,
        floatingMaxCount: 6,
        floatingWidthClass: 'w-[280px] lg:w-[325px]',
        floatingPaddingClass: 'px-4 py-2.5',
        sidebarPaddingClass: 'px-3.5 py-2.5',
        sidebarGapClass: 'gap-3.5',
        authorTextClass: 'text-xs',
        messageTextClass: 'text-[13px] lg:text-sm',
        avatarSizeClass: 'h-6 w-6 text-[10px]',
        timestampTextClass: 'text-[10px]',
        scaleFactor: 1,
      };
  }
}

export interface FloatingBubbleLaneItem {
  item: MediaItem;
  laneIndex: number;
  leftPercent: number;
  durationSec: number;
  delaySec: number;
  swayPx: number;
  rotateYDeg: number;
  rotateXDeg: number;
  variant: 'gold' | 'navy';
}

const FLOATING_LANE_PERCENTS = [5, 58, 28, 66, 12, 46, 36];

/**
 * Deterministically distributes live comments into well-spaced 3D floating lanes
 * so bubbles glide across the entire photo canvas without clumping in one corner.
 */
export function buildFloatingBubbleLanes(
  comments: MediaItem[],
  maxCount: number,
  size: CommentBubbleSize = 'md'
): FloatingBubbleLaneItem[] {
  if (comments.length === 0 || maxCount <= 0) return [];
  const count = Math.min(maxCount, comments.length);
  // Larger bubbles get slightly tighter max-left clamp so they never clip off the right edge
  const maxLeft = size === 'xl' ? 58 : size === 'lg' ? 62 : 68;

  return comments.slice(0, count).map((item, idx) => {
    const rawLeft = FLOATING_LANE_PERCENTS[idx % FLOATING_LANE_PERCENTS.length];
    const leftPercent = Math.min(maxLeft, rawLeft);
    const durationSec = 17 + (idx % 4) * 2.5;
    // Negative stagger spreads bubbles vertically across the screen from the very first frame
    const phaseRatio = (idx + 0.35) / count;
    const delaySec = Number((-durationSec * phaseRatio).toFixed(2));
    const swayPx = idx % 2 === 0 ? 28 : -28;
    const rotateYDeg = idx % 2 === 0 ? 9 : -9;
    const rotateXDeg = idx % 3 === 0 ? 4 : -3;

    return {
      item,
      laneIndex: idx,
      leftPercent,
      durationSec,
      delaySec,
      swayPx,
      rotateYDeg,
      rotateXDeg,
      variant: idx % 2 === 0 ? 'gold' : 'navy',
    };
  });
}




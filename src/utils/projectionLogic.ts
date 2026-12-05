import type {
  Album,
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

export function validateGuestSubmission(input: GuestSubmissionInput): ValidationResult {
  const errors: ValidationResult['errors'] = {};
  const trimmedAuthor = input.author.trim();
  const trimmedMessage = input.message.trim();
  const hasMedia = Boolean(input.hasPhoto || input.hasVideo);

  if (!trimmedAuthor) {
    errors.author = 'Ingresá tu nombre o apodo para que aparezca en pantalla.';
  } else if (trimmedAuthor.length > 42) {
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

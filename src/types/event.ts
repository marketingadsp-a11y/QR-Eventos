export type AlbumKind = 'live' | 'curated' | 'sponsors';

export interface Album {
  id: string;
  name: string;
  description: string;
  kind: AlbumKind;
  createdAt: string;
}

export type MediaType = 'photo' | 'video' | 'message';
export type ModerationStatus = 'approved' | 'pending' | 'rejected';
export type GuestTier = 'normal' | 'premium';

export interface MediaItem {
  id: string;
  albumId: string;
  type: MediaType;
  imageUrl?: string;
  videoUrl?: string;
  author: string;
  message: string;
  status: ModerationStatus;
  createdAt: string;
  likes: number;
  featured?: boolean;
  guestTier?: GuestTier;
  hideAuthorOnScreen?: boolean;
}

export type RhythmMode = 'all' | 'latest' | 'recent5' | 'collage';
export type TransitionStyle = 'fade' | 'slide' | 'zoom' | 'carousel' | 'polaroid' | 'flip';
export type BackgroundTheme = 'cumbre' | 'gala' | 'nieve' | 'aura' | 'video';
export type ModerationMode = 'auto' | 'manual';
export type MediaOrientation = 'vertical' | 'horizontal';
export type AmbientEffect = 'snow' | 'goldSparkles' | 'aurora' | 'confetti' | 'none';
export type CommentLayoutMode = 'ribbon' | 'sidebar' | 'floating';
export type CommentBubbleSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ProjectionSettings {
  eventName: string;
  eventSubtitle: string;
  activeAlbumId: string; // 'all' or specific album id
  rhythm: RhythmMode;
  collageCount: number; // 1..6 items per screen in collage mode
  mediaOrientation: MediaOrientation; // 'vertical' default for mobile photos/videos
  transition: TransitionStyle;
  background: BackgroundTheme;
  backgroundVideoUrl: string;
  backgroundVideoDim: number; // 0.15 .. 0.85 scrim over background video
  ambientEffect: AmbientEffect;
  intervalSeconds: number;
  isPaused: boolean;
  moderationMode: ModerationMode;
  showQrOverlay: boolean;
  showEvaristoHost: boolean;
  showThumbnailRain: boolean;
  showMessageRibbon: boolean;
  commentLayout: CommentLayoutMode;
  commentBubbleSize: CommentBubbleSize;
  spotlightItemId: string | null;
}

export interface LiveReaction {
  id: string;
  emoji: string;
  author?: string;
  x: number; // percentage 8..92
  createdAt: number;
}

export interface EventState {
  albums: Album[];
  items: MediaItem[];
  settings: ProjectionSettings;
  connectedClients: number;
  reactionCount: number;
}

export type AppView = 'control' | 'proyeccion' | 'invitado' | 'qr';

export type ServerWsMessage =
  | { type: 'sync'; payload: EventState }
  | { type: 'item:created'; payload: MediaItem }
  | { type: 'item:updated'; payload: MediaItem }
  | { type: 'item:deleted'; payload: { id: string } }
  | { type: 'album:created'; payload: Album }
  | { type: 'album:deleted'; payload: { id: string } }
  | { type: 'settings:updated'; payload: ProjectionSettings }
  | { type: 'reaction:burst'; payload: { reaction: LiveReaction; reactionCount: number } }
  | { type: 'projection:navigate'; payload: { direction: 'next' | 'prev' } }
  | { type: 'clients:count'; payload: { connectedClients: number } };

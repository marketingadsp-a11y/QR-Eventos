import type { Album, MediaItem, ProjectionSettings } from '../types/event';

export const DEFAULT_PROJECTION_SETTINGS: ProjectionSettings = {
  eventName: 'Convención Anual Everest',
  eventSubtitle: 'Soluciones Financieras · Proyección en Vivo',
  activeAlbumId: 'album-envivo',
  rhythm: 'collage',
  collageCount: 3,
  mediaOrientation: 'vertical',
  transition: 'carousel',
  background: 'cumbre',
  backgroundVideoUrl: '',
  backgroundVideoDim: 0.45,
  ambientEffect: 'snow',
  intervalSeconds: 7,
  isPaused: false,
  moderationMode: 'auto',
  showQrOverlay: true,
  showEvaristoHost: true,
  showThumbnailRain: true,
  showMessageRibbon: true,
  commentLayout: 'sidebar',
  commentBubbleSize: 'md',
  spotlightItemId: null,
};

export function createEverestSeedData(): {
  albums: Album[];
  items: MediaItem[];
  settings: ProjectionSettings;
  reactionCount: number;
} {
  const now = Date.now();
  const albums: Album[] = [
    {
      id: 'album-envivo',
      name: 'En Vivo · Gala Everest',
      description: 'Fotos y mensajes enviados en tiempo real por los invitados mediante código QR.',
      kind: 'live',
      createdAt: new Date(now - 3600_000 * 4).toISOString(),
    },
    {
      id: 'album-cumbre',
      name: 'Cumbre y Reconocimientos',
      description: 'Galería curada con momentos destacados del escenario y premiaciones.',
      kind: 'curated',
      createdAt: new Date(now - 3600_000 * 3).toISOString(),
    },
    {
      id: 'album-aliados',
      name: 'Equipo y Aliados',
      description: 'Fotografías institucionales, equipos comerciales y socios estratégicos.',
      kind: 'sponsors',
      createdAt: new Date(now - 3600_000 * 2).toISOString(),
    },
  ];

  // 9 curated sample documents (<= 10): 5 gala photos + 4 lively live comments
  const items: MediaItem[] = [
    {
      id: 'seed-1',
      albumId: 'album-envivo',
      type: 'photo',
      imageUrl: '/src/assets/images/everest_gala_toast_1796452775898.jpg',
      author: 'Camila Mendoza · Mesa 4',
      message: '¡Brindando por un año récord con todo el equipo de Everest Soluciones Financieras!',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 4).toISOString(),
      likes: 18,
      featured: true,
    },
    {
      id: 'seed-2',
      albumId: 'album-envivo',
      type: 'photo',
      imageUrl: '/src/assets/images/everest_team_selfie_1796452778084.jpg',
      author: 'Diego Herrera y Equipo Comercial',
      message: 'Selfie oficial desde la recepción. ¡Evaristo nos trajo suerte esta noche!',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 9).toISOString(),
      likes: 24,
    },
    {
      id: 'seed-3',
      albumId: 'album-envivo',
      type: 'photo',
      imageUrl: '/src/assets/images/everest_cocktail_lounge_1796452779938.jpg',
      author: 'Valeria Paredes',
      message: 'Qué vista y qué energía en la terraza. ¡Gracias Everest por esta celebración!',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 15).toISOString(),
      likes: 14,
    },
    {
      id: 'seed-4',
      albumId: 'album-cumbre',
      type: 'photo',
      imageUrl: '/src/assets/images/everest_keynote_stage_1796452777716.jpg',
      author: 'Producción Everest',
      message: 'Plenario anual de liderazgo y estrategia financiera 2026.',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 28).toISOString(),
      likes: 31,
    },
    {
      id: 'seed-5',
      albumId: 'album-cumbre',
      type: 'photo',
      imageUrl: '/src/assets/images/everest_awards_moment_1796452779251.jpg',
      author: 'Dirección General',
      message: 'Entrega de reconocimientos a la excelencia y trayectoria Everest.',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 35).toISOString(),
      likes: 27,
    },
    {
      id: 'seed-msg-1',
      albumId: 'album-envivo',
      type: 'message',
      author: 'Andrés Morales · Sucursal Norte',
      message: '¡Orgullosos de formar parte de la familia Everest! Vamos por una nueva cumbre en 2027 🏔️',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 2).toISOString(),
      likes: 11,
    },
    {
      id: 'seed-msg-2',
      albumId: 'album-envivo',
      type: 'message',
      author: 'Paola & Fernanda · Finanzas',
      message: '¡Un saludo gigante para toda la mesa 7 y para nuestro anfitrión Evaristo! 🥂✨',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 5).toISOString(),
      likes: 15,
    },
    {
      id: 'seed-msg-3',
      albumId: 'album-envivo',
      type: 'message',
      author: 'Martín Quiroga · Mesa 2',
      message: '¡Qué noche increíble! Aplauso enorme para todos los premiados de hoy 👏🔥',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 8).toISOString(),
      likes: 9,
    },
    {
      id: 'seed-aliados-1',
      albumId: 'album-aliados',
      type: 'photo',
      imageUrl: '/assets/aistudio/descarga__2__4357d661.jpeg',
      author: 'Evaristo · Anfitrión Everest',
      message: '¡Escaneá el QR y mandá tus fotos y saludos en vivo a la pantalla gigante!',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 11).toISOString(),
      likes: 42,
    },
  ];

  return {
    albums,
    items,
    settings: { ...DEFAULT_PROJECTION_SETTINGS },
    reactionCount: 48,
  };
}

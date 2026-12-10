import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  ImagePlus,
  Lock,
  Maximize2,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  Album,
  AlbumKind,
  AmbientEffect,
  BackgroundTheme,
  CommentBubbleSize,
  CommentLayoutMode,
  EventState,
  LiveReaction,
  MediaItem,
  ModerationStatus,
  ProjectionSettings,
  RhythmMode,
  TransitionStyle,
} from '../types/event';
import type { NavigateSignal } from '../hooks/useEventRealtime';
import {
  computeEventStats,
  formatRelativeTimeEs,
} from '../utils/projectionLogic';
import { compressImageFile } from '../utils/imageCompress';
import { ProjectionStage } from './ProjectionStage';

interface ControlDashboardProps {
  state: EventState;
  reactions: LiveReaction[];
  navigateSignal: NavigateSignal;
  guestUrl: string;
  onOpenFullscreenProjection: () => void;
  onLockOrganizer?: () => void;
  onUpdateSettings: (patch: Partial<ProjectionSettings>) => Promise<void>;
  onUploadVideoFile: (file: File, kind?: 'background' | 'clip') => Promise<string>;
  onModerateItem: (id: string, status: ModerationStatus) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onSubmitItem: (payload: {
    author: string;
    message: string;
    imageDataUrl?: string;
    videoUrl?: string;
    albumId: string;
    forceApprove?: boolean;
  }) => Promise<MediaItem>;
  onCreateAlbum: (name: string, description: string, kind: AlbumKind) => Promise<Album>;
  onDeleteAlbum: (id: string) => Promise<void>;
  onSendReaction: (emoji: string, author?: string) => Promise<void>;
  onNavigateProjection: (direction: 'next' | 'prev') => Promise<void>;
}

type GalleryFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'messages';

const RHYTHM_OPTIONS: { value: RhythmMode; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'latest', label: 'Última' },
  { value: 'recent5', label: 'Últimas 5' },
  { value: 'collage', label: 'Collage' },
];

const TRANSITION_OPTIONS: { value: TransitionStyle; label: string }[] = [
  { value: 'fade', label: 'Fundido' },
  { value: 'slide', label: 'Deslizar' },
  { value: 'zoom', label: 'Zoom vivo' },
  { value: 'carousel', label: 'Carrusel 3D' },
  { value: 'polaroid', label: 'Polaroid' },
  { value: 'flip', label: 'Giro 3D' },
];

const BACKGROUND_OPTIONS: { value: BackgroundTheme; label: string; swatch: string }[] = [
  { value: 'cumbre', label: 'Cumbre Everest', swatch: 'bg-[#0A1628]' },
  { value: 'gala', label: 'Gala Dorada', swatch: 'bg-[#1C160C]' },
  { value: 'nieve', label: 'Nieve Alpina', swatch: 'bg-[#F5F7FA]' },
  { value: 'aura', label: 'Aura de Foto', swatch: 'bg-[#172842]' },
  { value: 'video', label: 'Video de fondo', swatch: 'bg-gradient-to-br from-[#EAB308] to-[#1E3A6D]' },
];

const AMBIENT_EFFECT_OPTIONS: { value: AmbientEffect; label: string }[] = [
  { value: 'snow', label: 'Nieve Everest' },
  { value: 'goldSparkles', label: 'Destellos dorados' },
  { value: 'aurora', label: 'Aurora alpina' },
  { value: 'confetti', label: 'Confeti gala' },
  { value: 'none', label: 'Sin efecto' },
];

const COLLAGE_COUNTS = [1, 2, 3, 4, 5, 6] as const;

const COMMENT_LAYOUT_OPTIONS: {
  value: CommentLayoutMode;
  label: string;
  desc: string;
}[] = [
  {
    value: 'floating',
    label: 'Burbujas flotantes',
    desc: 'Fotos a pantalla completa con comentarios flotando en 3D',
  },
  {
    value: 'sidebar',
    label: 'Columna 1/4 3D',
    desc: '3/4 fotos a la izquierda y 1/4 chat 3D a la derecha',
  },
  {
    value: 'ribbon',
    label: 'Cinta inferior',
    desc: 'Estilo clásico con marquesina deslizante abajo',
  },
];

const COMMENT_BUBBLE_SIZES: { value: CommentBubbleSize; label: string }[] = [
  { value: 'sm', label: 'Chico' },
  { value: 'md', label: 'Mediano' },
  { value: 'lg', label: 'Grande' },
  { value: 'xl', label: 'Extra' },
];

const QUICK_REACTIONS = ['👏', '🔥', '❤️', '🎉', '🏔️', '🥂'];

export function ControlDashboard({
  state,
  reactions,
  navigateSignal,
  guestUrl,
  onOpenFullscreenProjection,
  onLockOrganizer,
  onUpdateSettings,
  onUploadVideoFile,
  onModerateItem,
  onDeleteItem,
  onSubmitItem,
  onCreateAlbum,
  onDeleteAlbum,
  onSendReaction,
  onNavigateProjection,
}: ControlDashboardProps) {
  const { albums, items, settings, connectedClients, reactionCount } = state;
  const stats = useMemo(() => computeEventStats(items, albums), [items, albums]);

  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [albumFilter, setAlbumFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Event identity draft state
  const [eventNameDraft, setEventNameDraft] = useState(settings.eventName);
  const [eventSubtitleDraft, setEventSubtitleDraft] = useState(settings.eventSubtitle);
  const [titleSavedNotice, setTitleSavedNotice] = useState(false);

  // Background video state
  const [bgVideoUrlDraft, setBgVideoUrlDraft] = useState(settings.backgroundVideoUrl || '');
  const [bgVideoUploading, setBgVideoUploading] = useState(false);
  const [bgVideoMessage, setBgVideoMessage] = useState<string | null>(null);
  const bgVideoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEventNameDraft(settings.eventName);
    setEventSubtitleDraft(settings.eventSubtitle);
    setBgVideoUrlDraft(settings.backgroundVideoUrl || '');
  }, [settings.eventName, settings.eventSubtitle, settings.backgroundVideoUrl]);

  // New album inline drawer
  const [showAlbumForm, setShowAlbumForm] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumKind, setNewAlbumKind] = useState<AlbumKind>('curated');
  const [albumError, setAlbumError] = useState<string | null>(null);

  // Organizer quick upload drawer
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadAuthor, setUploadAuthor] = useState('Producción Everest');
  const [uploadMessage, setUploadMessage] = useState('');
  const [uploadAlbumId, setUploadAlbumId] = useState(albums[0]?.id || 'album-envivo');
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploadVideoFile, setUploadVideoFile] = useState<File | null>(null);
  const [uploadVideoPreviewUrl, setUploadVideoPreviewUrl] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'pending' && item.status !== 'pending') return false;
      if (filter === 'approved' && item.status !== 'approved') return false;
      if (filter === 'rejected' && item.status !== 'rejected') return false;
      if (filter === 'messages' && item.type !== 'message') return false;
      if (albumFilter !== 'all' && item.albumId !== albumFilter) return false;
      if (q) {
        const hay = `${item.author} ${item.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filter, albumFilter, searchQuery]);

  const albumNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of albums) map[a.id] = a.name;
    return map;
  }, [albums]);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventNameDraft.trim()) return;
    await onUpdateSettings({
      eventName: eventNameDraft.trim(),
      eventSubtitle: eventSubtitleDraft.trim(),
    });
    setTitleSavedNotice(true);
    window.setTimeout(() => setTitleSavedNotice(false), 2200);
  };

  const handleApplyBgVideoUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setBgVideoMessage(null);
    const trimmed = bgVideoUrlDraft.trim();
    if (!trimmed) {
      setBgVideoMessage('Pegá un link MP4/WebM o YouTube, o subí un archivo MP4.');
      return;
    }
    await onUpdateSettings({
      background: 'video',
      backgroundVideoUrl: trimmed,
    });
    setBgVideoMessage('Video de fondo activado en la proyección.');
  };

  const handleUploadBgVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBgVideoMessage(null);
    setBgVideoUploading(true);
    try {
      const videoUrl = await onUploadVideoFile(file, 'background');
      setBgVideoUrlDraft(videoUrl);
      await onUpdateSettings({
        background: 'video',
        backgroundVideoUrl: videoUrl,
      });
      setBgVideoMessage('Video MP4 subido y proyectado como fondo.');
    } catch (err) {
      setBgVideoMessage(err instanceof Error ? err.message : 'No se pudo subir el video.');
    } finally {
      setBgVideoUploading(false);
      if (bgVideoInputRef.current) bgVideoInputRef.current.value = '';
    }
  };

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlbumError(null);
    if (!newAlbumName.trim()) {
      setAlbumError('Escribí un nombre para el nuevo álbum.');
      return;
    }
    try {
      const created = await onCreateAlbum(newAlbumName.trim(), '', newAlbumKind);
      setNewAlbumName('');
      setShowAlbumForm(false);
      await onUpdateSettings({ activeAlbumId: created.id });
    } catch (err) {
      setAlbumError(err instanceof Error ? err.message : 'Error al crear álbum.');
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (file.type.startsWith('video/')) {
      setUploadPreview(null);
      setUploadVideoFile(file);
      setUploadVideoPreviewUrl(URL.createObjectURL(file));
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setUploadVideoFile(null);
      setUploadVideoPreviewUrl(null);
      setUploadPreview(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No se pudo procesar el archivo.');
    }
  };

  const handleOrganizerUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!uploadPreview && !uploadVideoFile && !uploadMessage.trim()) {
      setUploadError('Seleccioná una foto, un video o escribí un mensaje.');
      return;
    }
    setUploadBusy(true);
    try {
      let uploadedVideoUrl: string | undefined;
      if (uploadVideoFile) {
        uploadedVideoUrl = await onUploadVideoFile(uploadVideoFile, 'clip');
      }
      await onSubmitItem({
        author: uploadAuthor.trim() || 'Everest Oficial',
        message: uploadMessage.trim(),
        imageDataUrl: uploadPreview || undefined,
        videoUrl: uploadedVideoUrl,
        albumId: uploadAlbumId || albums[0]?.id || 'album-envivo',
        forceApprove: true,
      });
      setUploadMessage('');
      setUploadPreview(null);
      setUploadVideoFile(null);
      setUploadVideoPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowUploadForm(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No se pudo publicar.');
    } finally {
      setUploadBusy(false);
    }
  };

  const statusLabel: Record<ModerationStatus, { text: string; color: string }> = {
    approved: { text: 'En vivo', color: 'text-emerald-400' },
    pending: { text: 'Pendiente', color: 'text-amber-400' },
    rejected: { text: 'Rechazada', color: 'text-rose-400' },
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Top KPI Summary Strip (Full-Width Row, Clean Tabular Numerals, Zero Pills) */}
      <section
        aria-label="Resumen del evento en vivo"
        className="mb-6 grid grid-cols-2 gap-4 border-b border-white/10 pb-6 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-white/10 bg-[#0B172A] px-5 py-4">
          <p className="text-xs font-medium text-slate-400">Aprobadas en pantalla</p>
          <p className="font-mono-tabular mt-1 text-2xl font-semibold text-white">
            {stats.approved}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats.photos} fotos · {stats.videos} videos · {stats.messages} mensajes
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0B172A] px-5 py-4">
          <p className="text-xs font-medium text-slate-400">Cola de moderación</p>
          <p
            className={`font-mono-tabular mt-1 text-2xl font-semibold ${
              stats.pending > 0 ? 'text-[#EAB308]' : 'text-white'
            }`}
          >
            {stats.pending}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Modo {settings.moderationMode === 'auto' ? 'automático' : 'manual'}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0B172A] px-5 py-4">
          <p className="text-xs font-medium text-slate-400">Reacciones recibidas</p>
          <p className="font-mono-tabular mt-1 text-2xl font-semibold text-white">
            {reactionCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Flotando en tiempo real</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0B172A] px-5 py-4">
          <p className="text-xs font-medium text-slate-400">Dispositivos conectados</p>
          <p className="font-mono-tabular mt-1 text-2xl font-semibold text-white">
            {connectedClients}
          </p>
          <p className="mt-1 text-xs text-slate-400">Sincronización instantánea</p>
        </div>
      </section>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12 items-start">
        {/* Left Column: Live Broadcast Monitor + Moderation Gallery */}
        <div className="space-y-8 xl:col-span-8">
          {/* Live Projection Mini-Monitor */}
          <section
            aria-label="Monitor de proyección en vivo"
            className="rounded-2xl border border-white/10 bg-[#0B172A] p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Monitor de Proyección en Vivo
                </h2>
                <p className="text-xs text-slate-400">
                  Vista sincronizada en tiempo real con la pantalla principal del salón.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onLockOrganizer && (
                  <button
                    type="button"
                    onClick={onLockOrganizer}
                    aria-label="Bloquear panel con código"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#10203A] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#172C4D] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#F3C63F]" />
                    Bloquear
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenFullscreenProjection}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#EAB308] px-4 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Abrir pantalla completa
                </button>
              </div>
            </div>

            <ProjectionStage
              items={items}
              albums={albums}
              settings={settings}
              reactions={reactions}
              navigateSignal={navigateSignal}
              guestUrl={guestUrl}
              compact
            />

            {/* Remote Playback & Quick Reaction Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateProjection('prev')}
                  aria-label="Diapositiva anterior en pantalla"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#10203A] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#172C4D] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ isPaused: !settings.isPaused })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#10203A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172C4D] transition-colors cursor-pointer"
                >
                  {settings.isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5 text-[#EAB308]" />
                      Reanudar
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5 text-[#EAB308]" />
                      Pausar
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateProjection('next')}
                  aria-label="Siguiente diapositiva en pantalla"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#10203A] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#172C4D] transition-colors cursor-pointer"
                >
                  Siguiente
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                {settings.spotlightItemId && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ spotlightItemId: null })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#EAB308]/15 px-3 py-2 text-xs font-medium text-[#F3C63F] hover:bg-[#EAB308]/25 transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    Soltar fijada
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="mr-1 text-xs text-slate-400">Lanzar reacción:</span>
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSendReaction(emoji, 'Everest')}
                    aria-label={`Enviar reacción ${emoji} a la pantalla`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#10203A] text-sm hover:border-[#EAB308]/50 hover:bg-[#172C4D] transition-colors cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Moderation & Shared Media Gallery */}
          <section
            aria-label="Moderación y galería del evento"
            className="rounded-2xl border border-white/10 bg-[#0B172A] p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Moderación y Galería
                </h2>
                <p className="text-xs text-slate-400">
                  Aprobá, rechazá o fijá cualquier foto o mensaje directamente en la pantalla.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadForm((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#EAB308]/40 bg-[#EAB308]/10 px-3.5 py-2 text-xs font-semibold text-[#F3C63F] hover:bg-[#EAB308]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {showUploadForm ? 'Cerrar carga' : 'Cargar foto institucional'}
              </button>
            </div>

            {/* Organizer Direct Upload Drawer */}
            {showUploadForm && (
              <form
                onSubmit={handleOrganizerUpload}
                className="mt-4 space-y-4 rounded-xl border border-white/10 bg-[#081222] p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="org-author"
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Autor o crédito
                    </label>
                    <input
                      id="org-author"
                      type="text"
                      value={uploadAuthor}
                      onChange={(e) => setUploadAuthor(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0F1E36] px-3 py-2 text-sm text-white focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="org-album"
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Álbum destino
                    </label>
                    <select
                      id="org-album"
                      value={uploadAlbumId}
                      onChange={(e) => setUploadAlbumId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0F1E36] px-3 py-2 text-sm text-white focus:border-[#EAB308] focus:outline-none"
                    >
                      {albums.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="org-message"
                    className="mb-1 block text-xs font-medium text-slate-300"
                  >
                    Texto o epígrafe
                  </label>
                  <input
                    id="org-message"
                    type="text"
                    value={uploadMessage}
                    onChange={(e) => setUploadMessage(e.target.value)}
                    placeholder="Ej.: Bienvenidos a la Gala Anual Everest 2026"
                    className="w-full rounded-lg border border-white/10 bg-[#0F1E36] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/mp4,video/webm,video/quicktime"
                      onChange={handleFilePick}
                      className="text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#172C4D] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#213B66]"
                    />
                    {uploadPreview && (
                      <img
                        src={uploadPreview}
                        alt="Vista previa de carga"
                        className="h-10 w-10 rounded-lg object-cover border border-white/15"
                      />
                    )}
                    {uploadVideoPreviewUrl && (
                      <video
                        src={uploadVideoPreviewUrl}
                        muted
                        className="h-10 w-10 rounded-lg object-cover border border-white/15"
                      />
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={uploadBusy}
                    className="rounded-lg bg-[#EAB308] px-4 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {uploadBusy ? 'Publicando…' : 'Publicar en álbum'}
                  </button>
                </div>
                {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
              </form>
            )}

            {/* Filter & Search Bar */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-white/10 py-3">
              <div
                role="tablist"
                aria-label="Filtrar publicaciones por estado"
                className="flex flex-wrap items-center gap-1 rounded-lg bg-[#081222] p-1"
              >
                {(
                  [
                    { id: 'all', label: `Todas (${stats.total})` },
                    { id: 'pending', label: `Pendientes (${stats.pending})` },
                    { id: 'approved', label: `Aprobadas (${stats.approved})` },
                    { id: 'rejected', label: `Rechazadas (${stats.rejected})` },
                    { id: 'messages', label: `Mensajes (${stats.messages})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.id}
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === tab.id
                        ? 'bg-[#172C4D] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrar por álbum"
                  value={albumFilter}
                  onChange={(e) => setAlbumFilter(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#081222] px-3 py-1.5 text-xs text-slate-200 focus:border-[#EAB308] focus:outline-none"
                >
                  <option value="all">Todos los álbumes</option>
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar autor o texto"
                    aria-label="Buscar publicaciones"
                    className="w-44 rounded-lg border border-white/10 bg-[#081222] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Gallery Grid */}
            {filteredItems.length === 0 ? (
              <div className="py-14 text-center">
                <p className="text-sm font-medium text-slate-300">
                  No hay publicaciones en este filtro.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Cambiá de filtro o invitá a los asistentes a escanear el QR.
                </p>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredItems.map((item) => {
                  const isSpotlight = settings.spotlightItemId === item.id;
                  const metaStatus = statusLabel[item.status];
                  return (
                    <article
                      key={item.id}
                      className={`flex flex-col overflow-hidden rounded-xl border transition-colors ${
                        isSpotlight
                          ? 'border-[#EAB308] bg-[#10203A]'
                          : 'border-white/10 bg-[#081222]'
                      }`}
                    >
                      {item.type === 'video' && item.videoUrl ? (
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                          <video
                            src={item.videoUrl}
                            muted
                            loop
                            autoPlay
                            playsInline
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : item.type === 'photo' && item.imageUrl ? (
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                          <img
                            src={item.imageUrl}
                            alt={item.message || `Foto de ${item.author}`}
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ) : (
                        <div className="flex aspect-[4/3] w-full flex-col justify-center bg-gradient-to-br from-[#0F2344] to-[#091426] p-5">
                          <p className="font-serif-display line-clamp-4 text-base leading-snug text-slate-100">
                            “{item.message}”
                          </p>
                        </div>
                      )}

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-white">
                              {item.author}
                            </span>
                            <span className={`shrink-0 font-medium ${metaStatus.color}`}>
                              {metaStatus.text}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {albumNameMap[item.albumId] || 'Álbum'} ·{' '}
                            <span className="font-mono-tabular">
                              {formatRelativeTimeEs(item.createdAt)}
                            </span>
                            {item.guestTier === 'premium' ? (
                              <span className="ml-1.5 font-semibold text-[#F3C63F]">
                                · Premium
                              </span>
                            ) : item.hideAuthorOnScreen || item.guestTier === 'normal' ? (
                              <span className="ml-1.5 text-slate-400">
                                · Normal (nombre oculto en pantalla)
                              </span>
                            ) : null}
                          </p>
                          {item.type === 'photo' && item.message && (
                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-300">
                              {item.message}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                          {item.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => onModerateItem(item.id, 'approved')}
                              aria-label={`Aprobar publicación de ${item.author}`}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600/20 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/35 transition-colors cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Aprobar
                            </button>
                          )}
                          {item.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => onModerateItem(item.id, 'rejected')}
                              aria-label={`Ocultar publicación de ${item.author}`}
                              className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              Ocultar
                            </button>
                          )}
                          {item.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSettings({
                                  spotlightItemId: isSpotlight ? null : item.id,
                                })
                              }
                              aria-label={
                                isSpotlight
                                  ? `Soltar foto fijada de ${item.author}`
                                  : `Fijar en pantalla publicación de ${item.author}`
                              }
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                isSpotlight
                                  ? 'bg-[#EAB308] text-[#071224]'
                                  : 'bg-[#EAB308]/15 text-[#F3C63F] hover:bg-[#EAB308]/25'
                              }`}
                            >
                              <Pin className="h-3.5 w-3.5" />
                              {isSpotlight ? 'Fijada' : 'Proyectar'}
                            </button>
                          )}
                          <div className="ml-auto flex items-center gap-1">
                            {(item.imageUrl || item.videoUrl) && (
                              <a
                                href={item.videoUrl || item.imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={`everest-${item.id}.${item.type === 'video' ? 'mp4' : 'jpg'}`}
                                aria-label={`Descargar archivo de ${item.author}`}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label={`Eliminar publicación de ${item.author}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Live Projection Controls & Configuration Rail */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Moderation Mode */}
          <section className="rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <h3 className="text-sm font-semibold text-white">Moderación</h3>
            <p className="mt-1 text-xs text-slate-400">
              Definí si las fotos de los invitados aparecen al instante o esperan aprobación.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-[#081222] p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ moderationMode: 'auto' })}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  settings.moderationMode === 'auto'
                    ? 'bg-[#EAB308] text-[#071224] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Automática
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ moderationMode: 'manual' })}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  settings.moderationMode === 'manual'
                    ? 'bg-[#EAB308] text-[#071224] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Manual
              </button>
            </div>
          </section>

          {/* Active Album Switcher */}
          <section className="rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Álbum en Pantalla</h3>
              <button
                type="button"
                onClick={() => setShowAlbumForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#F3C63F] hover:text-[#FEF08A] cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Nuevo álbum
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Alterná en vivo entre fotos del evento, galerías curadas o sponsors.
            </p>

            {showAlbumForm && (
              <form
                onSubmit={handleCreateAlbum}
                className="mt-3 space-y-2.5 rounded-xl border border-white/10 bg-[#081222] p-3"
              >
                <input
                  type="text"
                  value={newAlbumName}
                  onChange={(e) => setNewAlbumName(e.target.value)}
                  placeholder="Nombre del álbum (ej.: Sponsors)"
                  aria-label="Nombre del nuevo álbum"
                  className="w-full rounded-lg border border-white/10 bg-[#0F1E36] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label="Tipo de álbum"
                    value={newAlbumKind}
                    onChange={(e) => setNewAlbumKind(e.target.value as AlbumKind)}
                    className="rounded-lg border border-white/10 bg-[#0F1E36] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="live">En vivo</option>
                    <option value="curated">Curado</option>
                    <option value="sponsors">Sponsors</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#EAB308] px-3 py-1.5 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] cursor-pointer"
                  >
                    Crear
                  </button>
                </div>
                {albumError && <p className="text-xs text-rose-400">{albumError}</p>}
              </form>
            )}

            <div className="mt-3 space-y-1.5">
              <button
                type="button"
                onClick={() => onUpdateSettings({ activeAlbumId: 'all' })}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                  settings.activeAlbumId === 'all'
                    ? 'border-[#EAB308] bg-[#132645] text-white font-semibold'
                    : 'border-white/5 bg-[#081222] text-slate-300 hover:border-white/15'
                }`}
              >
                <span>Todos los álbumes</span>
                <span className="font-mono-tabular text-slate-400">{stats.approved}</span>
              </button>

              {albums.map((album) => {
                const isActive = settings.activeAlbumId === album.id;
                return (
                  <div
                    key={album.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                      isActive
                        ? 'border-[#EAB308] bg-[#132645] text-white'
                        : 'border-white/5 bg-[#081222] text-slate-300 hover:border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ activeAlbumId: album.id })}
                      className="flex flex-1 items-center justify-between gap-2 text-left text-xs cursor-pointer min-w-0"
                    >
                      <span className={`truncate ${isActive ? 'font-semibold' : ''}`}>
                        {album.name}
                      </span>
                      <span className="font-mono-tabular shrink-0 text-slate-400">
                        {stats.byAlbum[album.id] || 0}
                      </span>
                    </button>
                    {album.id !== 'album-envivo' && (
                      <button
                        type="button"
                        onClick={() => onDeleteAlbum(album.id)}
                        aria-label={`Eliminar álbum ${album.name}`}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Format Orientation, Rhythm, Collage Count, Transitions & Background Video */}
          <section className="space-y-5 rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <div>
              <h3 className="text-sm font-semibold text-white">Formato de Fotos y Videos</h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Vertical es ideal para fotos y videos grabados con celular.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg bg-[#081222] p-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ mediaOrientation: 'vertical' })}
                  className={`rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.mediaOrientation === 'vertical'
                      ? 'bg-[#EAB308] text-[#071224] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Vertical (9:16)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ mediaOrientation: 'horizontal' })}
                  className={`rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.mediaOrientation === 'horizontal'
                      ? 'bg-[#EAB308] text-[#071224] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Horizontal (16:9)
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">Ritmo y Composición</h3>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {RHYTHM_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ rhythm: opt.value })}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      settings.rhythm === opt.value
                        ? 'border-[#EAB308] bg-[#EAB308]/15 text-[#F3C63F]'
                        : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Fotos por pantalla (Collage)</span>
                <span className="font-mono-tabular text-[#F3C63F]">
                  {settings.collageCount} {settings.collageCount === 1 ? 'foto' : 'fotos'}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-6 gap-1.5">
                {COLLAGE_COUNTS.map((count) => {
                  const active = settings.rhythm === 'collage' && settings.collageCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      aria-label={`Mostrar ${count} por pantalla en collage`}
                      onClick={() =>
                        onUpdateSettings({ rhythm: 'collage', collageCount: count })
                      }
                      className={`font-mono-tabular rounded-lg border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#EAB308] bg-[#EAB308] text-[#071224]'
                          : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="interval-range" className="font-semibold text-white">
                  Velocidad de cambio
                </label>
                <span className="font-mono-tabular text-[#F3C63F]">
                  {settings.intervalSeconds} s
                </span>
              </div>
              <input
                id="interval-range"
                type="range"
                min={3}
                max={20}
                step={1}
                value={settings.intervalSeconds}
                onChange={(e) =>
                  onUpdateSettings({ intervalSeconds: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[#EAB308] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-white">Animación de Transición</h4>
                <button
                  type="button"
                  onClick={() => onNavigateProjection('next')}
                  aria-label="Probar animación actual"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F3C63F] hover:text-[#FEF08A] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Probar efecto
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {TRANSITION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ transition: opt.value })}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      settings.transition === opt.value
                        ? 'border-[#EAB308] bg-[#EAB308]/15 text-[#F3C63F]'
                        : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-white">Efecto Atmosférico Everest</h4>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {AMBIENT_EFFECT_OPTIONS.map((eff) => (
                  <button
                    key={eff.value}
                    type="button"
                    onClick={() => onUpdateSettings({ ambientEffect: eff.value })}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      settings.ambientEffect === eff.value
                        ? 'border-[#EAB308] bg-[#EAB308]/15 text-[#F3C63F]'
                        : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {eff.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-white">Fondo de Pantalla</h4>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {BACKGROUND_OPTIONS.map((bg) => (
                  <button
                    key={bg.value}
                    type="button"
                    onClick={() => onUpdateSettings({ background: bg.value })}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                      settings.background === bg.value
                        ? 'border-[#EAB308] bg-[#132645] text-white'
                        : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 shrink-0 rounded border border-white/20 ${bg.swatch}`}
                    />
                    <span className="truncate">{bg.label}</span>
                  </button>
                ))}
              </div>

              {/* Background Video MP4 Upload or Direct/YouTube Link */}
              <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-[#081222] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Video className="h-3.5 w-3.5 text-[#EAB308]" />
                    Video de fondo (MP4 o Link)
                  </span>
                  {settings.backgroundVideoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setBgVideoUrlDraft('');
                        setBgVideoMessage(null);
                        onUpdateSettings({ background: 'cumbre', backgroundVideoUrl: '' });
                      }}
                      className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      Quitar
                    </button>
                  )}
                </div>

                <form onSubmit={handleApplyBgVideoUrl} className="flex gap-1.5">
                  <input
                    type="url"
                    value={bgVideoUrlDraft}
                    onChange={(e) => setBgVideoUrlDraft(e.target.value)}
                    placeholder="https://…/fondo.mp4 o link de YouTube"
                    aria-label="Enlace de video de fondo"
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0F1E36] px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#EAB308] px-3 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Aplicar
                  </button>
                </form>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="bg-video-upload-input"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#10203A] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#172C4D] transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#F3C63F]" />
                    {bgVideoUploading ? 'Subiendo MP4…' : 'Subir archivo MP4 / WebM'}
                    <input
                      id="bg-video-upload-input"
                      ref={bgVideoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/ogg"
                      onChange={handleUploadBgVideo}
                      className="sr-only"
                    />
                  </label>
                </div>

                {settings.background === 'video' && settings.backgroundVideoUrl && (
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor="bg-dim-range" className="text-slate-400">
                        Oscurecimiento para legibilidad
                      </label>
                      <span className="font-mono-tabular text-[#F3C63F]">
                        {Math.round((settings.backgroundVideoDim ?? 0.45) * 100)}%
                      </span>
                    </div>
                    <input
                      id="bg-dim-range"
                      type="range"
                      min={15}
                      max={85}
                      step={5}
                      value={Math.round((settings.backgroundVideoDim ?? 0.45) * 100)}
                      onChange={(e) =>
                        onUpdateSettings({ backgroundVideoDim: Number(e.target.value) / 100 })
                      }
                      className="mt-1.5 w-full accent-[#EAB308] cursor-pointer"
                    />
                  </div>
                )}

                {bgVideoMessage && (
                  <p className="text-[11px] text-emerald-300">{bgVideoMessage}</p>
                )}
              </div>
            </div>
          </section>

          {/* Comment Display Layout & Bubble Size */}
          <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Comentarios en Pantalla
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Elegí cómo se muestran los saludos y mensajes de tus invitados.
              </p>
              <div className="mt-3 space-y-1.5">
                {COMMENT_LAYOUT_OPTIONS.map((opt) => {
                  const active = (settings.commentLayout || 'sidebar') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          commentLayout: opt.value,
                          showMessageRibbon: true,
                        })
                      }
                      className={`flex w-full flex-col rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#EAB308] bg-[#EAB308]/15 text-white'
                          : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <span
                        className={`text-xs font-semibold ${
                          active ? 'text-[#F3C63F]' : 'text-white'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span className="mt-0.5 text-[11px] text-slate-400">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Tamaño de burbujas</span>
                <span className="text-[11px] text-slate-400">
                  Flotantes y columna 3D
                </span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {COMMENT_BUBBLE_SIZES.map((sz) => {
                  const active = (settings.commentBubbleSize || 'md') === sz.value;
                  return (
                    <button
                      key={sz.value}
                      type="button"
                      onClick={() => onUpdateSettings({ commentBubbleSize: sz.value })}
                      className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#EAB308] bg-[#EAB308] text-[#071224] font-semibold'
                          : 'border-white/10 bg-[#081222] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {sz.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Visual Overlays & Effects */}
          <section className="rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <h3 className="text-sm font-semibold text-white">Efectos y Elementos</h3>
            <div className="mt-3 divide-y divide-white/10">
              {(
                [
                  {
                    key: 'showThumbnailRain',
                    label: 'Lluvia de miniaturas',
                    desc: 'Fotos del álbum cayendo animadas de fondo',
                  },
                  {
                    key: 'showQrOverlay',
                    label: 'Código QR en pantalla',
                    desc: 'Invitados escanean directo desde el proyector',
                  },
                  {
                    key: 'showEvaristoHost',
                    label: 'Anfitrión Evaristo',
                    desc: 'Presencia de marca acompañando el QR',
                  },
                  {
                    key: 'showMessageRibbon',
                    label: 'Mostrar comentarios en vivo',
                    desc: 'Activa u oculta los mensajes en la proyección',
                  },
                ] as const
              ).map((toggle) => {
                const checked = settings[toggle.key];
                return (
                  <div
                    key={toggle.key}
                    className="flex items-center justify-between gap-4 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white">{toggle.label}</p>
                      <p className="text-[11px] text-slate-400">{toggle.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={toggle.label}
                      onClick={() => onUpdateSettings({ [toggle.key]: !checked })}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        checked ? 'bg-[#EAB308]' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                          checked ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Event Title Personalization */}
          <section className="rounded-2xl border border-white/10 bg-[#0B172A] p-5">
            <h3 className="text-sm font-semibold text-white">Identidad del Evento</h3>
            <form onSubmit={handleSaveIdentity} className="mt-3 space-y-3">
              <div>
                <label
                  htmlFor="event-name-input"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Título en proyección
                </label>
                <input
                  id="event-name-input"
                  type="text"
                  value={eventNameDraft}
                  onChange={(e) => setEventNameDraft(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#081222] px-3 py-2 text-xs text-white focus:border-[#EAB308] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="event-subtitle-input"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Subtítulo
                </label>
                <input
                  id="event-subtitle-input"
                  type="text"
                  value={eventSubtitleDraft}
                  onChange={(e) => setEventSubtitleDraft(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#081222] px-3 py-2 text-xs text-white focus:border-[#EAB308] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAB308]/40 bg-[#EAB308]/15 px-3.5 py-2 text-xs font-semibold text-[#F3C63F] hover:bg-[#EAB308]/25 transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Actualizar pantalla
                </button>
                {titleSavedNotice && (
                  <span className="text-xs text-emerald-400">Guardado en vivo</span>
                )}
              </div>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}

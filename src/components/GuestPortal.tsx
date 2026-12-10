import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Download,
  Heart,
  Image as ImageIcon,
  Images,
  MessageSquare,
  Send,
  Video,
  X,
} from 'lucide-react';
import type { Album, GuestTier, MediaItem, ProjectionSettings } from '../types/event';
import {
  formatRelativeTimeEs,
  readSavedGuestAuthor,
  resolveGuestAuthor,
  shouldDisplayAuthorOnScreen,
  validateGuestSubmission,
  writeSavedGuestAuthor,
} from '../utils/projectionLogic';
import { compressImageFile } from '../utils/imageCompress';

const EVARISTO_IMG = '/assets/aistudio/descarga__2__4357d661.jpeg';

interface GuestPortalProps {
  albums: Album[];
  items: MediaItem[];
  settings: ProjectionSettings;
  reactionCount: number;
  standalone?: boolean;
  tier?: GuestTier;
  onUploadVideoFile: (file: File, kind?: 'background' | 'clip') => Promise<string>;
  onSubmitItem: (payload: {
    author: string;
    message: string;
    imageDataUrl?: string;
    videoUrl?: string;
    albumId: string;
    guestTier?: GuestTier;
    hideAuthorOnScreen?: boolean;
  }) => Promise<MediaItem>;
  onSendReaction: (emoji: string, author?: string) => Promise<void>;
  onLikeItem: (id: string) => Promise<void>;
}

type GuestTab = 'subir' | 'album';
type UploadMode = 'media' | 'message';

const REACTION_BUTTONS = [
  { emoji: '👏', label: 'Aplausos' },
  { emoji: '🔥', label: 'Increíble' },
  { emoji: '❤️', label: 'Me encanta' },
  { emoji: '🎉', label: 'Fiesta' },
  { emoji: '🏔️', label: 'Everest' },
  { emoji: '🥂', label: 'Brindis' },
  { emoji: '⭐', label: 'Estrella' },
  { emoji: '🙌', label: 'Vamos' },
];

export function GuestPortal({
  albums,
  items,
  settings,
  reactionCount,
  standalone = false,
  tier = 'normal',
  onUploadVideoFile,
  onSubmitItem,
  onSendReaction,
  onLikeItem,
}: GuestPortalProps) {
  const isPremium = tier === 'premium';
  const [activeTab, setActiveTab] = useState<GuestTab>('subir');
  const [uploadMode, setUploadMode] = useState<UploadMode>('media');
  const effectiveUploadMode: UploadMode = isPremium ? uploadMode : 'media';
  const [author, setAuthor] = useState(() => readSavedGuestAuthor());
  const [message, setMessage] = useState('');
  const [albumId, setAlbumId] = useState(albums[0]?.id || 'album-envivo');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    author?: string;
    content?: string;
    albumId?: string;
  }>({});
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [successModal, setSuccessModal] = useState<{
    id: string;
    mediaLabel: 'foto' | 'video' | 'mensaje';
    approved: boolean;
  } | null>(null);

  const [lastSentReaction, setLastSentReaction] = useState<string | null>(null);
  const [galleryAlbumFilter, setGalleryAlbumFilter] = useState<string>('all');
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);

  useEffect(() => {
    if (!successModal) return;
    const timer = window.setTimeout(() => {
      setSuccessModal(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [successModal]);

  useEffect(() => {
    writeSavedGuestAuthor(author);
  }, [author]);

  const cameraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const approvedItems = useMemo(() => {
    return items
      .filter((i) => i.status === 'approved')
      .filter((i) =>
        galleryAlbumFilter === 'all' ? true : i.albumId === galleryAlbumFilter
      );
  }, [items, galleryAlbumFilter]);

  const recentPhotos = useMemo(() => {
    return items.filter((i) => i.status === 'approved' && i.type === 'photo' && i.imageUrl).slice(0, 4);
  }, [items]);

  const clearSelectedMedia = () => {
    setPhotoPreview(null);
    setVideoFile(null);
    setVideoPreviewUrl(null);
    if (cameraPhotoInputRef.current) cameraPhotoInputRef.current.value = '';
    if (cameraVideoInputRef.current) cameraVideoInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleSelectUploadMode = (mode: UploadMode) => {
    setUploadMode(mode);
    setFieldErrors((prev) => ({ ...prev, content: undefined }));
    setSubmitFeedback(null);
  };

  const handleMediaFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitFeedback(null);

    if (file.type.startsWith('video/')) {
      if (file.size > 55 * 1024 * 1024) {
        setSubmitFeedback({
          type: 'error',
          text: 'El video supera el máximo de 55 MB. Elegí un clip más corto.',
        });
        return;
      }
      setPhotoPreview(null);
      setVideoFile(file);
      setVideoPreviewUrl(URL.createObjectURL(file));
      setFieldErrors((prev) => ({ ...prev, content: undefined }));
      return;
    }

    try {
      const compressed = await compressImageFile(file);
      setVideoFile(null);
      setVideoPreviewUrl(null);
      setPhotoPreview(compressed);
      setFieldErrors((prev) => ({ ...prev, content: undefined }));
    } catch (err) {
      setSubmitFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cargar el archivo.',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitFeedback(null);

    const targetAlbumId = albumId || albums[0]?.id || 'album-envivo';
    const isMediaMode = effectiveUploadMode === 'media';
    const submittedMessage = isPremium ? message.trim() : '';

    // Mode-specific guard so "Foto / Video" prompts for media and "Solo Mensaje" prompts for text
    if (isMediaMode && !photoPreview && !videoFile) {
      const authorCheck = validateGuestSubmission({
        author,
        message: 'placeholder',
        hasPhoto: false,
        hasVideo: false,
        albumId: targetAlbumId,
        validAlbumIds: albums.map((a) => a.id),
      });
      setFieldErrors({
        author: authorCheck.errors.author,
        content: 'Tomá una foto, grabá un video o elegilo de tu galería para subirlo.',
      });
      return;
    }

    if (!isMediaMode && !submittedMessage) {
      const authorCheck = validateGuestSubmission({
        author,
        message: '',
        hasPhoto: false,
        hasVideo: false,
        albumId: targetAlbumId,
        validAlbumIds: albums.map((a) => a.id),
      });
      setFieldErrors({
        author: authorCheck.errors.author,
        content: 'Escribí un mensaje o saludo para proyectar en la pantalla.',
      });
      return;
    }

    const validation = validateGuestSubmission({
      author,
      message: submittedMessage,
      hasPhoto: isMediaMode && Boolean(photoPreview),
      hasVideo: isMediaMode && Boolean(videoFile),
      albumId: targetAlbumId,
      validAlbumIds: albums.map((a) => a.id),
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      let uploadedVideoUrl: string | undefined;
      if (isMediaMode && videoFile) {
        uploadedVideoUrl = await onUploadVideoFile(videoFile, 'clip');
      }

      const created = await onSubmitItem({
        author: resolveGuestAuthor(author),
        message: submittedMessage,
        imageDataUrl: isMediaMode && photoPreview ? photoPreview : undefined,
        videoUrl: uploadedVideoUrl,
        albumId: targetAlbumId,
        guestTier: tier,
        hideAuthorOnScreen: !isPremium,
      });

      setMessage('');
      clearSelectedMedia();

      const mediaLabel: 'foto' | 'video' | 'mensaje' =
        created.type === 'video'
          ? 'video'
          : created.type === 'photo'
          ? 'foto'
          : 'mensaje';

      setSuccessModal({
        id: created.id,
        mediaLabel,
        approved: created.status === 'approved',
      });
    } catch (err) {
      setSubmitFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ocurrió un error al enviar.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReactionClick = async (emoji: string) => {
    setLastSentReaction(emoji);
    await onSendReaction(emoji, isPremium ? author.trim() || undefined : undefined);
    window.setTimeout(() => {
      setLastSentReaction((curr) => (curr === emoji ? null : curr));
    }, 850);
  };

  return (
    <div
      data-testid="guest-native-shell"
      data-guest-tier={tier}
      className={`flex w-full max-w-full flex-col overflow-hidden bg-[#071120] text-slate-100 ${
        standalone ? 'h-[100dvh]' : 'h-[calc(100dvh-64px)]'
      }`}
    >
      {/* Compact Native Top App Bar (<= 56px, locked, zero shift) */}
      <div className="shrink-0 border-b border-white/10 bg-[#0A1628]/95 px-3 py-2 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-[#EAB308]/60 shadow">
              <img
                src={EVARISTO_IMG}
                alt="Evaristo anfitrión de Everest"
                className="h-full w-full object-cover object-top"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-serif-display truncate text-sm font-semibold leading-tight text-white sm:text-base">
                {settings.eventName}
              </h1>
              {isPremium ? (
                <p className="truncate text-[11px] font-medium text-[#F3C63F]">
                  Los de Oficina Perrones
                </p>
              ) : (
                <p className="truncate text-[11px] text-slate-400">
                  Portal en vivo · Everest
                </p>
              )}
            </div>
          </div>

          {/* 2-Tab Segmented Navigation (Subir / Álbum — Reactions live permanently at bottom) */}
          <nav
            aria-label="Secciones para invitados"
            className="flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-[#071120] p-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab('subir')}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'subir'
                  ? 'bg-[#EAB308] text-[#071224]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              <span>Subir</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('album')}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'album'
                  ? 'bg-[#EAB308] text-[#071224]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Álbum ({approvedItems.length})</span>
            </button>
          </nav>
        </div>
      </div>

      {/* Locked Native Vertical Scroll Body (zero horizontal drift, overscroll contained) */}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain px-3.5 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl">
          {/* TAB 1: UPLOAD STUDIO (Normal: Foto / Video only · Premium: Foto / Video + Solo Mensaje) */}
          {activeTab === 'subir' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <section
                aria-label={
                  isPremium
                    ? 'Subir foto, video o mensaje al evento'
                    : 'Subir foto o video al evento'
                }
                className="rounded-2xl border border-white/10 bg-[#0B172A] p-4 sm:p-6 lg:col-span-7"
              >
                {/* Mode Selector: Only Premium guests see "Solo Mensaje" alongside "Foto / Video" */}
                {isPremium ? (
                  <div
                    role="tablist"
                    aria-label="Elegí qué querés subir"
                    className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#071120] p-1.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveUploadMode === 'media'}
                      onClick={() => handleSelectUploadMode('media')}
                      className={`flex min-h-[46px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer sm:text-sm ${
                        effectiveUploadMode === 'media'
                          ? 'bg-[#EAB308] text-[#071224] shadow-sm'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Camera className="h-4 w-4 shrink-0" />
                      <span>Foto / Video</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveUploadMode === 'message'}
                      onClick={() => handleSelectUploadMode('message')}
                      className={`flex min-h-[46px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer sm:text-sm ${
                        effectiveUploadMode === 'message'
                          ? 'bg-[#EAB308] text-[#071224] shadow-sm'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <MessageSquare className="h-4 w-4 shrink-0" />
                      <span>Solo Mensaje</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EAB308]/25 bg-[#071120] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white sm:text-sm">
                      <Camera className="h-4 w-4 text-[#F3C63F]" />
                      <span>Subir Foto o Video</span>
                    </div>
                    <span className="text-[11px] font-medium text-[#F3C63F]">
                      Formato {settings.mediaOrientation === 'vertical' ? 'Vertical' : 'Horizontal'}
                    </span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
                  {/* Hidden native file inputs for Camera Photo, Camera Video, and Gallery */}
                  <input
                    id="guest-camera-photo-input"
                    ref={cameraPhotoInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleMediaFileChange}
                    className="sr-only"
                  />
                  <input
                    id="guest-camera-video-input"
                    ref={cameraVideoInputRef}
                    type="file"
                    accept="video/*"
                    capture="environment"
                    onChange={handleMediaFileChange}
                    className="sr-only"
                  />
                  <input
                    id="guest-photo-input"
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    onChange={handleMediaFileChange}
                    className="sr-only"
                  />

                  {/* MEDIA CAPTURE / PICKER ACTIONS (Only when Foto / Video is active) */}
                  {effectiveUploadMode === 'media' && (
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          Elegí cómo capturar o subir
                        </span>
                        {isPremium && (
                          <span className="text-[11px] text-[#F3C63F]">
                            Formato {settings.mediaOrientation === 'vertical' ? 'Vertical' : 'Horizontal'}
                          </span>
                        )}
                      </div>

                      {photoPreview || videoPreviewUrl ? (
                        <div className="relative overflow-hidden rounded-xl border border-white/15 bg-black">
                          {videoPreviewUrl ? (
                            <video
                              src={videoPreviewUrl}
                              controls
                              muted
                              playsInline
                              className="max-h-72 w-full object-contain"
                            />
                          ) : (
                            <img
                              src={photoPreview!}
                              alt="Vista previa de tu foto"
                              className="max-h-72 w-full object-contain"
                            />
                          )}
                          <button
                            type="button"
                            onClick={clearSelectedMedia}
                            aria-label="Quitar archivo seleccionado"
                            className="absolute right-2.5 top-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-black/80 text-white hover:bg-black cursor-pointer"
                          >
                            <X className="h-5 w-5" />
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <label
                            htmlFor="guest-camera-photo-input"
                            className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-[#EAB308]/45 bg-[#081222] px-2 py-3 text-center transition-colors hover:border-[#EAB308] hover:bg-[#0E1E38] active:scale-[0.98]"
                          >
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAB308]/15 text-[#F3C63F]">
                              <Camera className="h-5 w-5" />
                            </span>
                            <span className="text-xs font-semibold text-white">
                              Tomar foto
                            </span>
                          </label>

                          <label
                            htmlFor="guest-camera-video-input"
                            className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#081222] px-2 py-3 text-center transition-colors hover:border-[#EAB308]/60 hover:bg-[#0E1E38] active:scale-[0.98]"
                          >
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#F3C63F]">
                              <Video className="h-5 w-5" />
                            </span>
                            <span className="text-xs font-semibold text-white">
                              Grabar video
                            </span>
                          </label>

                          <label
                            htmlFor="guest-photo-input"
                            className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#081222] px-2 py-3 text-center transition-colors hover:border-[#EAB308]/60 hover:bg-[#0E1E38] active:scale-[0.98]"
                          >
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#F3C63F]">
                              <Images className="h-5 w-5" />
                            </span>
                            <span className="text-xs font-semibold text-white">
                              Galería
                            </span>
                          </label>
                        </div>
                      )}

                      {fieldErrors.content && (
                        <p role="alert" className="mt-2 text-xs text-rose-400">
                          {fieldErrors.content}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Guest Author Name (Optional, persisted in browser localStorage, 16px prevents zoom) */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="guest-author-input"
                        className="text-xs font-semibold text-slate-200"
                      >
                        Tu nombre o mesa (opcional)
                      </label>
                      {!isPremium && (
                        <span className="text-[11px] text-slate-400">
                          Solo registro interno
                        </span>
                      )}
                    </div>
                    <input
                      id="guest-author-input"
                      type="text"
                      maxLength={42}
                      autoComplete="name"
                      value={author}
                      onChange={(e) => {
                        setAuthor(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, author: undefined }));
                      }}
                      placeholder="Ej.: Mariana López · Mesa 3"
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#081222] px-3.5 py-2.5 text-[16px] leading-snug text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
                    />
                    {!isPremium && (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Se guarda solo como registro del evento y no se muestra en pantalla.
                      </p>
                    )}
                    {fieldErrors.author && (
                      <p role="alert" className="mt-1.5 text-xs text-rose-400">
                        {fieldErrors.author}
                      </p>
                    )}
                  </div>

                  {/* Message / Caption (Premium guests only — Normal guests upload photos/videos without dedications) */}
                  {isPremium && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label
                          htmlFor="guest-message-input"
                          className="text-xs font-semibold text-slate-200"
                        >
                          {effectiveUploadMode === 'message'
                            ? 'Tu mensaje o saludo para la pantalla *'
                            : 'Comentario o dedicatoria (opcional)'}
                        </label>
                        <span className="font-mono-tabular text-[11px] text-slate-400">
                          {message.length}/220
                        </span>
                      </div>
                      <textarea
                        id="guest-message-input"
                        rows={effectiveUploadMode === 'message' ? 4 : 2}
                        maxLength={220}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, content: undefined }));
                        }}
                        placeholder={
                          effectiveUploadMode === 'message'
                            ? 'Escribí un saludo, brindis o dedicatoria para que aparezca en vivo…'
                            : 'Sumá un texto corto para acompañar tu foto o video…'
                        }
                        className="w-full rounded-xl border border-white/15 bg-[#081222] px-3.5 py-2.5 text-[16px] leading-snug text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
                      />
                      {effectiveUploadMode === 'message' && fieldErrors.content && (
                        <p role="alert" className="mt-1.5 text-xs text-rose-400">
                          {fieldErrors.content}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Album Selector (16px font-size prevents iOS Safari zoom!) */}
                  {albums.length > 1 && (
                    <div>
                      <label
                        htmlFor="guest-album-select"
                        className="mb-1.5 block text-xs font-semibold text-slate-200"
                      >
                        Álbum del evento
                      </label>
                      <select
                        id="guest-album-select"
                        value={albumId}
                        onChange={(e) => setAlbumId(e.target.value)}
                        className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#081222] px-3.5 py-2.5 text-[16px] text-white focus:border-[#EAB308] focus:outline-none"
                      >
                        {albums.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {submitFeedback && (
                    <div
                      role="status"
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                        submitFeedback.type === 'success'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{submitFeedback.text}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#EAB308] px-5 py-3 text-sm font-semibold text-[#071224] hover:bg-[#F3C63F] disabled:opacity-60 active:scale-[0.99] transition-transform cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {submitting
                      ? 'Enviando a pantalla…'
                      : effectiveUploadMode === 'message'
                      ? 'Enviar mensaje a la pantalla'
                      : videoFile
                      ? 'Subir video a la pantalla'
                      : 'Subir foto a la pantalla'}
                  </button>
                </form>
              </section>

              {/* Desktop-only Live Event Preview Sidebar (keeps desktop 1440px rich & balanced while mobile stays laser-focused) */}
              <aside className="hidden lg:col-span-5 lg:block space-y-4">
                <div className="rounded-2xl border border-white/10 bg-[#0B172A] p-5">
                  <div className="flex items-center gap-3.5">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#EAB308]/60 shadow">
                      <img
                        src={EVARISTO_IMG}
                        alt="Evaristo anfitrión Everest"
                        className="h-full w-full object-cover object-top"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#F3C63F]">
                        Anfitrión Everest
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        ¡Hola! Elegí <strong>Foto / Video</strong> o <strong>Solo Mensaje</strong> y miralo al instante en la pantalla gigante.
                      </p>
                    </div>
                  </div>
                </div>

                {recentPhotos.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#0B172A] p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-xs font-semibold text-white">
                        Recién subidas al salón
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('album')}
                        className="text-xs font-medium text-[#F3C63F] hover:text-[#FEF08A] cursor-pointer"
                      >
                        Ver álbum
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {recentPhotos.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-slate-900 cursor-pointer"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.message || 'Foto compartida en el evento'}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            referrerPolicy="no-referrer"
                          />
                          {shouldDisplayAuthorOnScreen(item) && (
                            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-2 py-1.5 text-left text-[11px] font-medium text-white">
                              {item.author}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* TAB 2: SHARED ALBUM GALLERY */}
          {activeTab === 'album' && (
            <section aria-label="Álbum compartido del evento" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">Álbum Compartido</h2>
                <select
                  aria-label="Filtrar álbum compartido"
                  value={galleryAlbumFilter}
                  onChange={(e) => setGalleryAlbumFilter(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-white/15 bg-[#0B172A] px-3 py-2 text-[16px] sm:text-xs text-white focus:border-[#EAB308] focus:outline-none"
                >
                  <option value="all">Todos los álbumes</option>
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {approvedItems.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0B172A] p-8 text-center">
                  <p className="text-sm font-medium text-slate-200">
                    Todavía no hay publicaciones en este álbum.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('subir')}
                    className="mt-4 min-h-[44px] rounded-xl bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] cursor-pointer"
                  >
                    Subir la primera foto
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {approvedItems.map((item) => (
                    <article
                      key={item.id}
                      className="overflow-hidden rounded-2xl border border-white/10 bg-[#0B172A]"
                    >
                      {item.type === 'video' && item.videoUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className={`block w-full overflow-hidden bg-slate-900 cursor-pointer ${
                            settings.mediaOrientation === 'vertical' ? 'aspect-[3/4]' : 'aspect-[4/3]'
                          }`}
                          aria-label={`Ver video de ${item.author} en pantalla completa`}
                        >
                          <video
                            src={item.videoUrl}
                            muted
                            loop
                            autoPlay
                            playsInline
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ) : item.type === 'photo' && item.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className={`block w-full overflow-hidden bg-slate-900 cursor-pointer ${
                            settings.mediaOrientation === 'vertical' ? 'aspect-[3/4]' : 'aspect-[4/3]'
                          }`}
                          aria-label={`Ver foto de ${item.author} en pantalla completa`}
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.message || `Foto de ${item.author}`}
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                            referrerPolicy="no-referrer"
                          />
                        </button>
                      ) : (
                        <div className="flex aspect-[4/3] flex-col justify-center bg-gradient-to-br from-[#0F2344] to-[#081222] p-5">
                          <MessageSquare className="mb-2.5 h-5 w-5 text-[#EAB308]" />
                          <p className="font-serif-display text-lg leading-snug text-white">
                            “{item.message}”
                          </p>
                        </div>
                      )}

                      <div className="p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          {shouldDisplayAuthorOnScreen(item) ? (
                            <p className="truncate text-sm font-semibold text-white">
                              {item.author}
                            </p>
                          ) : (
                            <p className="truncate text-xs font-medium text-slate-400">
                              Momento Everest
                            </p>
                          )}
                          <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400">
                            {formatRelativeTimeEs(item.createdAt)}
                          </span>
                        </div>
                        {item.type === 'photo' && item.message && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">
                            {item.message}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                          <button
                            type="button"
                            onClick={() => onLikeItem(item.id)}
                            aria-label={`Me gusta en publicación de ${item.author}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-[#F3C63F] transition-colors cursor-pointer"
                          >
                            <Heart className="h-3.5 w-3.5" />
                            <span className="font-mono-tabular">{item.likes}</span>
                          </button>

                          {(item.imageUrl || item.videoUrl) && (
                            <a
                              href={item.videoUrl || item.imageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={`everest-${item.id}.${item.type === 'video' ? 'mp4' : 'jpg'}`}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Descargar
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* ALWAYS-VISIBLE BOTTOM LIVE REACTIONS DOCK (Fixed thumb zone, safe-area aware, zero shift) */}
      <footer
        aria-label="Reacciones en vivo siempre visibles"
        data-testid="guest-reactions-dock"
        className="shrink-0 border-t border-white/12 bg-[#0A1628]/96 px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
      >
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 flex items-center justify-between gap-2 px-0.5 text-xs">
            <span className="font-medium text-slate-300">
              {lastSentReaction
                ? `¡Enviaste ${lastSentReaction} a la pantalla!`
                : 'Tocá una reacción para lanzarla en vivo'}
            </span>
            <span className="font-mono-tabular font-semibold text-[#F3C63F]">
              {reactionCount}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-2.5">
            {REACTION_BUTTONS.map((rx) => {
              const active = lastSentReaction === rx.emoji;
              return (
                <button
                  key={rx.emoji}
                  type="button"
                  onClick={() => handleReactionClick(rx.emoji)}
                  aria-label={`Enviar reacción ${rx.label} (${rx.emoji})`}
                  className={`flex h-[52px] w-full items-center justify-center rounded-2xl border text-[28px] leading-none transition-transform active:scale-90 cursor-pointer sm:h-[52px] sm:text-[26px] ${
                    active
                      ? 'border-[#EAB308] bg-[#EAB308]/25 scale-105'
                      : 'border-white/12 bg-[#081222] hover:border-[#EAB308]/55 hover:bg-[#10203A]'
                  }`}
                >
                  <span aria-hidden="true">{rx.emoji}</span>
                </button>
              );
            })}
          </div>
        </div>
      </footer>

      {/* Fullscreen Photo/Video Lightbox Modal */}
      {lightboxItem && (lightboxItem.imageUrl || lightboxItem.videoUrl) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Publicación de ${lightboxItem.author}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="relative max-h-[90dvh] w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0A1628]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="Cerrar vista ampliada"
              className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            {lightboxItem.type === 'video' && lightboxItem.videoUrl ? (
              <video
                src={lightboxItem.videoUrl}
                controls
                autoPlay
                loop
                playsInline
                className="max-h-[68dvh] w-full bg-black object-contain"
              />
            ) : (
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.message || `Foto de ${lightboxItem.author}`}
                className="max-h-[68dvh] w-full bg-black object-contain"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
              <div>
                {shouldDisplayAuthorOnScreen(lightboxItem) && (
                  <p className="text-sm font-semibold text-[#F3C63F]">{lightboxItem.author}</p>
                )}
                {lightboxItem.message && (
                  <p className="mt-1 text-sm text-slate-200">{lightboxItem.message}</p>
                )}
              </div>
              <a
                href={lightboxItem.videoUrl || lightboxItem.imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={`everest-${lightboxItem.id}.${lightboxItem.type === 'video' ? 'mp4' : 'jpg'}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#EAB308] px-4 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F]"
              >
                <Download className="h-4 w-4" />
                {lightboxItem.type === 'video' ? 'Descargar video' : 'Descargar foto'}
              </a>
            </div>
          </div>
        </div>
      )}
      {/* Evaristo + Check 3-Second Upload Confirmation Modal */}
      {successModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          aria-label="Confirmación de envío a la pantalla"
          data-testid="guest-upload-success-modal"
          onClick={() => setSuccessModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040A16]/82 p-5 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop relative w-full max-w-[330px] overflow-hidden rounded-3xl border border-[#EAB308]/45 bg-gradient-to-b from-[#0F203D] to-[#081326] p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.68)]"
          >
            {/* Evaristo Portrait + Bold Emerald Check Badge */}
            <div className="relative mx-auto mb-4 h-28 w-28">
              <div className="h-full w-full overflow-hidden rounded-full border-[3px] border-[#EAB308] bg-[#071224] shadow-[0_0_28px_rgba(234,179,8,0.3)]">
                <img
                  src={EVARISTO_IMG}
                  alt="Evaristo confirmando tu subida"
                  className="h-full w-full object-cover object-top"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div
                aria-hidden="true"
                className="animate-check-badge absolute -bottom-1 -right-1 flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-[#0D1C35] bg-emerald-500 text-white shadow-[0_6px_18px_rgba(16,185,129,0.55)]"
              >
                <Check className="h-6 w-6 stroke-[3.2]" />
              </div>
            </div>

            <h2 className="font-serif-display text-xl font-semibold leading-tight text-white">
              {successModal.approved
                ? successModal.mediaLabel === 'foto'
                  ? '¡Foto publicada en pantalla!'
                  : successModal.mediaLabel === 'video'
                  ? '¡Video publicado en pantalla!'
                  : '¡Mensaje publicado en pantalla!'
                : '¡Subido con éxito!'}
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {successModal.approved
                ? `Evaristo ya recibió y proyectó tu ${successModal.mediaLabel} en la pantalla en vivo.`
                : `Evaristo ya recibió tu ${successModal.mediaLabel}. Aparecerá en pantalla apenas lo apruebe el coordinador.`}
            </p>

            {/* 3-Second Auto-Dismiss Progress Bar */}
            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                key={successModal.id}
                className="animate-countdown-3s h-full w-full rounded-full bg-gradient-to-r from-[#EAB308] to-emerald-400"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

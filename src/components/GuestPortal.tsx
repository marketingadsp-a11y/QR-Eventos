import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { Album, MediaItem, ProjectionSettings } from '../types/event';
import {
  formatRelativeTimeEs,
  validateGuestSubmission,
} from '../utils/projectionLogic';
import { compressImageFile } from '../utils/imageCompress';

const EVEREST_LOGO = '/assets/aistudio/everest-correo-2_3d65918a.png';
const EVARISTO_IMG = '/assets/aistudio/descarga__2__4357d661.jpeg';

interface GuestPortalProps {
  albums: Album[];
  items: MediaItem[];
  settings: ProjectionSettings;
  reactionCount: number;
  standalone?: boolean;
  onUploadVideoFile: (file: File, kind?: 'background' | 'clip') => Promise<string>;
  onSubmitItem: (payload: {
    author: string;
    message: string;
    imageDataUrl?: string;
    videoUrl?: string;
    albumId: string;
  }) => Promise<MediaItem>;
  onSendReaction: (emoji: string, author?: string) => Promise<void>;
  onLikeItem: (id: string) => Promise<void>;
}

type GuestTab = 'subir' | 'reacciones' | 'album';

const REACTION_BUTTONS = [
  { emoji: '👏', label: 'Aplausos' },
  { emoji: '🔥', label: 'Increíble' },
  { emoji: '❤️', label: 'Me encanta' },
  { emoji: '🎉', label: 'Fiesta' },
  { emoji: '🏔️', label: 'Cima Everest' },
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
  onUploadVideoFile,
  onSubmitItem,
  onSendReaction,
  onLikeItem,
}: GuestPortalProps) {
  const [activeTab, setActiveTab] = useState<GuestTab>('subir');
  const [author, setAuthor] = useState('');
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

  const [lastSentReaction, setLastSentReaction] = useState<string | null>(null);
  const [galleryAlbumFilter, setGalleryAlbumFilter] = useState<string>('all');
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const approvedItems = useMemo(() => {
    return items
      .filter((i) => i.status === 'approved')
      .filter((i) =>
        galleryAlbumFilter === 'all' ? true : i.albumId === galleryAlbumFilter
      );
  }, [items, galleryAlbumFilter]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
    const validation = validateGuestSubmission({
      author,
      message,
      hasPhoto: Boolean(photoPreview),
      hasVideo: Boolean(videoFile),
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
      if (videoFile) {
        uploadedVideoUrl = await onUploadVideoFile(videoFile, 'clip');
      }

      const created = await onSubmitItem({
        author: author.trim(),
        message: message.trim(),
        imageDataUrl: photoPreview || undefined,
        videoUrl: uploadedVideoUrl,
        albumId: targetAlbumId,
      });

      setMessage('');
      setPhotoPreview(null);
      setVideoFile(null);
      setVideoPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      setSubmitFeedback({
        type: 'success',
        text:
          created.status === 'approved'
            ? '¡Listo! Tu publicación ya está rumbo a la pantalla gigante.'
            : '¡Recibida! Tu publicación aparecerá en pantalla apenas la apruebe el coordinador.',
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
    await onSendReaction(emoji, author.trim() || undefined);
    window.setTimeout(() => {
      setLastSentReaction((curr) => (curr === emoji ? null : curr));
    }, 900);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-16 sm:px-6">
      {/* Everest + Evaristo Mobile Welcome Hero */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0F2344] via-[#0B1931] to-[#081222] p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-[#EAB308]/60 shadow-lg">
            <img
              src={EVARISTO_IMG}
              alt="Evaristo anfitrión de Everest"
              className="h-full w-full object-cover object-top"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0 flex-1">
            {standalone ? (
              <img
                src={EVEREST_LOGO}
                alt="Everest Soluciones Financieras"
                className="mb-1.5 h-7 w-auto object-contain"
                referrerPolicy="no-referrer"
              />
            ) : (
              <p className="text-xs font-medium text-[#F3C63F]">
                Portal del Invitado · En Vivo
              </p>
            )}
            <h1 className="font-serif-display mt-0.5 text-xl font-semibold leading-tight text-white sm:text-2xl">
              {settings.eventName}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              ¡Hola! Soy Evaristo. Subí tus fotos, dejá un saludo o enviá reacciones en vivo a la pantalla.
            </p>
          </div>
        </div>
      </section>

      {/* Mobile-First 3-Tab Switcher (Touch targets >= 44px) */}
      <nav
        aria-label="Secciones para invitados"
        className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#0B172A] p-1.5"
      >
        <button
          type="button"
          onClick={() => setActiveTab('subir')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'subir'
              ? 'bg-[#EAB308] text-[#071224]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>Subir</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reacciones')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'reacciones'
              ? 'bg-[#EAB308] text-[#071224]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>Reacciones</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('album')}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'album'
              ? 'bg-[#EAB308] text-[#071224]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <ImageIcon className="h-4 w-4 shrink-0" />
          <span>Álbum ({approvedItems.length})</span>
        </button>
      </nav>

      {/* TAB 1: UPLOAD PHOTO / MESSAGE */}
      {activeTab === 'subir' && (
        <section
          aria-label="Subir foto o mensaje al evento"
          className="mt-5 rounded-2xl border border-white/10 bg-[#0B172A] p-5 sm:p-6"
        >
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Photo or Video Picker */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Foto o video corto (opcional si solo enviás un mensaje)
                </span>
                <span className="text-[11px] text-[#F3C63F]">
                  Formato {settings.mediaOrientation === 'vertical' ? 'Vertical' : 'Horizontal'}
                </span>
              </div>

              {photoPreview || videoPreviewUrl ? (
                <div className="relative overflow-hidden rounded-xl border border-white/15 bg-black">
                  {videoPreviewUrl ? (
                    <video
                      src={videoPreviewUrl}
                      controls
                      muted
                      playsInline
                      className="max-h-80 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={photoPreview!}
                      alt="Vista previa de tu foto"
                      className="max-h-80 w-full object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreview(null);
                      setVideoFile(null);
                      setVideoPreviewUrl(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="Quitar archivo seleccionado"
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="guest-photo-input"
                  className="flex min-h-[144px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#EAB308]/45 bg-[#081222] px-4 py-6 text-center transition-colors hover:border-[#EAB308] hover:bg-[#0C1B33]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAB308]/15 text-[#F3C63F]">
                    <Camera className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    Tomar foto / video o elegir de tu galería
                  </p>
                  <p className="text-xs text-slate-400">
                    {settings.mediaOrientation === 'vertical'
                      ? 'Recomendado: celular en vertical · Fotos y videos MP4'
                      : 'Recomendado: celular en horizontal · Fotos y videos MP4'}
                  </p>
                  <input
                    id="guest-photo-input"
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/mp4,video/webm,video/quicktime"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {/* Guest Author Name */}
            <div>
              <label
                htmlFor="guest-author-input"
                className="mb-1.5 block text-xs font-semibold text-slate-200"
              >
                Tu nombre o mesa *
              </label>
              <input
                id="guest-author-input"
                type="text"
                maxLength={42}
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, author: undefined }));
                }}
                placeholder="Ej.: Mariana López · Mesa 3"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#081222] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
              />
              {fieldErrors.author && (
                <p role="alert" className="mt-1.5 text-xs text-rose-400">
                  {fieldErrors.author}
                </p>
              )}
            </div>

            {/* Message / Dedication */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="guest-message-input"
                  className="text-xs font-semibold text-slate-200"
                >
                  Mensaje o saludo para la pantalla
                </label>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {message.length}/220
                </span>
              </div>
              <textarea
                id="guest-message-input"
                rows={3}
                maxLength={220}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, content: undefined }));
                }}
                placeholder="Escribí una dedicatoria, brindis o mensaje para el muro en vivo…"
                className="w-full rounded-xl border border-white/15 bg-[#081222] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#EAB308] focus:outline-none"
              />
              {fieldErrors.content && (
                <p role="alert" className="mt-1.5 text-xs text-rose-400">
                  {fieldErrors.content}
                </p>
              )}
            </div>

            {/* Album Selector (only if >1 albums) */}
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
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#081222] px-4 py-2.5 text-sm text-white focus:border-[#EAB308] focus:outline-none"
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
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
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
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#EAB308] px-5 py-3 text-sm font-semibold text-[#071224] hover:bg-[#F3C63F] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {submitting
                ? 'Enviando a pantalla…'
                : videoFile
                ? 'Subir video a la pantalla'
                : photoPreview
                ? 'Subir foto a la pantalla'
                : 'Enviar mensaje al muro'}
            </button>
          </form>
        </section>
      )}

      {/* TAB 2: LIVE REACTIONS */}
      {activeTab === 'reacciones' && (
        <section
          aria-label="Enviar reacciones en vivo a la pantalla"
          className="mt-5 rounded-2xl border border-white/10 bg-[#0B172A] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Reacciones en Vivo</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Tocá un emoji y miralo flotar al instante en la pantalla gigante.
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono-tabular text-lg font-semibold text-[#F3C63F]">
                {reactionCount}
              </p>
              <p className="text-[11px] text-slate-400">enviadas</p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {REACTION_BUTTONS.map((rx) => {
              const active = lastSentReaction === rx.emoji;
              return (
                <button
                  key={rx.emoji}
                  type="button"
                  onClick={() => handleReactionClick(rx.emoji)}
                  className={`flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition-transform active:scale-95 cursor-pointer ${
                    active
                      ? 'border-[#EAB308] bg-[#EAB308]/20'
                      : 'border-white/10 bg-[#081222] hover:border-[#EAB308]/50 hover:bg-[#0E1E38]'
                  }`}
                >
                  <span className="text-4xl" aria-hidden="true">
                    {rx.emoji}
                  </span>
                  <span className="text-xs font-medium text-slate-200">{rx.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: SHARED ALBUM GALLERY */}
      {activeTab === 'album' && (
        <section aria-label="Álbum compartido del evento" className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">Álbum Compartido</h2>
            <select
              aria-label="Filtrar álbum compartido"
              value={galleryAlbumFilter}
              onChange={(e) => setGalleryAlbumFilter(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#0B172A] px-3 py-2 text-xs text-white focus:border-[#EAB308] focus:outline-none"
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
            <div className="rounded-2xl border border-white/10 bg-[#0B172A] p-10 text-center">
              <p className="text-sm font-medium text-slate-200">
                Todavía no hay publicaciones en este álbum.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('subir')}
                className="mt-4 rounded-xl bg-[#EAB308] px-4 py-2.5 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] cursor-pointer"
              >
                Subir la primera foto
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                    <div className="flex aspect-[4/3] flex-col justify-center bg-gradient-to-br from-[#0F2344] to-[#081222] p-6">
                      <MessageSquare className="mb-3 h-5 w-5 text-[#EAB308]" />
                      <p className="font-serif-display text-lg leading-snug text-white">
                        “{item.message}”
                      </p>
                    </div>
                  )}

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-white">{item.author}</p>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400">
                        {formatRelativeTimeEs(item.createdAt)}
                      </span>
                    </div>
                    {item.type === 'photo' && item.message && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {item.message}
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => onLikeItem(item.id)}
                        aria-label={`Me gusta en publicación de ${item.author}`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-[#F3C63F] transition-colors cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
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
            className="relative max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0A1628]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="Cerrar vista ampliada"
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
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
                className="max-h-[72vh] w-full object-contain bg-black"
              />
            ) : (
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.message || `Foto de ${lightboxItem.author}`}
                className="max-h-[72vh] w-full object-contain bg-black"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="text-sm font-semibold text-[#F3C63F]">{lightboxItem.author}</p>
                {lightboxItem.message && (
                  <p className="mt-1 text-sm text-slate-200">{lightboxItem.message}</p>
                )}
              </div>
              <a
                href={lightboxItem.videoUrl || lightboxItem.imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={`everest-${lightboxItem.id}.${lightboxItem.type === 'video' ? 'mp4' : 'jpg'}`}
                className="inline-flex items-center gap-2 rounded-lg bg-[#EAB308] px-4 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F]"
              >
                <Download className="h-4 w-4" />
                {lightboxItem.type === 'video' ? 'Descargar video' : 'Descargar foto'}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

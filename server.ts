import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  Album,
  EventState,
  LiveReaction,
  MediaItem,
  ModerationStatus,
  ProjectionSettings,
  ServerWsMessage,
} from './src/types/event';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'everest-live-store.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EMOJIS = ['👏', '🔥', '❤️', '🎉', '🏔️', '🥂', '⭐', '🙌'];

function createSeedState(): Omit<EventState, 'connectedClients'> {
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
      message: '¡Orgullosos de formar parte de la familia Everest! Vamos por una nueva cumbre en 2027.',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 6).toISOString(),
      likes: 11,
    },
    {
      id: 'seed-msg-2',
      albumId: 'album-envivo',
      type: 'message',
      author: 'Paola & Fernanda · Finanzas',
      message: '¡Un saludo gigante para toda la mesa 7 y para nuestro anfitrión Evaristo!',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 12).toISOString(),
      likes: 9,
    },
    {
      id: 'seed-pending-1',
      albumId: 'album-envivo',
      type: 'photo',
      imageUrl: '/src/assets/images/everest_awards_moment_1796452779251.jpg',
      author: 'Lucas Benítez · Mesa 9',
      message: '¡Aplauso enorme para los ganadores de la noche! (Ejemplo listo para moderar)',
      status: 'pending',
      createdAt: new Date(now - 60_000 * 2).toISOString(),
      likes: 0,
    },
    {
      id: 'seed-aliados-1',
      albumId: 'album-aliados',
      type: 'photo',
      imageUrl: '/assets/aistudio/descarga__2__4357d661.jpeg',
      author: 'Evaristo · Anfitrión Everest',
      message: '¡Escaneá el QR y compartí tus mejores momentos de la noche en la pantalla gigante!',
      status: 'approved',
      createdAt: new Date(now - 60_000 * 40).toISOString(),
      likes: 42,
    },
  ];

  const settings: ProjectionSettings = {
    eventName: 'Convención Anual Everest',
    eventSubtitle: 'Soluciones Financieras · Proyección en Vivo',
    activeAlbumId: 'album-envivo',
    rhythm: 'collage',
    collageCount: 3,
    mediaOrientation: 'vertical',
    transition: 'zoom',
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

  return {
    albums,
    items,
    settings,
    reactionCount: 48,
  };
}

function loadStore(): Omit<EventState, 'connectedClients'> {
  const seed = createSeedState();
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.albums) && Array.isArray(parsed.items) && parsed.settings) {
        return {
          ...seed,
          ...parsed,
          settings: {
            ...seed.settings,
            ...parsed.settings,
          },
        };
      }
    }
  } catch (err) {
    console.error('Error loading persisted store, resetting seed:', err);
  }
  saveStore(seed);
  return seed;
}

function saveStore(state: Omit<EventState, 'connectedClients'>) {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

const store = loadStore();

function saveBase64Image(dataUrl: string): string {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Formato de imagen inválido. Usá JPG, PNG o WebP.');
  }
  const mime = match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.byteLength > 10 * 1024 * 1024) {
    throw new Error('La imagen supera el límite máximo de 10 MB.');
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `photo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
  return `/uploads/${filename}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Serve uploaded photos safely
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  function getConnectedCount(): number {
    let count = 0;
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) count++;
    });
    return count;
  }

  function broadcast(msg: ServerWsMessage) {
    const serialized = JSON.stringify(msg);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    });
  }

  function getFullState(): EventState {
    return {
      ...store,
      connectedClients: getConnectedCount(),
    };
  }

  wss.on('connection', (ws) => {
    const initMessage: ServerWsMessage = {
      type: 'sync',
      payload: getFullState(),
    };
    ws.send(JSON.stringify(initMessage));

    broadcast({
      type: 'clients:count',
      payload: { connectedClients: getConnectedCount() },
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed ws frames
      }
    });

    ws.on('close', () => {
      broadcast({
        type: 'clients:count',
        payload: { connectedClients: getConnectedCount() },
      });
    });
  });

  // REST API routes
  app.get('/api/state', (_req, res) => {
    res.json(getFullState());
  });

  // Binary video upload endpoint (used for background MP4/WebM and guest video clips)
  const rawVideoParser = express.raw({
    type: ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'application/octet-stream'],
    limit: '60mb',
  });

  app.post('/api/upload-video', rawVideoParser, (req, res) => {
    try {
      const buffer = req.body as Buffer;
      if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
        res.status(400).json({ error: 'El archivo de video está vacío.' });
        return;
      }
      if (buffer.byteLength > 60 * 1024 * 1024) {
        res.status(400).json({ error: 'El video supera el límite máximo de 60 MB.' });
        return;
      }
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const ext = contentType.includes('webm')
        ? 'webm'
        : contentType.includes('ogg')
        ? 'ogv'
        : 'mp4';
      const prefix = req.query.kind === 'background' ? 'bgvideo' : 'clip';
      const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
      res.status(201).json({ videoUrl: `/uploads/${filename}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo guardar el video.';
      res.status(400).json({ error: message });
    }
  });

  // Image upload endpoint returning compact /uploads/... URLs (keeps Firestore documents small)
  app.post('/api/upload-image', (req, res) => {
    try {
      const { imageDataUrl } = req.body ?? {};
      if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) {
        res.status(400).json({ error: 'Formato de imagen inválido.' });
        return;
      }
      const imageUrl = saveBase64Image(imageDataUrl);
      res.status(201).json({ imageUrl });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo guardar la imagen.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/items', (req, res) => {
    try {
      const { author, message, imageDataUrl, videoUrl, albumId, forceApprove } = req.body ?? {};
      const cleanAuthor = typeof author === 'string' ? author.trim().slice(0, 42) : '';
      const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 220) : '';
      const targetAlbumId =
        typeof albumId === 'string' && store.albums.some((a) => a.id === albumId)
          ? albumId
          : store.albums[0]?.id || 'album-envivo';

      if (!cleanAuthor) {
        res.status(400).json({ error: 'Ingresá tu nombre o apodo.' });
        return;
      }

      const hasPhoto = typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/');
      const cleanVideoUrl =
        typeof videoUrl === 'string' && videoUrl.startsWith('/uploads/') ? videoUrl : undefined;
      const hasVideo = Boolean(cleanVideoUrl);

      if (!hasPhoto && !hasVideo && !cleanMessage) {
        res.status(400).json({ error: 'Subí una foto, un video o escribí un mensaje.' });
        return;
      }

      let imageUrl: string | undefined;
      if (hasPhoto) {
        imageUrl = saveBase64Image(imageDataUrl);
      }

      const status: ModerationStatus =
        forceApprove === true || store.settings.moderationMode === 'auto'
          ? 'approved'
          : 'pending';

      const newItem: MediaItem = {
        id: `item_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        albumId: targetAlbumId,
        type: hasVideo ? 'video' : hasPhoto ? 'photo' : 'message',
        imageUrl,
        videoUrl: cleanVideoUrl,
        author: cleanAuthor,
        message: cleanMessage,
        status,
        createdAt: new Date().toISOString(),
        likes: 0,
      };

      store.items = [newItem, ...store.items];
      saveStore(store);

      broadcast({ type: 'item:created', payload: newItem });
      res.status(201).json(newItem);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo subir el contenido.';
      res.status(400).json({ error: message });
    }
  });

  app.patch('/api/items/:id', (req, res) => {
    const { id } = req.params;
    const itemIndex = store.items.findIndex((i) => i.id === id);
    if (itemIndex === -1) {
      res.status(404).json({ error: 'Publicación no encontrada.' });
      return;
    }

    const current = store.items[itemIndex];
    const { status, albumId, featured, incrementLike } = req.body ?? {};

    const updated: MediaItem = { ...current };

    if (status === 'approved' || status === 'pending' || status === 'rejected') {
      updated.status = status;
    }
    if (typeof albumId === 'string' && store.albums.some((a) => a.id === albumId)) {
      updated.albumId = albumId;
    }
    if (typeof featured === 'boolean') {
      updated.featured = featured;
    }
    if (incrementLike === true) {
      updated.likes = (updated.likes || 0) + 1;
    }

    store.items[itemIndex] = updated;

    // If spotlighted item was rejected/pending, clear spotlight
    if (store.settings.spotlightItemId === id && updated.status !== 'approved') {
      store.settings = { ...store.settings, spotlightItemId: null };
      broadcast({ type: 'settings:updated', payload: store.settings });
    }

    saveStore(store);
    broadcast({ type: 'item:updated', payload: updated });
    res.json(updated);
  });

  app.delete('/api/items/:id', (req, res) => {
    const { id } = req.params;
    const existing = store.items.find((i) => i.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Publicación no encontrada.' });
      return;
    }

    store.items = store.items.filter((i) => i.id !== id);
    const filesToDelete = [existing.imageUrl, existing.videoUrl].filter(
      (u): u is string => typeof u === 'string' && u.startsWith('/uploads/')
    );
    for (const urlPath of filesToDelete) {
      const filePath = path.join(UPLOADS_DIR, path.basename(urlPath));
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    if (store.settings.spotlightItemId === id) {
      store.settings = { ...store.settings, spotlightItemId: null };
      broadcast({ type: 'settings:updated', payload: store.settings });
    }

    saveStore(store);
    broadcast({ type: 'item:deleted', payload: { id } });
    res.json({ ok: true, id });
  });

  app.post('/api/albums', (req, res) => {
    const { name, description, kind } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 48) : '';
    const cleanDesc = typeof description === 'string' ? description.trim().slice(0, 140) : '';
    if (!cleanName) {
      res.status(400).json({ error: 'Ingresá un nombre para el álbum.' });
      return;
    }

    const albumKind = kind === 'curated' || kind === 'sponsors' ? kind : 'live';
    const album: Album = {
      id: `album_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      name: cleanName,
      description: cleanDesc || 'Álbum personalizado del evento Everest.',
      kind: albumKind,
      createdAt: new Date().toISOString(),
    };

    store.albums = [...store.albums, album];
    saveStore(store);
    broadcast({ type: 'album:created', payload: album });
    res.status(201).json(album);
  });

  app.delete('/api/albums/:id', (req, res) => {
    const { id } = req.params;
    if (id === 'album-envivo') {
      res.status(400).json({ error: 'No se puede eliminar el álbum principal en vivo.' });
      return;
    }
    const exists = store.albums.some((a) => a.id === id);
    if (!exists) {
      res.status(404).json({ error: 'Álbum no encontrado.' });
      return;
    }
    store.albums = store.albums.filter((a) => a.id !== id);
    if (store.settings.activeAlbumId === id) {
      store.settings = { ...store.settings, activeAlbumId: 'album-envivo' };
      broadcast({ type: 'settings:updated', payload: store.settings });
    }
    saveStore(store);
    broadcast({ type: 'album:deleted', payload: { id } });
    res.json({ ok: true, id });
  });

  app.patch('/api/settings', (req, res) => {
    const patch = req.body ?? {};
    const next: ProjectionSettings = { ...store.settings };

    if (typeof patch.eventName === 'string' && patch.eventName.trim()) {
      next.eventName = patch.eventName.trim().slice(0, 64);
    }
    if (typeof patch.eventSubtitle === 'string') {
      next.eventSubtitle = patch.eventSubtitle.trim().slice(0, 96);
    }
    if (
      typeof patch.activeAlbumId === 'string' &&
      (patch.activeAlbumId === 'all' || store.albums.some((a) => a.id === patch.activeAlbumId))
    ) {
      next.activeAlbumId = patch.activeAlbumId;
    }
    if (['all', 'latest', 'recent5', 'collage'].includes(patch.rhythm)) {
      next.rhythm = patch.rhythm;
    }
    if (typeof patch.collageCount === 'number') {
      next.collageCount = Math.min(6, Math.max(1, Math.round(patch.collageCount)));
    }
    if (patch.mediaOrientation === 'vertical' || patch.mediaOrientation === 'horizontal') {
      next.mediaOrientation = patch.mediaOrientation;
    }
    if (['fade', 'slide', 'zoom', 'carousel', 'polaroid', 'flip'].includes(patch.transition)) {
      next.transition = patch.transition;
    }
    if (['cumbre', 'gala', 'nieve', 'aura', 'video'].includes(patch.background)) {
      next.background = patch.background;
    }
    if (typeof patch.backgroundVideoUrl === 'string') {
      next.backgroundVideoUrl = patch.backgroundVideoUrl.trim().slice(0, 500);
    }
    if (typeof patch.backgroundVideoDim === 'number') {
      next.backgroundVideoDim = Math.min(0.85, Math.max(0.15, Number(patch.backgroundVideoDim)));
    }
    if (['snow', 'goldSparkles', 'aurora', 'confetti', 'none'].includes(patch.ambientEffect)) {
      next.ambientEffect = patch.ambientEffect;
    }
    if (typeof patch.intervalSeconds === 'number') {
      next.intervalSeconds = Math.min(20, Math.max(3, Math.round(patch.intervalSeconds)));
    }
    if (typeof patch.isPaused === 'boolean') {
      next.isPaused = patch.isPaused;
    }
    if (patch.moderationMode === 'auto' || patch.moderationMode === 'manual') {
      next.moderationMode = patch.moderationMode;
    }
    if (typeof patch.showQrOverlay === 'boolean') {
      next.showQrOverlay = patch.showQrOverlay;
    }
    if (typeof patch.showEvaristoHost === 'boolean') {
      next.showEvaristoHost = patch.showEvaristoHost;
    }
    if (typeof patch.showThumbnailRain === 'boolean') {
      next.showThumbnailRain = patch.showThumbnailRain;
    }
    if (typeof patch.showMessageRibbon === 'boolean') {
      next.showMessageRibbon = patch.showMessageRibbon;
    }
    if (['ribbon', 'sidebar', 'floating'].includes(patch.commentLayout)) {
      next.commentLayout = patch.commentLayout;
    }
    if (['sm', 'md', 'lg', 'xl'].includes(patch.commentBubbleSize)) {
      next.commentBubbleSize = patch.commentBubbleSize;
    }
    if (patch.spotlightItemId === null || typeof patch.spotlightItemId === 'string') {
      next.spotlightItemId = patch.spotlightItemId;
    }

    store.settings = next;
    saveStore(store);
    broadcast({ type: 'settings:updated', payload: next });
    res.json(next);
  });

  app.post('/api/projection/navigate', (req, res) => {
    const direction = req.body?.direction === 'prev' ? 'prev' : 'next';
    broadcast({ type: 'projection:navigate', payload: { direction } });
    res.json({ ok: true, direction });
  });

  app.post('/api/reactions', (req, res) => {
    const { emoji, author } = req.body ?? {};
    const validEmoji = typeof emoji === 'string' && ALLOWED_EMOJIS.includes(emoji) ? emoji : '👏';
    const reaction: LiveReaction = {
      id: `rx_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      emoji: validEmoji,
      author: typeof author === 'string' ? author.trim().slice(0, 28) : undefined,
      x: 10 + Math.round(Math.random() * 80),
      createdAt: Date.now(),
    };
    store.reactionCount += 1;
    saveStore(store);
    broadcast({
      type: 'reaction:burst',
      payload: { reaction, reactionCount: store.reactionCount },
    });
    res.status(201).json({ reaction, reactionCount: store.reactionCount });
  });

  // Mount Vite dev middleware or serve static production build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Everest Live server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

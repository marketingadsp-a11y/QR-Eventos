import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Album,
  AlbumKind,
  EventState,
  GuestTier,
  LiveReaction,
  MediaItem,
  ModerationStatus,
  ProjectionSettings,
} from '../types/event';
import { resolveGuestAuthor, upsertItemIdempotent } from '../utils/projectionLogic';
import {
  deleteFromFirebaseStorage,
  uploadImageDataUrlToStorage,
  uploadVideoFileToStorage,
} from '../utils/firebaseStorage';
import {
  createEverestSeedData,
  DEFAULT_PROJECTION_SETTINGS,
} from '../utils/seedData';

export interface NavigateSignal {
  direction: 'next' | 'prev';
  seq: number;
}

const ALLOWED_EMOJIS = ['👏', '🔥', '❤️', '🎉', '🏔️', '🥂', '⭐', '🙌'];

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function sanitizeProjectionDoc(
  settings: ProjectionSettings,
  reactionCount: number,
  extra?: { navSeq?: number; navDirection?: 'next' | 'prev' }
) {
  return {
    eventName: settings.eventName.trim().slice(0, 64) || 'Convención Anual Everest',
    eventSubtitle: settings.eventSubtitle.trim().slice(0, 96),
    activeAlbumId: settings.activeAlbumId || 'album-envivo',
    rhythm: settings.rhythm,
    collageCount: Math.min(6, Math.max(1, Math.round(settings.collageCount || 3))),
    mediaOrientation: settings.mediaOrientation,
    transition: settings.transition,
    background: settings.background,
    backgroundVideoUrl: (settings.backgroundVideoUrl || '').trim().slice(0, 1000),
    backgroundVideoDim: Math.min(
      0.85,
      Math.max(0.15, Number(settings.backgroundVideoDim ?? 0.45))
    ),
    ambientEffect: settings.ambientEffect,
    intervalSeconds: Math.min(20, Math.max(3, Math.round(settings.intervalSeconds || 7))),
    isPaused: Boolean(settings.isPaused),
    moderationMode: settings.moderationMode,
    showQrOverlay: Boolean(settings.showQrOverlay),
    showEvaristoHost: Boolean(settings.showEvaristoHost),
    showThumbnailRain: Boolean(settings.showThumbnailRain),
    showMessageRibbon: Boolean(settings.showMessageRibbon),
    commentLayout: settings.commentLayout || 'sidebar',
    commentBubbleSize: settings.commentBubbleSize || 'md',
    spotlightItemId: settings.spotlightItemId ?? null,
    reactionCount: Math.max(0, Math.round(reactionCount || 0)),
    ...(typeof extra?.navSeq === 'number' ? { navSeq: extra.navSeq } : {}),
    ...(extra?.navDirection ? { navDirection: extra.navDirection } : {}),
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeMediaItemDoc(item: MediaItem) {
  const docData: Record<string, unknown> = {
    id: item.id,
    albumId: item.albumId,
    type: item.type,
    author: item.author.trim().slice(0, 42) || 'Invitado',
    message: item.message.trim().slice(0, 220),
    status: item.status,
    createdAt: item.createdAt,
    likes: Math.max(0, Math.round(item.likes || 0)),
  };
  if (item.imageUrl) docData.imageUrl = item.imageUrl;
  if (item.videoUrl) docData.videoUrl = item.videoUrl;
  if (typeof item.featured === 'boolean') docData.featured = item.featured;
  if (item.guestTier === 'normal' || item.guestTier === 'premium') {
    docData.guestTier = item.guestTier;
  }
  if (typeof item.hideAuthorOnScreen === 'boolean') {
    docData.hideAuthorOnScreen = item.hideAuthorOnScreen;
  }
  return docData;
}

export function useEventRealtime() {
  const fallbackSeed = useMemo(() => createEverestSeedData(), []);

  const [state, setState] = useState<EventState>({
    albums: fallbackSeed.albums,
    items: fallbackSeed.items,
    settings: fallbackSeed.settings,
    connectedClients: 1,
    reactionCount: fallbackSeed.reactionCount,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<LiveReaction[]>([]);
  const [navigateSignal, setNavigateSignal] = useState<NavigateSignal>({
    direction: 'next',
    seq: 0,
  });

  const navSeqRef = useRef<number>(0);
  const seenReactionsRef = useRef<Set<string>>(new Set());
  const reactionsInitializedRef = useRef<boolean>(false);
  const bootstrapCheckedRef = useRef<boolean>(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const pushReaction = useCallback((reaction: LiveReaction) => {
    setReactions((prev) => [...prev.slice(-24), reaction]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 4300);
  }, []);

  // 1. One-time safe initialization of Firestore if /config/projection does not exist yet
  useEffect(() => {
    if (bootstrapCheckedRef.current) return;
    bootstrapCheckedRef.current = true;

    async function ensureInitialDatabase() {
      try {
        const configRef = doc(db, 'config', 'projection');
        const snap = await getDocFromServer(configRef);
        if (snap.exists()) return;

        const seed = createEverestSeedData();
        const setupBatch = writeBatch(db);
        setupBatch.set(
          configRef,
          sanitizeProjectionDoc(seed.settings, seed.reactionCount, {
            navSeq: 0,
            navDirection: 'next',
          })
        );
        for (const album of seed.albums) {
          setupBatch.set(doc(db, 'albums', album.id), album);
        }
        await setupBatch.commit();

        const itemsBatch = writeBatch(db);
        for (const item of seed.items) {
          itemsBatch.set(doc(db, 'items', item.id), sanitizeMediaItemDoc(item));
        }
        await itemsBatch.commit();
      } catch (err) {
        console.error('Error initializing Firestore database:', err);
      }
    }

    ensureInitialDatabase();
  }, []);

  // 2. Real-time listener: /config/projection
  useEffect(() => {
    const configRef = doc(db, 'config', 'projection');
    const unsub = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const nextSettings: ProjectionSettings = {
            ...DEFAULT_PROJECTION_SETTINGS,
            eventName: data.eventName ?? DEFAULT_PROJECTION_SETTINGS.eventName,
            eventSubtitle: data.eventSubtitle ?? DEFAULT_PROJECTION_SETTINGS.eventSubtitle,
            activeAlbumId: data.activeAlbumId ?? DEFAULT_PROJECTION_SETTINGS.activeAlbumId,
            rhythm: data.rhythm ?? DEFAULT_PROJECTION_SETTINGS.rhythm,
            collageCount: Number(data.collageCount ?? DEFAULT_PROJECTION_SETTINGS.collageCount),
            mediaOrientation:
              data.mediaOrientation ?? DEFAULT_PROJECTION_SETTINGS.mediaOrientation,
            transition: data.transition ?? DEFAULT_PROJECTION_SETTINGS.transition,
            background: data.background ?? DEFAULT_PROJECTION_SETTINGS.background,
            backgroundVideoUrl: data.backgroundVideoUrl ?? '',
            backgroundVideoDim: Number(
              data.backgroundVideoDim ?? DEFAULT_PROJECTION_SETTINGS.backgroundVideoDim
            ),
            ambientEffect: data.ambientEffect ?? DEFAULT_PROJECTION_SETTINGS.ambientEffect,
            intervalSeconds: Number(
              data.intervalSeconds ?? DEFAULT_PROJECTION_SETTINGS.intervalSeconds
            ),
            isPaused: Boolean(data.isPaused),
            moderationMode: data.moderationMode ?? 'auto',
            showQrOverlay: data.showQrOverlay !== false,
            showEvaristoHost: data.showEvaristoHost !== false,
            showThumbnailRain: data.showThumbnailRain !== false,
            showMessageRibbon: data.showMessageRibbon !== false,
            commentLayout:
              data.commentLayout === 'ribbon' ||
              data.commentLayout === 'sidebar' ||
              data.commentLayout === 'floating'
                ? data.commentLayout
                : 'sidebar',
            commentBubbleSize:
              data.commentBubbleSize === 'sm' ||
              data.commentBubbleSize === 'md' ||
              data.commentBubbleSize === 'lg' ||
              data.commentBubbleSize === 'xl'
                ? data.commentBubbleSize
                : 'md',
            spotlightItemId: data.spotlightItemId ?? null,
          };

          const remoteSeq = typeof data.navSeq === 'number' ? data.navSeq : 0;
          if (remoteSeq > navSeqRef.current) {
            navSeqRef.current = remoteSeq;
            setNavigateSignal({
              direction: data.navDirection === 'prev' ? 'prev' : 'next',
              seq: remoteSeq,
            });
          }

          setState((prev) => ({
            ...prev,
            settings: nextSettings,
            reactionCount:
              typeof data.reactionCount === 'number' ? data.reactionCount : prev.reactionCount,
          }));
        }
        setLoading(false);
        setError(null);
      },
      (err) => {
        setLoading(false);
        setError(err.message);
        console.error('Firestore config listener error:', err);
      }
    );

    return () => unsub();
  }, []);

  // 3. Real-time listener: /albums
  useEffect(() => {
    const albumsQuery = query(
      collection(db, 'albums'),
      where('kind', 'in', ['live', 'curated', 'sponsors']),
      limit(30)
    );
    const unsub = onSnapshot(
      albumsQuery,
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => d.data() as Album)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          setState((prev) => ({ ...prev, albums: list }));
        }
      },
      (err) => {
        console.error('Firestore albums listener error:', err);
      }
    );
    return () => unsub();
  }, []);

  // 4. Real-time listener: /items (bounded query matching security rules)
  useEffect(() => {
    const itemsQuery = query(
      collection(db, 'items'),
      where('status', 'in', ['approved', 'pending', 'rejected']),
      limit(120)
    );
    const unsub = onSnapshot(
      itemsQuery,
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => d.data() as MediaItem)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setState((prev) => ({ ...prev, items: list }));
        }
      },
      (err) => {
        console.error('Firestore items listener error:', err);
      }
    );
    return () => unsub();
  }, []);

  // 5. Real-time listener: /reactions
  useEffect(() => {
    const reactionsQuery = query(
      collection(db, 'reactions'),
      where('createdAt', '>', 0),
      orderBy('createdAt', 'desc'),
      limit(12)
    );

    const unsub = onSnapshot(
      reactionsQuery,
      (snap) => {
        if (!reactionsInitializedRef.current) {
          snap.docs.forEach((d) => seenReactionsRef.current.add(d.id));
          reactionsInitializedRef.current = true;
          return;
        }
        snap.docChanges().forEach((change) => {
          if (change.type === 'added' && !seenReactionsRef.current.has(change.doc.id)) {
            seenReactionsRef.current.add(change.doc.id);
            const rx = change.doc.data() as LiveReaction;
            pushReaction(rx);
          }
        });
      },
      (err) => {
        console.error('Firestore reactions listener error:', err);
      }
    );

    return () => unsub();
  }, [pushReaction]);

  // Lightweight WebSocket purely for live connected-device count
  useEffect(() => {
    let active = true;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onmessage = (ev) => {
      if (!active) return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg?.type === 'clients:count' && typeof msg.payload?.connectedClients === 'number') {
          setState((prev) => ({ ...prev, connectedClients: msg.payload.connectedClients }));
        }
      } catch {
        // ignore
      }
    };
    return () => {
      active = false;
      ws.close();
    };
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<ProjectionSettings>) => {
      const nextSettings: ProjectionSettings = {
        ...stateRef.current.settings,
        ...patch,
      };
      setState((prev) => ({ ...prev, settings: nextSettings }));

      const configRef = doc(db, 'config', 'projection');
      const payload = sanitizeProjectionDoc(nextSettings, stateRef.current.reactionCount, {
        navSeq: navSeqRef.current,
        navDirection: navigateSignal.direction,
      });

      try {
        await setDoc(configRef, payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'config/projection');
      }
    },
    [navigateSignal.direction]
  );

  const uploadVideoFile = useCallback(
    async (file: File, kind: 'background' | 'clip' = 'clip'): Promise<string> => {
      return uploadVideoFileToStorage(file, kind);
    },
    []
  );

  const uploadImageDataUrl = useCallback(async (imageDataUrl: string): Promise<string> => {
    return uploadImageDataUrlToStorage(imageDataUrl);
  }, []);

  const submitItem = useCallback(
    async (payload: {
      author: string;
      message: string;
      imageDataUrl?: string;
      videoUrl?: string;
      albumId: string;
      forceApprove?: boolean;
      guestTier?: GuestTier;
      hideAuthorOnScreen?: boolean;
    }): Promise<MediaItem> => {
      const cleanAuthor = resolveGuestAuthor(payload.author);
      const isNormalGuest = payload.guestTier === 'normal';
      const cleanMessage = isNormalGuest ? '' : payload.message.trim().slice(0, 220);

      let imageUrl: string | undefined;
      if (payload.imageDataUrl && payload.imageDataUrl.startsWith('data:image/')) {
        imageUrl = await uploadImageDataUrl(payload.imageDataUrl);
      }

      const videoUrl = payload.videoUrl?.trim() || undefined;
      if (!imageUrl && !videoUrl && !cleanMessage) {
        throw new Error('Subí una foto, un video o escribí un mensaje.');
      }

      const targetAlbumId = stateRef.current.albums.some((a) => a.id === payload.albumId)
        ? payload.albumId
        : stateRef.current.albums[0]?.id || 'album-envivo';

      const status: ModerationStatus =
        payload.forceApprove || stateRef.current.settings.moderationMode === 'auto'
          ? 'approved'
          : 'pending';

      const newItem: MediaItem = {
        id: makeId('item'),
        albumId: targetAlbumId,
        type: videoUrl ? 'video' : imageUrl ? 'photo' : 'message',
        ...(imageUrl ? { imageUrl } : {}),
        ...(videoUrl ? { videoUrl } : {}),
        author: cleanAuthor,
        message: cleanMessage,
        status,
        createdAt: new Date().toISOString(),
        likes: 0,
        ...(payload.guestTier ? { guestTier: payload.guestTier } : {}),
        ...(typeof payload.hideAuthorOnScreen === 'boolean'
          ? { hideAuthorOnScreen: payload.hideAuthorOnScreen }
          : isNormalGuest
          ? { hideAuthorOnScreen: true }
          : {}),
      };

      try {
        await setDoc(doc(db, 'items', newItem.id), sanitizeMediaItemDoc(newItem));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `items/${newItem.id}`);
      }

      setState((prev) => ({
        ...prev,
        items: upsertItemIdempotent(prev.items, newItem),
      }));

      return newItem;
    },
    [uploadImageDataUrl]
  );

  const moderateItem = useCallback(
    async (id: string, status: ModerationStatus) => {
      const current = stateRef.current.items.find((i) => i.id === id);
      if (!current) return;

      const updated: MediaItem = { ...current, status };
      setState((prev) => ({
        ...prev,
        items: upsertItemIdempotent(prev.items, updated),
      }));

      try {
        await updateDoc(doc(db, 'items', id), { status });
        if (stateRef.current.settings.spotlightItemId === id && status !== 'approved') {
          await updateSettings({ spotlightItemId: null });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `items/${id}`);
      }
    },
    [updateSettings]
  );

  const likeItem = useCallback(async (id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? { ...i, likes: (i.likes || 0) + 1 } : i)),
    }));

    try {
      await updateDoc(doc(db, 'items', id), { likes: increment(1) });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `items/${id}`);
    }
  }, []);

  const moveItemAlbum = useCallback(async (id: string, albumId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === id ? { ...i, albumId } : i)),
    }));

    try {
      await updateDoc(doc(db, 'items', id), { albumId });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `items/${id}`);
    }
  }, []);

  const deleteItem = useCallback(
    async (id: string) => {
      const existingItem = stateRef.current.items.find((i) => i.id === id);
      setState((prev) => ({
        ...prev,
        items: prev.items.filter((i) => i.id !== id),
      }));

      try {
        await deleteDoc(doc(db, 'items', id));
        if (existingItem?.imageUrl) {
          void deleteFromFirebaseStorage(existingItem.imageUrl);
        }
        if (existingItem?.videoUrl) {
          void deleteFromFirebaseStorage(existingItem.videoUrl);
        }
        if (stateRef.current.settings.spotlightItemId === id) {
          await updateSettings({ spotlightItemId: null });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `items/${id}`);
      }
    },
    [updateSettings]
  );

  const createAlbum = useCallback(
    async (name: string, description: string, kind: AlbumKind = 'curated'): Promise<Album> => {
      const cleanName = name.trim().slice(0, 48);
      if (!cleanName) throw new Error('Ingresá un nombre para el álbum.');
      const album: Album = {
        id: makeId('album'),
        name: cleanName,
        description: description.trim().slice(0, 140) || 'Álbum personalizado del evento Everest.',
        kind,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({ ...prev, albums: [...prev.albums, album] }));

      try {
        await setDoc(doc(db, 'albums', album.id), album);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `albums/${album.id}`);
      }
      return album;
    },
    []
  );

  const deleteAlbum = useCallback(
    async (id: string) => {
      if (id === 'album-envivo') return;

      setState((prev) => ({
        ...prev,
        albums: prev.albums.filter((a) => a.id !== id),
      }));

      try {
        await deleteDoc(doc(db, 'albums', id));
        if (stateRef.current.settings.activeAlbumId === id) {
          await updateSettings({ activeAlbumId: 'album-envivo' });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `albums/${id}`);
      }
    },
    [updateSettings]
  );

  const sendReaction = useCallback(
    async (emoji: string, author?: string) => {
      const validEmoji = ALLOWED_EMOJIS.includes(emoji) ? emoji : '👏';
      const reaction: LiveReaction = {
        id: makeId('rx'),
        emoji: validEmoji,
        ...(author?.trim() ? { author: author.trim().slice(0, 28) } : {}),
        x: 10 + Math.round(Math.random() * 80),
        createdAt: Date.now(),
      };

      seenReactionsRef.current.add(reaction.id);
      pushReaction(reaction);
      setState((prev) => ({ ...prev, reactionCount: prev.reactionCount + 1 }));

      try {
        await setDoc(doc(db, 'reactions', reaction.id), reaction);
        await updateDoc(doc(db, 'config', 'projection'), {
          reactionCount: increment(1),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reactions/${reaction.id}`);
      }
    },
    [pushReaction]
  );

  const navigateProjection = useCallback(async (direction: 'next' | 'prev') => {
    const nextSeq = navSeqRef.current + 1;
    navSeqRef.current = nextSeq;
    setNavigateSignal({ direction, seq: nextSeq });

    try {
      await setDoc(
        doc(db, 'config', 'projection'),
        sanitizeProjectionDoc(stateRef.current.settings, stateRef.current.reactionCount, {
          navSeq: nextSeq,
          navDirection: direction,
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'config/projection');
    }
  }, []);

  return {
    state,
    loading,
    error,
    reactions,
    navigateSignal,
    updateSettings,
    uploadVideoFile,
    submitItem,
    moderateItem,
    likeItem,
    moveItemAlbum,
    deleteItem,
    createAlbum,
    deleteAlbum,
    sendReaction,
    navigateProjection,
  };
}

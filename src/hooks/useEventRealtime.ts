import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Album,
  AlbumKind,
  EventState,
  LiveReaction,
  MediaItem,
  ModerationStatus,
  ProjectionSettings,
  ServerWsMessage,
} from '../types/event';
import { upsertItemIdempotent } from '../utils/projectionLogic';

export interface NavigateSignal {
  direction: 'next' | 'prev';
  seq: number;
}

const DEFAULT_SETTINGS: ProjectionSettings = {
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
  spotlightItemId: null,
};

export function useEventRealtime() {
  const [state, setState] = useState<EventState>({
    albums: [],
    items: [],
    settings: DEFAULT_SETTINGS,
    connectedClients: 1,
    reactionCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<LiveReaction[]>([]);
  const [navigateSignal, setNavigateSignal] = useState<NavigateSignal>({ direction: 'next', seq: 0 });
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const pushReaction = useCallback((reaction: LiveReaction) => {
    setReactions((prev) => [...prev.slice(-24), reaction]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 4300);
  }, []);

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Error al conectar con el servidor del evento.');
      const data: EventState = await res.json();
      setState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el estado del evento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialState();

    let active = true;
    let attempts = 0;

    function connectWs() {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        attempts = 0;
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const msg = JSON.parse(event.data) as ServerWsMessage;
          switch (msg.type) {
            case 'sync':
              setState(msg.payload);
              setLoading(false);
              break;
            case 'item:created':
              setState((prev) => ({
                ...prev,
                items: upsertItemIdempotent(prev.items, msg.payload),
              }));
              break;
            case 'item:updated':
              setState((prev) => ({
                ...prev,
                items: upsertItemIdempotent(prev.items, msg.payload),
              }));
              break;
            case 'item:deleted':
              setState((prev) => ({
                ...prev,
                items: prev.items.filter((i) => i.id !== msg.payload.id),
              }));
              break;
            case 'album:created':
              setState((prev) => {
                if (prev.albums.some((a) => a.id === msg.payload.id)) return prev;
                return { ...prev, albums: [...prev.albums, msg.payload] };
              });
              break;
            case 'album:deleted':
              setState((prev) => ({
                ...prev,
                albums: prev.albums.filter((a) => a.id !== msg.payload.id),
              }));
              break;
            case 'settings:updated':
              setState((prev) => ({ ...prev, settings: msg.payload }));
              break;
            case 'reaction:burst':
              setState((prev) => ({ ...prev, reactionCount: msg.payload.reactionCount }));
              pushReaction(msg.payload.reaction);
              break;
            case 'projection:navigate':
              setNavigateSignal((prev) => ({
                direction: msg.payload.direction,
                seq: prev.seq + 1,
              }));
              break;
            case 'clients:count':
              setState((prev) => ({
                ...prev,
                connectedClients: msg.payload.connectedClients,
              }));
              break;
          }
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        const delay = Math.min(5000, 700 * Math.pow(1.6, attempts));
        attempts += 1;
        reconnectTimerRef.current = window.setTimeout(connectWs, delay);
      };
    }

    connectWs();

    return () => {
      active = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [fetchInitialState, pushReaction]);

  const updateSettings = useCallback(async (patch: Partial<ProjectionSettings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated: ProjectionSettings = await res.json();
      setState((prev) => ({ ...prev, settings: updated }));
    }
  }, []);

  const uploadVideoFile = useCallback(
    async (file: File, kind: 'background' | 'clip' = 'clip'): Promise<string> => {
      const contentType = file.type || 'video/mp4';
      const res = await fetch(`/api/upload-video?kind=${kind}`, {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo subir el video.');
      }
      return data.videoUrl as string;
    },
    []
  );

  const submitItem = useCallback(
    async (payload: {
      author: string;
      message: string;
      imageDataUrl?: string;
      videoUrl?: string;
      albumId: string;
      forceApprove?: boolean;
    }): Promise<MediaItem> => {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo enviar tu publicación.');
      }
      setState((prev) => ({
        ...prev,
        items: upsertItemIdempotent(prev.items, data),
      }));
      return data as MediaItem;
    },
    []
  );

  const moderateItem = useCallback(async (id: string, status: ModerationStatus) => {
    const res = await fetch(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const updated: MediaItem = await res.json();
      setState((prev) => ({
        ...prev,
        items: upsertItemIdempotent(prev.items, updated),
      }));
    }
  }, []);

  const likeItem = useCallback(async (id: string) => {
    const res = await fetch(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incrementLike: true }),
    });
    if (res.ok) {
      const updated: MediaItem = await res.json();
      setState((prev) => ({
        ...prev,
        items: upsertItemIdempotent(prev.items, updated),
      }));
    }
  }, []);

  const moveItemAlbum = useCallback(async (id: string, albumId: string) => {
    const res = await fetch(`/api/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ albumId }),
    });
    if (res.ok) {
      const updated: MediaItem = await res.json();
      setState((prev) => ({
        ...prev,
        items: upsertItemIdempotent(prev.items, updated),
      }));
    }
  }, []);

  const deleteItem = useCallback(async (id: string) => {
    const res = await fetch(`/api/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setState((prev) => ({
        ...prev,
        items: prev.items.filter((i) => i.id !== id),
      }));
    }
  }, []);

  const createAlbum = useCallback(
    async (name: string, description: string, kind: AlbumKind = 'curated'): Promise<Album> => {
      const res = await fetch('/api/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, kind }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear el álbum.');
      setState((prev) =>
        prev.albums.some((a) => a.id === data.id)
          ? prev
          : { ...prev, albums: [...prev.albums, data] }
      );
      return data as Album;
    },
    []
  );

  const deleteAlbum = useCallback(async (id: string) => {
    const res = await fetch(`/api/albums/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setState((prev) => ({
        ...prev,
        albums: prev.albums.filter((a) => a.id !== id),
      }));
    }
  }, []);

  const sendReaction = useCallback(async (emoji: string, author?: string) => {
    await fetch('/api/reactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji, author }),
    });
  }, []);

  const navigateProjection = useCallback(async (direction: 'next' | 'prev') => {
    await fetch('/api/projection/navigate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction }),
    });
  }, []);

  return {
    state,
    loading,
    wsConnected,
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

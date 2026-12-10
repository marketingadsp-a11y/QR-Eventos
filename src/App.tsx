import { useEffect, useMemo, useState } from 'react';
import { MonitorPlay } from 'lucide-react';
import type { AppView, GuestTier } from './types/event';
import { useEventRealtime } from './hooks/useEventRealtime';
import {
  isProtectedOrganizerView,
  readOrganizerUnlockedSession,
  writeOrganizerUnlockedSession,
} from './utils/accessGate';
import { parseGuestTierParam } from './utils/projectionLogic';
import { ControlDashboard } from './components/ControlDashboard';
import { ProjectionStage } from './components/ProjectionStage';
import { GuestPortal } from './components/GuestPortal';
import { QrPosterKit } from './components/QrPosterKit';
import { OrganizerPinGate } from './components/OrganizerPinGate';

const EVEREST_LOGO = '/assets/aistudio/everest-correo-2_3d65918a.png';

function parseViewFromUrl(): AppView {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('vista');
  if (raw === 'oficina') return 'invitado';
  if (raw === 'proyeccion' || raw === 'invitado' || raw === 'qr' || raw === 'control') {
    return raw;
  }
  return 'control';
}

function parseGuestTierFromUrl(): GuestTier {
  const params = new URLSearchParams(window.location.search);
  if (params.get('vista') === 'oficina') return 'premium';
  return parseGuestTierParam(params.get('tipo'));
}

function isStandaloneQrMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('vista') === 'oficina' ||
    (params.get('vista') === 'invitado' && params.get('modo') === 'qr')
  );
}

export default function App() {
  const [view, setView] = useState<AppView>(() => parseViewFromUrl());
  const [guestTier, setGuestTier] = useState<GuestTier>(() => parseGuestTierFromUrl());
  const [standaloneQr, setStandaloneQr] = useState<boolean>(() => isStandaloneQrMode());
  const [organizerUnlocked, setOrganizerUnlocked] = useState<boolean>(() =>
    readOrganizerUnlockedSession()
  );

  const {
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
    deleteItem,
    createAlbum,
    deleteAlbum,
    sendReaction,
    navigateProjection,
  } = useEventRealtime();

  const navigateTo = (nextView: AppView, nextTier?: GuestTier) => {
    setView(nextView);
    setStandaloneQr(false);
    const resolvedTier: GuestTier = nextView === 'invitado' ? nextTier || 'normal' : 'normal';
    setGuestTier(resolvedTier);
    const url = new URL(window.location.href);
    url.searchParams.delete('modo');
    url.searchParams.delete('tipo');
    if (nextView === 'control') {
      url.searchParams.delete('vista');
    } else if (nextView === 'invitado' && resolvedTier === 'premium') {
      url.searchParams.set('vista', 'oficina');
    } else {
      url.searchParams.set('vista', nextView);
    }
    window.history.pushState({}, '', url.toString());
  };

  const handleUnlockOrganizer = () => {
    writeOrganizerUnlockedSession(true);
    setOrganizerUnlocked(true);
  };

  const handleLockOrganizer = () => {
    writeOrganizerUnlockedSession(false);
    setOrganizerUnlocked(false);
  };

  useEffect(() => {
    const onPopState = () => {
      setView(parseViewFromUrl());
      setGuestTier(parseGuestTierFromUrl());
      setStandaloneQr(isStandaloneQrMode());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const { guestUrl, guestPremiumUrl, projectionUrl } = useMemo(() => {
    const origin = window.location.origin;
    return {
      guestUrl: `${origin}/?vista=invitado&modo=qr`,
      guestPremiumUrl: `${origin}/?vista=oficina`,
      projectionUrl: `${origin}/?vista=proyeccion`,
    };
  }, []);

  // Protect Panel, Proyección, and Código QR behind the 4-digit numeric organizer code (0120)
  if (isProtectedOrganizerView(view) && !organizerUnlocked) {
    const targetLabel =
      view === 'proyeccion'
        ? 'Pantalla de Proyección'
        : view === 'qr'
        ? 'Kit de Código QR'
        : 'Panel de Control Everest';

    return (
      <OrganizerPinGate
        targetLabel={targetLabel}
        onUnlock={handleUnlockOrganizer}
        onGoToGuestPortal={() => navigateTo('invitado')}
      />
    );
  }

  // Pure fullscreen live projection mode (no app chrome)
  if (view === 'proyeccion') {
    return (
      <ProjectionStage
        items={state.items}
        albums={state.albums}
        settings={state.settings}
        reactions={reactions}
        navigateSignal={navigateSignal}
        guestUrl={guestUrl}
        onExitProjection={() => navigateTo('control')}
        onTogglePause={() => updateSettings({ isPaused: !state.settings.isPaused })}
        onNavigate={(dir) => navigateProjection(dir)}
        onClearSpotlight={() => updateSettings({ spotlightItemId: null })}
      />
    );
  }

  const hideTopChrome = standaloneQr || view === 'invitado';

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#071120] text-slate-100">
      {/* Clean 3-Zone Top Bar Contract (always hidden inside Guest Portal and locked sessions) */}
      {!hideTopChrome && (
        <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#071120]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-3 sm:gap-8 sm:px-6 lg:px-8">
            {/* Zone 1: Brand Wordmark */}
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('control');
              }}
              className="flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#EAB308]"
              aria-label="Everest Live inicio"
            >
              <img
                src={EVEREST_LOGO}
                alt="Everest Soluciones Financieras"
                className="h-6 w-auto object-contain sm:h-8"
                referrerPolicy="no-referrer"
              />
            </a>

            {/* Zone 2: Concise single-line text navigation links */}
            <nav
              aria-label="Navegación principal"
              className="flex items-center gap-3 text-xs font-medium sm:gap-7 sm:text-sm"
            >
              {(
                [
                  { id: 'control', label: 'Panel' },
                  { id: 'proyeccion', label: 'Proyección' },
                  { id: 'invitado', label: 'Invitados' },
                  { id: 'qr', label: 'QR' },
                ] as const
              ).map((nav) => {
                const active = view === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => navigateTo(nav.id)}
                    className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'text-[#F3C63F]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {nav.label === 'QR' ? (
                      <>
                        <span className="sm:hidden">QR</span>
                        <span className="hidden sm:inline">Código QR</span>
                      </>
                    ) : (
                      nav.label
                    )}
                    {active && (
                      <span className="absolute inset-x-0 -bottom-[21px] h-0.5 bg-[#EAB308]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Single Primary Action */}
            <div className="hidden shrink-0 md:flex items-center">
              <button
                type="button"
                onClick={() => navigateTo('proyeccion')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#EAB308] px-4 py-2 text-xs font-semibold text-[#071224] hover:bg-[#F3C63F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MonitorPlay className="h-3.5 w-3.5" />
                Proyectar ahora
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main View Content */}
      <main>
        {loading && state.items.length === 0 ? (
          <div className="mx-auto max-w-[1440px] px-6 py-16 text-center text-sm text-slate-400">
            Cargando estudio de proyección Everest…
          </div>
        ) : error && state.items.length === 0 ? (
          <div className="mx-auto max-w-lg px-6 py-16 text-center">
            <p className="text-sm font-medium text-rose-300">{error}</p>
          </div>
        ) : view === 'invitado' ? (
          <GuestPortal
            albums={state.albums}
            items={state.items}
            settings={state.settings}
            reactionCount={state.reactionCount}
            standalone={hideTopChrome}
            tier={guestTier}
            onUploadVideoFile={uploadVideoFile}
            onSubmitItem={submitItem}
            onSendReaction={sendReaction}
            onLikeItem={likeItem}
          />
        ) : view === 'qr' ? (
          <QrPosterKit
            guestUrl={guestUrl}
            guestPremiumUrl={guestPremiumUrl}
            projectionUrl={projectionUrl}
            settings={state.settings}
            onOpenGuestPortal={(targetTier) => navigateTo('invitado', targetTier)}
          />
        ) : (
          <ControlDashboard
            state={state}
            reactions={reactions}
            navigateSignal={navigateSignal}
            guestUrl={guestUrl}
            onOpenFullscreenProjection={() => navigateTo('proyeccion')}
            onLockOrganizer={handleLockOrganizer}
            onUpdateSettings={updateSettings}
            onUploadVideoFile={uploadVideoFile}
            onModerateItem={moderateItem}
            onDeleteItem={deleteItem}
            onSubmitItem={submitItem}
            onCreateAlbum={createAlbum}
            onDeleteAlbum={deleteAlbum}
            onSendReaction={sendReaction}
            onNavigateProjection={navigateProjection}
          />
        )}
      </main>
    </div>
  );
}

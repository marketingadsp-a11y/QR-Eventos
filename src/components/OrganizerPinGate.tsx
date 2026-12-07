import { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, QrCode, ShieldCheck } from 'lucide-react';
import {
  ORGANIZER_PIN_LENGTH,
  sanitizePinInput,
  verifyOrganizerPin,
} from '../utils/accessGate';

const EVEREST_LOGO = '/assets/aistudio/everest-correo-2_3d65918a.png';
const EVARISTO_IMG = '/assets/aistudio/descarga__2__4357d661.jpeg';

interface OrganizerPinGateProps {
  targetLabel: string;
  onUnlock: () => void;
  onGoToGuestPortal: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function OrganizerPinGate({
  targetLabel,
  onUnlock,
  onGoToGuestPortal,
}: OrganizerPinGateProps) {
  const [digits, setDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);

  const attemptVerify = useCallback(
    (candidate: string) => {
      const clean = sanitizePinInput(candidate);
      if (clean.length < ORGANIZER_PIN_LENGTH) return;
      if (verifyOrganizerPin(clean)) {
        setErrorMsg(null);
        onUnlock();
      } else {
        setErrorMsg('Código incorrecto. Intentá nuevamente.');
        setShakeSeq((s) => s + 1);
        window.setTimeout(() => {
          setDigits('');
        }, 380);
      }
    },
    [onUnlock]
  );

  const appendDigit = useCallback(
    (d: string) => {
      setErrorMsg(null);
      setDigits((prev) => {
        if (prev.length >= ORGANIZER_PIN_LENGTH) return prev;
        const next = sanitizePinInput(`${prev}${d}`);
        if (next.length === ORGANIZER_PIN_LENGTH) {
          window.setTimeout(() => attemptVerify(next), 90);
        }
        return next;
      });
    },
    [attemptVerify]
  );

  const handleBackspace = useCallback(() => {
    setErrorMsg(null);
    setDigits((prev) => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    setErrorMsg(null);
    setDigits('');
  }, []);

  // Full desktop keyboard support (0-9, Backspace, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, handleBackspace, handleClear]);

  return (
    <div
      data-testid="organizer-pin-gate"
      className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[#071120] px-4 py-8 text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 75% 50% at 50% 0%, rgba(28, 63, 122, 0.35), transparent 72%), radial-gradient(ellipse 50% 40% at 85% 95%, rgba(234, 179, 8, 0.10), transparent 70%)',
      }}
    >
      <div className="w-full max-w-sm rounded-3xl border border-white/12 bg-[#0B172A]/95 p-6 shadow-2xl sm:p-7">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <img
            src={EVEREST_LOGO}
            alt="Everest Soluciones Financieras"
            className="h-8 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="mt-4 flex items-center gap-3">
            <div className="h-12 w-12 overflow-hidden rounded-2xl border border-[#EAB308]/55 shadow-md">
              <img
                src={EVARISTO_IMG}
                alt="Evaristo anfitrión Everest"
                className="h-full w-full object-cover object-top"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="text-left">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F3C63F]">
                <Lock className="h-3.5 w-3.5" />
                <span>Acceso restringido</span>
              </div>
              <h1 className="font-serif-display text-lg font-semibold leading-tight text-white">
                {targetLabel}
              </h1>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            Ingresá el código numérico de 4 dígitos para configurar el evento o abrir la proyección.
          </p>
        </div>

        {/* 4 Numeric Digit Slots */}
        <div
          key={shakeSeq}
          role="group"
          aria-label="Código numérico de 4 dígitos"
          className={`mt-6 flex items-center justify-center gap-3 ${
            shakeSeq > 0 ? 'animate-pin-shake' : ''
          }`}
        >
          {Array.from({ length: ORGANIZER_PIN_LENGTH }, (_, idx) => {
            const filled = idx < digits.length;
            const active = idx === digits.length;
            return (
              <div
                key={idx}
                data-testid={`pin-slot-${idx}`}
                className={`flex h-14 w-12 items-center justify-center rounded-xl border text-xl font-bold transition-colors ${
                  errorMsg
                    ? 'border-rose-500/80 bg-rose-500/10 text-rose-300'
                    : filled
                    ? 'border-[#EAB308] bg-[#EAB308]/15 text-[#F3C63F]'
                    : active
                    ? 'border-[#EAB308]/60 bg-[#081222]'
                    : 'border-white/12 bg-[#081222]'
                }`}
              >
                {filled ? (
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full bg-[#EAB308]"
                  />
                ) : (
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-slate-600" />
                )}
              </div>
            );
          })}
        </div>

        {/* Status / Error Message */}
        <div className="mt-3 min-h-[20px] text-center">
          {errorMsg ? (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {errorMsg}
            </p>
          ) : (
            <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" />
              Solo código numérico
            </p>
          )}
        </div>

        {/* Tactile 0-9 Numeric Keypad */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {KEYPAD_KEYS.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => appendDigit(num)}
              aria-label={`Dígito ${num}`}
              className="font-mono-tabular flex min-h-[54px] items-center justify-center rounded-2xl border border-white/10 bg-[#10203A] text-xl font-semibold text-white transition-transform hover:border-[#EAB308]/45 hover:bg-[#172C4D] active:scale-95 cursor-pointer"
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            aria-label="Limpiar código"
            className="flex min-h-[54px] items-center justify-center rounded-2xl border border-white/10 bg-[#081222] text-xs font-medium text-slate-300 transition-colors hover:bg-[#10203A] hover:text-white active:scale-95 cursor-pointer"
          >
            Limpiar
          </button>

          <button
            type="button"
            onClick={() => appendDigit('0')}
            aria-label="Dígito 0"
            className="font-mono-tabular flex min-h-[54px] items-center justify-center rounded-2xl border border-white/10 bg-[#10203A] text-xl font-semibold text-white transition-transform hover:border-[#EAB308]/45 hover:bg-[#172C4D] active:scale-95 cursor-pointer"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Borrar último dígito"
            className="flex min-h-[54px] items-center justify-center rounded-2xl border border-white/10 bg-[#081222] text-slate-300 transition-colors hover:bg-[#10203A] hover:text-white active:scale-95 cursor-pointer"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Escape to Guest Portal */}
        <div className="mt-6 border-t border-white/10 pt-4 text-center">
          <button
            type="button"
            onClick={onGoToGuestPortal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#EAB308]/35 bg-[#EAB308]/10 px-4 py-2.5 text-xs font-semibold text-[#F3C63F] transition-colors hover:bg-[#EAB308]/20 cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            ¿Sos invitado? Entrá al Portal de Fotos
          </button>
        </div>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import {
  ORGANIZER_PIN_LENGTH,
  sanitizePinInput,
  verifyOrganizerPin,
} from '../utils/accessGate';

const EVEREST_LOGO = '/assets/aistudio/everest-correo-2_3d65918a.png';

interface OrganizerPinGateProps {
  targetLabel?: string;
  onUnlock: () => void;
  onGoToGuestPortal?: () => void;
}

export function OrganizerPinGate({ onUnlock }: OrganizerPinGateProps) {
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [shakeSeq, setShakeSeq] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizePinInput(code);
    if (verifyOrganizerPin(clean)) {
      setInvalid(false);
      onUnlock();
      return;
    }

    setInvalid(true);
    setShakeSeq((s) => s + 1);
    setCode('');
    inputRef.current?.focus();
  };

  return (
    <div
      data-testid="organizer-pin-gate"
      className="flex min-h-[100dvh] w-full items-center justify-center bg-[#071120] px-5 text-slate-100"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 65% 45% at 50% 0%, rgba(28, 63, 122, 0.28), transparent 72%)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        key={shakeSeq}
        className={`w-full max-w-[300px] rounded-2xl border border-white/10 bg-[#0B172A]/95 p-7 shadow-2xl ${
          shakeSeq > 0 ? 'animate-pin-shake' : ''
        }`}
      >
        <div className="mb-7 flex justify-center">
          <img
            src={EVEREST_LOGO}
            alt="Everest"
            className="h-7 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
        </div>

        <input
          ref={inputRef}
          id="organizer-pin-input"
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={ORGANIZER_PIN_LENGTH}
          autoComplete="one-time-code"
          autoFocus
          aria-label="Código de acceso"
          value={code}
          onChange={(e) => {
            const clean = sanitizePinInput(e.target.value);
            setCode(clean);
            if (invalid) setInvalid(false);
          }}
          placeholder="Código"
          className={`font-mono-tabular min-h-[48px] w-full rounded-xl border bg-[#071120] px-4 text-center text-[16px] text-white placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none transition-colors ${
            code.length > 0 ? 'tracking-[0.55em]' : 'tracking-normal'
          } ${
            invalid
              ? 'border-rose-500/80 focus:border-rose-400'
              : 'border-white/12 focus:border-[#EAB308]'
          }`}
        />

        {invalid && (
          <p role="alert" className="mt-2.5 text-center text-xs text-rose-400">
            Código incorrecto
          </p>
        )}

        <button
          type="submit"
          className="mt-4 flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#EAB308] text-sm font-semibold text-[#071224] transition-colors hover:bg-[#F3C63F] active:scale-[0.99] cursor-pointer"
        >
          Entrar
        </button>
      </form>
    </div>
  );
}

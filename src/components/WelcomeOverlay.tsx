import { UserAvatar } from './UserAvatar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';

const FLAG = 'neuro_welcome_pending';

export function markWelcomePending() {
  try { sessionStorage.setItem(FLAG, '1'); } catch { /* ignore */ }
}

export const WelcomeOverlay: React.FC = () => {
  const { currentUser } = useApp();
  const { i18n } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const userId = currentUser?.id;

  useEffect(() => {
    if (!userId) return;
    let pending = false;
    try { pending = sessionStorage.getItem(FLAG) === '1'; } catch { /* ignore */ }
    if (!pending) return;
    try { sessionStorage.removeItem(FLAG); } catch { /* ignore */ }

    setLeaving(false);
    setVisible(true);
  }, [userId]);

  useEffect(() => {
    if (!visible || !userId) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      const t = window.setTimeout(() => setVisible(false), 1400);
      return () => window.clearTimeout(t);
    }
    const t1 = window.setTimeout(() => setLeaving(true), 1700);
    const t2 = window.setTimeout(() => setVisible(false), 2200);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [visible, userId]);

  if (!visible || !currentUser) return null;

  const lang = (i18n.resolvedLanguage || i18n.language || 'es').slice(0, 2);
  const greeting = lang === 'pt' ? 'Bem-vindo' : lang === 'en' ? 'Welcome' : 'Bienvenido';
  const subtitle = lang === 'pt' ? 'Bom ter você de volta.' : lang === 'en' ? 'Good to have you back.' : 'Qué gusto tenerte de vuelta.';
  const name = currentUser.name || '';

  const close = () => { setLeaving(true); window.setTimeout(() => setVisible(false), 260); };

  return (
    <div
      className={`fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] transition-opacity duration-500 motion-reduce:transition-none ${leaving ? 'opacity-0' : 'opacity-100'}`}
      onClick={close}
      role="status"
      aria-live="polite"
    >
      <div
        className={`welcome-animate mx-4 flex w-full max-w-sm flex-col items-center rounded-3xl border border-white/70 bg-white/95 px-8 py-8 text-center shadow-[0_20px_60px_rgba(15,23,42,0.18)] transition-all duration-500 motion-reduce:transition-none ${leaving ? 'translate-y-2 scale-[0.98]' : 'translate-y-0 scale-100'}`}
        style={{ animation: leaving ? undefined : 'welcome-in 520ms cubic-bezier(.16,1,.3,1) both' }}
      >
        <div className="relative mb-5">
          <UserAvatar
            user={currentUser}
            className="welcome-avatar h-24 w-24 border-4 border-white text-3xl shadow-md ring-1 ring-slate-200"
          />
        </div>
        <p className="text-[13px] font-medium tracking-wide text-[#1E4A5C]">{greeting}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{name}</h2>
        <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
      </div>
      <style>{`
        @keyframes welcome-in {
          from { opacity: 0; transform: translateY(14px) scale(.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .welcome-avatar { animation: welcome-photo-in 650ms ease-out both; }
        @keyframes welcome-photo-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .welcome-animate, .welcome-avatar { animation: none !important; transition: none !important; }
        }
      `}</style>
    </div>
  );
};

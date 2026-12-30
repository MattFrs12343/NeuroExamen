import { useTranslation } from 'react-i18next';
import { CalendarDays, Moon, PlusCircle, Sun, Sunset } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button } from './ui/button';

function getGreeting(name: string, t: ReturnType<typeof useTranslation>['t']) {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      text: t('dash_welcome_morning', { name }),
      Icon: Sun,
      palette: 'border-[#eee4d4] bg-gradient-to-r from-white to-[#fff4df] text-slate-900',
      iconCls: 'border-amber-200 bg-white/70 text-amber-700',
    };
  }
  if (hour >= 12 && hour < 19) {
    return {
      text: t('dash_welcome_afternoon', { name }),
      Icon: Sunset,
      palette: 'border-[#dce8ed] bg-gradient-to-r from-white to-[#e9f4f8] text-slate-900',
      iconCls: 'border-sky-100 bg-sky-50 text-sky-700',
    };
  }
  return {
    text: t('dash_welcome_evening', { name }),
    Icon: Moon,
    palette: 'border-[#e2e3ef] bg-gradient-to-r from-white to-[#eeeffa] text-slate-900',
    iconCls: 'border-indigo-100 bg-indigo-50 text-indigo-700',
  };
}

export function DashboardGreeting({ panel = false }: { panel?: boolean } = {}) {
  const { t, i18n } = useTranslation();
  const { currentUser, setActiveOrderForEdit, setCurrentView } = useApp();
  const doctorShortName = (() => {
    const raw = currentUser?.name ?? '';
    const clean = raw.replace(/^Dr[a]?\.\s*/i, '').trim();
    return clean.split(' ')[0] || raw;
  })();

  const greeting = getGreeting(doctorShortName, t);

  if (panel) {
    const today = new Date();
    const label = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
      weekday: 'long', day: 'numeric', month: 'long',
    }).format(today);
    return (
      <div className="panel-hero relative px-1 pb-4 pt-2 sm:px-2 sm:pb-6 sm:pt-1">
        <div className="relative z-10 max-w-2xl">
          <time className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/70 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm backdrop-blur-sm sm:mb-2 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:text-sm sm:shadow-none sm:backdrop-blur-0">
            <CalendarDays size={15} aria-hidden="true" className="text-primary/80" />
            <span className="inline-block first-letter:uppercase">{label}</span>
          </time>
          <h1 className="panel-hero-title break-words text-[1.75rem] font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-[2.3rem]">{greeting.text}</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">{t('panel_search_hint')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex shrink-0 flex-col gap-4 rounded-[1.5rem] border px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${greeting.palette}`}>
      <div className="flex items-center gap-4 min-w-0">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${greeting.iconCls}`}>
          <greeting.Icon size={22} aria-hidden="true" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{greeting.text}</h1>
        </div>
      </div>
      <Button
        onClick={() => { setActiveOrderForEdit(null); setCurrentView('new-order'); }}
        className="h-11 shrink-0 rounded-full bg-primary/10 px-5 text-sm text-primary shadow-none hover:bg-primary/15 motion-reduce:transform-none"
      >
        <PlusCircle size={18} strokeWidth={2} />
        {t('dash_new_order')}
      </Button>
    </div>
  );
}

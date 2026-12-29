import AppBar from '@mui/material/AppBar';
import IconButton from '@mui/material/IconButton';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { Menu, ChevronDown, User as UserIcon, LogOut, Globe, WifiOff, RefreshCw } from 'lucide-react';
import { cn } from '../lib/utils';

interface HeaderProps {
  onMenuToggle: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onMenuToggle }) => {
  const { currentUser, logout, setCurrentView, currentView, isOnline, isSyncing, pendingSyncCount } = useApp();
  const { t, i18n } = useTranslation();
  const [showMenu, setShowMenu] = useState(false);
  const [showLang, setShowLang] = useState(false);

  const viewTitles: Record<string, string> = {
    dashboard: t('nav_dashboard'),
    'patient-history': t('history_title'),
    orders: t('nav_orders'),
    'new-order': t('new_order_title'),
    profile: t('nav_profile'),
    patients: t('nav_patients'),
    recetas: t('nav_recetas_no_controladas'),
    'new-receta': t('new_receta_title'),
    'recetas-especiais': t('nav_recetas_controladas'),
    'new-receta-especial': t('new_receta_especial_title'),
    encaminhamentos: t('nav_encaminhamentos'),
    'new-encaminhamento': t('new_encaminhamento_title'),
    atestados: t('nav_atestados'),
    'new-atestado': t('new_atestado_title'),
    'formula-leite': t('nav_formula_leite'),
    'new-formula-leite': t('nav_formula_leite'),
    receituarios: t('nav_receituario'),
    'new-receituario': t('nav_receituario'),
    laudos: t('nav_laudos'),
    'new-laudo': t('nav_laudos'),
  };
  const currentTitle = viewTitles[currentView] ?? t('nav_dashboard');

  const initials = currentUser
    ? currentUser.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()
    : 'DR';

  const langs = [
    { code: 'pt', flag: '🇧🇷', label: 'Português' },
    { code: 'es', flag: '🇪🇸', label: 'Español' },
    { code: 'en', flag: '🇺🇸', label: 'English' },
  ];
  const currentLang = langs.find(l => l.code === i18n.language) ?? langs[0];

  return (
    <AppBar position="sticky" color="inherit" elevation={0} className="admin-header no-print">

      {/* Left: menu + section */}
      <div className="flex items-center gap-3 min-w-0">
        <IconButton
          onClick={onMenuToggle}
          className="admin-menu-toggle"
          aria-label="Menú"
        >
          <Menu size={20} />
        </IconButton>

        <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{currentTitle}</span>

        {(!isOnline || isSyncing || pendingSyncCount > 0) && (
          <div
            className={cn(
              'ml-1 hidden shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium sm:flex',
              !isOnline ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700',
            )}
          >
            {!isOnline ? <WifiOff size={13} /> : <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />}
            <span>
              {[
                !isOnline ? t('offline_banner_offline') : isSyncing ? t('offline_banner_syncing') : null,
                pendingSyncCount > 0 ? t('offline_banner_pending', { count: pendingSyncCount }) : null,
              ].filter(Boolean).join(' · ')}
            </span>
          </div>
        )}
      </div>

      {/* Right: lang + profile */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="relative">
          <button
            onClick={() => { setShowLang(!showLang); setShowMenu(false); }}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium',
              'text-slate-600 hover:bg-black/[0.04] active:bg-black/[0.06] transition-colors'
            )}
          >
            <Globe size={15} strokeWidth={1.75} className="text-slate-500" />
            <span className="hidden sm:block">{currentLang.label}</span>
            <span className="sm:hidden">{currentLang.flag}</span>
          </button>
          {showLang && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowLang(false)} />
              <div className="absolute right-0 top-full z-50 mt-2 w-44 overflow-hidden rounded-xl border border-black/[0.06] bg-white/90 shadow-lg shadow-black/5 backdrop-blur-sm animate-fade-in">
                <div className="p-1">
                  {langs.map(l => (
                    <button key={l.code}
                      onClick={() => { i18n.changeLanguage(l.code); setShowLang(false); }}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors',
                        i18n.language === l.code
                          ? 'bg-primary/10 text-primary font-medium'
                          : 'text-slate-700 hover:bg-black/[0.04]'
                      )}
                    >
                      <span>{l.flag}</span>
                      <span>{l.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mx-0.5 hidden h-5 w-px bg-black/[0.08] sm:block" />

        <div className="relative">
          <button
            onClick={() => { setShowMenu(!showMenu); setShowLang(false); }}
            className={cn(
              'flex items-center gap-2 rounded-lg py-1 pl-1 pr-2',
              'hover:bg-black/[0.04] active:bg-black/[0.06] transition-colors'
            )}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-slate-200 to-slate-300 text-[11px] font-semibold text-slate-700">
              {initials}
            </div>
            <span className="hidden max-w-[140px] truncate text-[13px] font-medium text-slate-700 sm:block">
              {currentUser?.name ?? ''}
            </span>
            <ChevronDown size={13} className="shrink-0 text-slate-400" />
          </button>

          {showMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
              <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-black/[0.06] bg-white/90 shadow-lg shadow-black/5 backdrop-blur-sm animate-fade-in">
                <div className="border-b border-black/[0.06] px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-b from-slate-200 to-slate-300 text-xs font-semibold text-slate-700">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-slate-900">{currentUser?.name}</p>
                      <p className="truncate text-xs text-slate-500">{currentUser?.email}</p>
                    </div>
                  </div>
                </div>
                <div className="p-1">
                  <button
                    onClick={() => { setCurrentView('profile'); setShowMenu(false); }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-slate-700 hover:bg-black/[0.04] transition-colors"
                  >
                    <UserIcon size={15} className="text-slate-500" />
                    {t('header_view_profile')}
                  </button>
                  <div className="mx-2 my-1 h-px bg-black/[0.06]" />
                  <button
                    onClick={() => { logout(); setShowMenu(false); }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <LogOut size={15} />
                    {t('logout')}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </AppBar>
  );
};

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import type { ViewType } from '../types';
import { LayoutDashboard, FileText, LogOut, X, Pill, ShieldAlert, Stethoscope, ChevronDown, FileCheck, Milk, NotebookPen, Scale } from 'lucide-react';
import ListItemButton from '@mui/material/ListItemButton';
import IconButton from '@mui/material/IconButton';
import { cn } from '../lib/utils';
import { ENC_PROFILES, ENC_PROFILE_KEYS } from '../data/encaminhamentoProfiles';
import cerebroLogo from '../assets/cerebro.svg';

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, setIsOpen }) => {
  const { currentView, setCurrentView, logout, activeEncProfile, setActiveEncProfile } = useApp();
  const { t } = useTranslation();
  const [encOpen, setEncOpen] = useState(false);
  const [recetasOpen, setRecetasOpen] = useState(false);

  const topItems = [
    { id: 'dashboard'     as ViewType, label: t('nav_dashboard'),     icon: LayoutDashboard },
    { id: 'orders'        as ViewType, label: t('nav_orders'),        icon: FileText },
  ];
  const bottomItems = [
    { id: 'atestados'     as ViewType, label: t('nav_atestados'),     icon: FileCheck },
    { id: 'formula-leite' as ViewType, label: t('nav_formula_leite'), icon: Milk },
    { id: 'receituarios'  as ViewType, label: t('nav_receituario'),   icon: NotebookPen },
    { id: 'laudos'        as ViewType, label: t('nav_laudos'),        icon: Scale },
  ];

  const isEncActive = currentView === 'encaminhamentos' || currentView === 'new-encaminhamento';
  const isActive = (id: ViewType) =>
    currentView === id ||
    (id === 'orders'    && currentView === 'new-order') ||
    (id === 'atestados' && currentView === 'new-atestado') ||
    (id === 'formula-leite' && currentView === 'new-formula-leite') ||
    (id === 'receituarios' && currentView === 'new-receituario') ||
    (id === 'laudos' && currentView === 'new-laudo');

  const encExpanded = encOpen || isEncActive;

  const openEncProfile = (key: (typeof ENC_PROFILE_KEYS)[number]) => {
    setActiveEncProfile(key);
    setCurrentView('encaminhamentos');
    setRecetasOpen(false);
    setIsOpen(false);
  };

  const isRecetasActive =
    currentView === 'recetas' || currentView === 'new-receta' ||
    currentView === 'recetas-especiais' || currentView === 'new-receta-especial';
  const recetasExpanded = recetasOpen || isRecetasActive;

  const recetasSubItems: { id: ViewType; label: string; icon: typeof Pill }[] = [
    { id: 'recetas',           label: t('nav_recetas_no_controladas_short'), icon: Pill },
    { id: 'recetas-especiais', label: t('nav_recetas_controladas_short'),    icon: ShieldAlert },
  ];

  const openRecetasView = (id: ViewType) => {
    setCurrentView(id);
    setEncOpen(false);
    setIsOpen(false);
  };

  return (
    <aside className="admin-sidebar flex h-full w-60 max-w-[calc(100vw-2rem)] flex-col">
        {/* ── Brand ─────────────────────────────────────────────────────── */}
        <div className="flex h-14 shrink-0 items-center justify-between px-4 border-b border-black/[0.06]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/80 shadow-sm ring-1 ring-black/[0.04]">
              <img src={cerebroLogo} alt="NeuroExames" className="h-5 w-5 object-contain" />
            </div>
            <div className="leading-tight">
              <p className="text-[13px] font-semibold tracking-tight text-slate-900">NeuroExames</p>
              <p className="text-[10px] font-medium text-slate-500">Medical Platform</p>
            </div>
          </div>
          {isOpen && (
            <IconButton aria-label={t('cancel')} onClick={() => setIsOpen(false)} size="small" className="admin-nav-close">
              <X size={18} />
            </IconButton>
          )}
        </div>

        {/* ── Navigation ────────────────────────────────────────────────── */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            Navegación
          </p>
          {topItems.map(({ id, label, icon: Icon }) => {
            const active = isActive(id);
            return (
              <ListItemButton component="button" type="button"
                key={id}
                selected={active}
                aria-current={active ? 'page' : undefined}
                onClick={() => { setCurrentView(id); setEncOpen(false); setRecetasOpen(false); setIsOpen(false); }}
                className={cn(
                  'relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium',
                  'transition-colors duration-150 group',
                  active
                    ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
                    : 'text-slate-600 hover:bg-black/[0.04] hover:text-slate-900'
                )}
              >
                <Icon
                  size={17}
                  strokeWidth={active ? 2.2 : 1.9}
                  className={cn(
                    'transition-colors',
                    active ? 'text-[#1E4A5C]' : 'text-slate-500 group-hover:text-slate-700'
                  )}
                />
                <span>{label}</span>
              </ListItemButton>
            );
          })}

          {/* ── Recetas — submenú controladas / no controladas ──────────── */}
          <div className="pt-0.5">
            <ListItemButton component="button" type="button"
              aria-expanded={recetasExpanded}
              selected={isRecetasActive}
              onClick={() => { setRecetasOpen(o => !o); setEncOpen(false); }}
              className={cn(
                'relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium',
                'transition-colors duration-150 group',
                isRecetasActive
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
                  : 'text-slate-600 hover:bg-black/[0.04] hover:text-slate-900'
              )}
            >
              <Pill
                size={17}
                strokeWidth={isRecetasActive ? 2.2 : 1.9}
                className={cn(
                  'transition-colors',
                  isRecetasActive ? 'text-[#1E4A5C]' : 'text-slate-500 group-hover:text-slate-700'
                )}
              />
              <span className="font-medium">{t('nav_recetas')}</span>
              <ChevronDown
                size={14}
                strokeWidth={2.2}
                className={cn(
                  'ml-auto transition-transform duration-200 text-slate-400',
                  recetasExpanded ? 'rotate-180' : ''
                )}
              />
            </ListItemButton>

            <div
              data-testid="recetas-submenu"
              inert={!recetasExpanded}
              className={cn(
                'grid transition-all duration-300 ease-out overflow-hidden',
                recetasExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              )}
            >
              <div className="min-h-0">
                <div className="mt-1 ml-5 space-y-0.5 border-l border-black/[0.08] pl-2.5">
                  {recetasSubItems.map(({ id, label, icon: SubIcon }) => {
                    const activeSub = currentView === id ||
                      (id === 'recetas' && currentView === 'new-receta') ||
                      (id === 'recetas-especiais' && currentView === 'new-receta-especial');
                    return (
                      <ListItemButton component="button" type="button"
                        key={id}
                        selected={activeSub}
                        aria-current={activeSub ? 'page' : undefined}
                        onClick={() => openRecetasView(id)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium',
                          'transition-colors duration-150',
                          activeSub
                            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
                            : 'text-slate-600 hover:bg-black/[0.04] hover:text-slate-900'
                        )}
                      >
                        <SubIcon
                          size={15}
                          strokeWidth={activeSub ? 2.2 : 1.9}
                          className={cn(
                            'transition-colors',
                            activeSub ? 'text-[#1E4A5C]' : 'text-slate-500'
                          )}
                        />
                        <span>{label}</span>
                      </ListItemButton>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {bottomItems.map(({ id, label, icon: Icon }) => {
            const active = isActive(id);
            return (
              <ListItemButton component="button" type="button"
                key={id}
                selected={active}
                aria-current={active ? 'page' : undefined}
                onClick={() => { setCurrentView(id); setEncOpen(false); setRecetasOpen(false); setIsOpen(false); }}
                className={cn(
                  'relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium',
                  'transition-colors duration-150 group',
                  active
                    ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
                    : 'text-slate-600 hover:bg-black/[0.04] hover:text-slate-900'
                )}
              >
                <Icon
                  size={17}
                  strokeWidth={active ? 2.2 : 1.9}
                  className={cn(
                    'transition-colors',
                    active ? 'text-[#1E4A5C]' : 'text-slate-500 group-hover:text-slate-700'
                  )}
                />
                <span>{label}</span>
              </ListItemButton>
            );
          })}

          {/* ── Encaminhamentos — submenú de clínicas ───────────────────── */}
          <div className="pt-0.5">
            <ListItemButton component="button" type="button"
              aria-expanded={encExpanded}
              selected={isEncActive}
              onClick={() => { setEncOpen(o => !o); setRecetasOpen(false); }}
              className={cn(
                'relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium',
                'transition-colors duration-150 group',
                isEncActive
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
                  : 'text-slate-600 hover:bg-black/[0.04] hover:text-slate-900'
              )}
            >
              <Stethoscope
                size={17}
                strokeWidth={isEncActive ? 2.2 : 1.9}
                className={cn(
                  'transition-colors',
                  isEncActive ? 'text-[#1E4A5C]' : 'text-slate-500 group-hover:text-slate-700'
                )}
              />
              <span className="font-medium">{t('nav_encaminhamentos')}</span>
              <ChevronDown
                size={14}
                strokeWidth={2.2}
                className={cn(
                  'ml-auto transition-transform duration-200 text-slate-400',
                  encExpanded ? 'rotate-180' : ''
                )}
              />
            </ListItemButton>

            <div
              data-testid="enc-submenu"
              inert={!encExpanded}
              className={cn(
                'grid transition-all duration-300 ease-out overflow-hidden',
                encExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              )}
            >
              <div className="min-h-0">
                <div className="mt-1 ml-5 space-y-0.5 border-l border-black/[0.08] pl-2.5">
                  {ENC_PROFILE_KEYS.map(key => {
                    const p = ENC_PROFILES[key];
                    const activeProfile = key === activeEncProfile;
                    return (
                      <ListItemButton component="button" type="button"
                        key={key}
                        selected={isEncActive && activeProfile}
                        aria-current={isEncActive && activeProfile ? 'page' : undefined}
                        onClick={() => openEncProfile(key)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium',
                          'transition-colors duration-150',
                          activeProfile
                            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
                            : 'text-slate-600 hover:bg-black/[0.04] hover:text-slate-900'
                        )}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: p.primary, opacity: activeProfile ? 1 : 0.8 }}
                        />
                        <span>{p.label}</span>
                      </ListItemButton>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </nav>

        {/* ── Footer — logout only ──────────────────────────────────────── */}
        <div className="shrink-0 border-t border-black/[0.06] px-3 py-3">
          <button
            onClick={logout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-slate-600 hover:bg-red-500/10 hover:text-red-600 transition-colors"
          >
            <LogOut size={16} strokeWidth={1.9} className="text-slate-500" />
            {t('logout')}
          </button>
        </div>
    </aside>
  );
};

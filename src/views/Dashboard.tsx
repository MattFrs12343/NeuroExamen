import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import {
  FileClock, Clock, UserCheck, PlusCircle, ArrowRight,
  TrendingUp, CheckCircle2,
  AlertCircle, XCircle, ChevronRight, FileText, ClipboardList,
  Send, Pill, ScrollText, Users,
} from 'lucide-react';
import { DashboardGreeting } from '../components/DashboardGreeting';
import { cn } from '../lib/utils';
import type { OrderStatus, ViewType } from '../types';

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const statusConfig: Record<OrderStatus, { icon: React.FC<{ size?: number; className?: string }>; cls: string }> = {
  Concluido: { icon: CheckCircle2, cls: 'text-emerald-600 bg-emerald-50 border-emerald-100' },
  Pendiente: { icon: AlertCircle, cls: 'text-amber-600 bg-amber-50 border-amber-100' },
  Cancelado: { icon: XCircle, cls: 'text-slate-500 bg-slate-50 border-slate-200' },
};

export const Dashboard: React.FC = () => {
  const { t } = useTranslation();
  const {
    orders, recetas, receituarios, laudos, atestados, encaminhamentos, formulaLeites, recetasEspeciais,
    setCurrentView, setActiveOrderForEdit, setActiveLaudoForEdit, setActiveReceituarioForEdit, setActiveRecetaForEdit,
  } = useApp();

  const now = new Date();
  const todayStr = toDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = toDateKey(yesterday);

  const ordersToday = orders.filter(o => o.date === todayStr);
  const ordersYesterday = orders.filter(o => o.date === yesterdayStr);
  const pendingOrders = orders.filter(o => o.status === 'Pendiente');
  const concludedOrders = orders.filter(o => o.status === 'Concluido');
  const uniquePatientsCount = new Set(orders.map(o => o.patientId)).size;
  const recentOrders = [...orders].reverse().slice(0, 2);

  const todayDelta = ordersToday.length - ordersYesterday.length;
  const todayDeltaText =
    todayDelta > 0 ? t('dash_vs_yesterday_up', { count: todayDelta }) :
    todayDelta < 0 ? t('dash_vs_yesterday_down', { count: Math.abs(todayDelta) }) :
    t('dash_no_change');
  const todayTrend: 'up' | 'warn' | 'neutral' = todayDelta > 0 ? 'up' : todayDelta < 0 ? 'warn' : 'neutral';

  const metrics = [
    {
      label: t('dash_today_orders'),
      value: ordersToday.length,
      icon: FileClock,
      iconCls: 'text-[#1E4A5C]',
      iconBg: 'bg-[#1E4A5C]/8 border-[#1E4A5C]/12',
      delta: todayDeltaText,
      trend: todayTrend,
      onClick: () => setCurrentView('orders'),
    },
    {
      label: t('dash_pending'),
      value: pendingOrders.length,
      icon: Clock,
      iconCls: 'text-amber-600',
      iconBg: 'bg-amber-50 border-amber-100',
      delta: pendingOrders.length > 0 ? t('dash_need_attention') : t('dash_all_clear'),
      trend: pendingOrders.length > 0 ? 'warn' : 'up' as const,
      onClick: () => setCurrentView('orders'),
    },
    {
      label: t('dash_attended'),
      value: uniquePatientsCount,
      icon: UserCheck,
      iconCls: 'text-emerald-600',
      iconBg: 'bg-emerald-50 border-emerald-100',
      delta: t('dash_total_patients'),
      trend: 'neutral' as const,
      onClick: () => setCurrentView('patients'),
    },
    {
      label: t('dash_concluded'),
      value: concludedOrders.length,
      icon: TrendingUp,
      iconCls: 'text-[#3F4A56]',
      iconBg: 'bg-cyan-50 border-cyan-100',
      delta: t('dash_total_historic'),
      trend: 'neutral' as const,
      onClick: () => setCurrentView('orders'),
    },
  ];

  const modules = [
    { label: t('nav_orders'), value: orders.length, icon: FileClock, view: 'orders' as ViewType, color: 'text-[#1E4A5C] bg-[#1E4A5C]/8' },
    { label: t('nav_recetas'), value: recetas.length, icon: Pill, view: 'recetas' as ViewType, color: 'text-violet-600 bg-violet-50' },
    { label: t('nav_receituario'), value: receituarios.length, icon: ScrollText, view: 'receituarios' as ViewType, color: 'text-sky-600 bg-sky-50' },
    { label: t('nav_laudos'), value: laudos.length, icon: FileText, view: 'laudos' as ViewType, color: 'text-indigo-600 bg-indigo-50' },
    { label: t('nav_atestados'), value: atestados.length, icon: ClipboardList, view: 'atestados' as ViewType, color: 'text-emerald-600 bg-emerald-50' },
    { label: t('nav_encaminhamentos'), value: encaminhamentos.length, icon: Send, view: 'encaminhamentos' as ViewType, color: 'text-amber-600 bg-amber-50' },
  ];

  const quickActions = [
    { label: t('dash_quick_new'), icon: PlusCircle, onClick: () => { setActiveOrderForEdit(null); setCurrentView('new-order'); }, primary: true },
    { label: t('dash_quick_new_laudo'), icon: FileText, onClick: () => { setActiveLaudoForEdit(null); setCurrentView('new-laudo'); } },
    { label: t('dash_quick_new_receituario'), icon: ScrollText, onClick: () => { setActiveReceituarioForEdit(null); setCurrentView('new-receituario'); } },
    { label: t('dash_quick_new_receta'), icon: Pill, onClick: () => { setActiveRecetaForEdit(null); setCurrentView('new-receta'); } },
    { label: t('dash_quick_patients'), icon: Users, onClick: () => setCurrentView('patients') },
  ];

  const statusText = (s: OrderStatus) => ({
    Concluido: t('status_completed'),
    Pendiente: t('status_pending'),
    Cancelado: t('status_cancelled'),
  }[s] ?? s);

  const totalDocs = orders.length + recetas.length + receituarios.length + laudos.length + atestados.length + encaminhamentos.length + formulaLeites.length + recetasEspeciais.length;

  return (
    <div className="flex min-h-0 flex-col gap-4 animate-fade-in lg:h-[calc(100dvh-3.5rem-4rem)] lg:gap-3 lg:overflow-hidden">
      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <DashboardGreeting />

      {/* ── Métricas ──────────────────────────────────────────────────────── */}
      <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon, iconCls, iconBg, delta, trend, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="group rounded-2xl border border-white/70 bg-white/95 p-4 text-left shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40 transition-all hover:bg-white/100 hover:shadow-[0_10px_34px_rgba(15,23,42,0.10)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', iconBg)}>
                  <Icon size={18} className={iconCls} strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <p className="text-3xl font-semibold leading-none tracking-tight text-slate-900">{value}</p>
                  <p className="mt-1 truncate text-sm font-medium text-slate-600">{label}</p>
                </div>
              </div>
              <ChevronRight size={16} className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5" />
            </div>
            <div className={cn(
              'mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium',
              trend === 'up' ? 'bg-emerald-50 text-emerald-700' :
              trend === 'warn' ? 'bg-amber-50 text-amber-700' :
              'bg-slate-100 text-slate-600'
            )}>
              {delta}
            </div>
          </button>
        ))}
      </div>

      {/* ── Paneles principales ───────────────────────────────────────────── */}
      <div className="grid min-h-0 grid-cols-1 gap-3 lg:flex-1 lg:grid-cols-12 lg:overflow-hidden">
        {/* Acciones rápidas */}
        <div className="flex min-h-0 flex-col rounded-2xl border border-white/70 bg-white/95 p-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40 lg:col-span-3">
          <h2 className="shrink-0 text-base font-semibold text-slate-900">{t('dash_quick_actions')}</h2>
          <div className="mt-2 grid grid-cols-1 gap-2 content-start lg:flex-1">
            {quickActions.map(({ label, icon: Icon, onClick, primary }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[15px] transition-colors',
                  primary
                    ? 'bg-[#1E4A5C] font-medium text-white hover:bg-[#163848]'
                    : 'border border-white/70 bg-white/95 ring-1 ring-white/40 text-slate-700 hover:bg-white/100 hover:border-white/80'
                )}
              >
                <Icon size={18} strokeWidth={2} />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Actividad reciente */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/70 bg-white/95 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40 lg:col-span-5">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <h2 className="text-base font-semibold text-slate-900">{t('dash_recent')}</h2>
            <button
              onClick={() => setCurrentView('orders')}
              className="group flex items-center gap-1 text-sm font-medium text-[#1E4A5C] hover:text-[#163848]"
            >
              {t('dash_view_all')}
              <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
          <div className="min-h-0 divide-y divide-slate-100 lg:flex-1 lg:overflow-hidden">
            {recentOrders.length === 0 ? (
              <div className="flex min-h-[120px] flex-col items-center justify-center px-4 py-4 text-center lg:h-full lg:min-h-0">
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100">
                  <FileClock size={20} className="text-slate-400" />
                </div>
                <p className="text-base font-medium text-slate-700">{t('dash_recent_empty_title')}</p>
                <p className="mt-0.5 text-sm text-slate-400">{t('dash_recent_empty_hint')}</p>
              </div>
            ) : recentOrders.map((order) => {
              const cfg = statusConfig[order.status];
              const StatusIcon = cfg.icon;
              return (
                <button
                  key={order.id}
                  type="button"
                  className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/70"
                  onClick={() => setCurrentView('orders')}
                >
                  <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', cfg.cls)}>
                    <StatusIcon size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium text-slate-900">{order.patientName}</p>
                    <p className="truncate text-sm text-slate-500">
                      {order.date} · {order.exams.length} {order.exams.length === 1 ? t('exam_single') : t('exam_plural')}
                    </p>
                  </div>
                  <span className={cn('hidden shrink-0 rounded-lg border px-2 py-1 text-xs font-medium sm:inline-flex', cfg.cls)}>
                    {statusText(order.status)}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/50 px-4 py-2 text-xs text-slate-500">
            <span>{t('dash_recent_showing', { shown: recentOrders.length, total: orders.length })}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />{t('dash_system_active')}</span>
          </div>
        </div>

        {/* Resumen de módulos */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/70 bg-white/95 p-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ring-1 ring-white/40 lg:col-span-4">
          <div className="flex shrink-0 items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">{t('dash_module_overview')}</h2>
            <span className="text-sm text-slate-500">{totalDocs}</span>
          </div>
          <div className="mt-2 grid min-h-0 grid-cols-2 gap-2 content-start lg:flex-1 lg:overflow-hidden">
            {modules.map(({ label, value, icon: Icon, view, color }) => (
              <button
                key={view}
                type="button"
                onClick={() => setCurrentView(view)}
                className="group flex items-center gap-2.5 rounded-xl border border-white/70 bg-white/95 ring-1 ring-white/40 px-3 py-2.5 text-left transition-colors hover:border-white/80 hover:bg-white/100"
              >
                <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', color)}>
                  <Icon size={16} strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-slate-500 leading-tight">{label}</p>
                  <p className="text-lg font-semibold tabular-nums leading-tight text-slate-900">{value}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};


import { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useApp } from '../context/AppContext';
import { Mail, Lock, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import cerebroLogo from '../assets/cerebro.svg';
import loginImage from '../assets/login-neurology-hd.webp';

const API = (import.meta.env.VITE_API_URL as string) || 'http://localhost/neuro-api/api';

const getSchema = (t: (k: string) => string) => z.object({
  email:    z.string().min(1, t('val_email_req')).email(t('val_email_invalid')),
  password: z.string().min(1, t('val_pass_req')).min(6, t('val_pass_min')),
});
type LoginForm = z.infer<ReturnType<typeof getSchema>>;

export const Login: React.FC = () => {
  const { setCurrentUser, setCurrentView } = useApp();
  const { t } = useTranslation();
  const [showPwd, setShowPwd] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Detectar si la sesión expiró. Se lee una sola vez al montar (lazy
  // initializer) y el flag se borra en un efecto — leer y mutar
  // sessionStorage directo en el cuerpo del componente rompía en
  // StrictMode: el doble render de montaje borraba el flag antes de
  // que el segundo render lo viera, y el aviso nunca se mostraba.
  const [sessionExpired] = useState(() => sessionStorage.getItem('session_expired') === '1');
  useEffect(() => {
    if (sessionExpired) sessionStorage.removeItem('session_expired');
  }, [sessionExpired]);

  const schema = useMemo(() => getSchema(t), [t]);
  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginForm) => {
    setLoading(true); setError(null);
    try {
      const res  = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: data.email, password: data.password }),
      });
      const json = await res.json();
      if (res.ok) {
        localStorage.setItem('neuro_user',  JSON.stringify(json.user));
        localStorage.setItem('neuro_token', json.token);
        setCurrentUser(json.user);
        setCurrentView('dashboard');
      } else {
        setError(json.error || t('login_error_invalid'));
      }
    } catch {
      setError(t('login_server_error'));
    } finally { setLoading(false); }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f2f2f7] px-4 py-5 sm:px-8 sm:py-10">
      <div className="grid w-full max-w-[68rem] overflow-hidden rounded-[2rem] border border-white/90 bg-[radial-gradient(ellipse_at_95%_5%,#c6e5ed,transparent_55%),radial-gradient(ellipse_at_65%_100%,#e6e0f4,transparent_55%),#edf3f6] shadow-[0_12px_45px_rgba(21,32,45,0.09)] md:grid-cols-2">
        <div className="relative h-44 overflow-hidden bg-[#1e4a5c] sm:h-56 md:h-auto md:min-h-[35rem]">
          <img src={loginImage} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_42%]" />
        </div>
        <div className="flex w-full items-center justify-center border-t border-white/80 bg-white/65 backdrop-blur-xl md:border-l md:border-t-0">
          <div className="w-full max-w-[29rem] px-6 py-8 sm:px-10 md:px-12 md:py-12">

          <div className="mb-7">
            <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-[-0.04em] text-slate-900">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[.8rem] bg-[#eff5f7]">
                <img src={cerebroLogo} alt="" className="h-6 w-6 object-contain" />
              </span>
              <span className="bg-gradient-to-r from-[#163848] to-[#257985] bg-clip-text text-transparent">Neuro Exames</span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('login_subtitle')}</p>
          </div>

          {/* Sesión expirada */}
          {sessionExpired && !error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-3 text-sm text-amber-800">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" strokeWidth={2} />
              <span>{t('login_session_expired')}</span>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200/70 bg-red-50/70 px-3.5 py-3 text-sm text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-500" strokeWidth={2} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">

            {/* Email */}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-slate-700">
                {t('login_email')}
              </label>
              <div className="relative">
                <Mail size={16} strokeWidth={2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="doctor@ejemplo.com"
                  {...register('email')}
                  className={cn(
                    'h-12 w-full rounded-xl border bg-white/75 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition-colors duration-150 motion-reduce:transition-none',
                    'placeholder:text-slate-400',
                    'focus:border-[#1E4A5C] focus:ring-2 focus:ring-[#1E4A5C]/10',
                    errors.email ? 'border-red-300 focus:border-red-400 focus:ring-red-100' : 'border-slate-200/80 hover:border-slate-300'
                  )}
                />
              </div>
              {errors.email && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
                  <AlertCircle size={12} strokeWidth={2} /> {errors.email.message}
                </p>
              )}
            </div>

            {/* Contraseña */}
            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-slate-700">
                {t('login_password')}
              </label>
              <div className="relative">
                <Lock size={16} strokeWidth={2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  id="password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register('password')}
                  className={cn(
                    'h-12 w-full rounded-xl border bg-white/75 pl-10 pr-10 text-sm text-slate-900 outline-none transition-colors duration-150 motion-reduce:transition-none',
                    'placeholder:text-slate-400',
                    'focus:border-[#1E4A5C] focus:ring-2 focus:ring-[#1E4A5C]/10',
                    errors.password ? 'border-red-300 focus:border-red-400 focus:ring-red-100' : 'border-slate-200/80 hover:border-slate-300'
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600"
                >
                  {showPwd ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
                  <AlertCircle size={12} strokeWidth={2} /> {errors.password.message}
                </p>
              )}
            </div>

            {/* Botón entrar */}
            <button
              type="submit"
              disabled={loading}
              className={cn(
                'mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white',
                'bg-[#1E4A5C] hover:bg-[#163848] active:bg-[#122d3a]',
                'transition-colors duration-150 motion-reduce:transition-none',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4A5C]/30 focus-visible:ring-offset-2',
                'disabled:cursor-not-allowed disabled:opacity-60'
              )}
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>{t('loading')}</span>
                </>
              ) : t('login_btn')}
            </button>
          </form>
          </div>
        </div>
      </div>
    </main>
  );
};


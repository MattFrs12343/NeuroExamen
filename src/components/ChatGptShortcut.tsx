import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function ChatGptShortcut({ sidebarOpen }: { sidebarOpen: boolean }) {
  const { t } = useTranslation();

  return (
    <div className={`no-print fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 lg:right-4 lg:bottom-3 ${sidebarOpen ? 'pointer-events-none invisible' : ''}`}>
      <a
        href="https://chatgpt.com/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('open_chatgpt')}
        aria-describedby="chatgpt-link-description"
        title={t('open_chatgpt')}
        className="chatgpt-shortcut flex min-h-11 items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-2 text-[#1E4A5C] shadow-md shadow-slate-900/5 backdrop-blur-sm transition-colors hover:border-slate-300 hover:bg-white hover:text-[#1E4A5C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
      >
        <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
        <span className="flex flex-col leading-tight sm:flex">
          <span className="text-xs font-semibold">{t('open_chatgpt')}</span>
          <span id="chatgpt-link-description" className="hidden text-[11px] text-slate-600 sm:block">{t('chatgpt_new_tab')}</span>
        </span>
      </a>
    </div>
  );
}

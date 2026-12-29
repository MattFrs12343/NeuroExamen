import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function ChatGptShortcut({ sidebarOpen }: { sidebarOpen: boolean }) {
  const { t } = useTranslation();

  return (
    <div className={`no-print z-20 flex shrink-0 justify-end bg-[#edf2f7] pr-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:fixed lg:right-0 lg:bottom-3 lg:bg-transparent lg:py-0 ${sidebarOpen ? 'invisible lg:visible' : ''}`}>
      <a
        href="https://chatgpt.com/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('open_chatgpt')}
        aria-describedby="chatgpt-link-description"
        title={t('open_chatgpt')}
        className="chatgpt-shortcut flex min-h-11 items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 bg-white/95 text-[#1E4A5C] shadow-sm backdrop-blur-sm transition-colors hover:border-slate-300 hover:bg-white hover:text-[#1E4A5C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
      >
        <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="flex flex-col leading-tight">
          <span className="text-xs font-semibold">{t('open_chatgpt')}</span>
          <span id="chatgpt-link-description" className="text-[11px] text-slate-600">{t('chatgpt_new_tab')}</span>
        </span>
      </a>
    </div>
  );
}

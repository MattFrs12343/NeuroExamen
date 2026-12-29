import { ExternalLink, MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function ChatGptShortcut({ sidebarOpen }: { sidebarOpen: boolean }) {
  const { t } = useTranslation();

  return (
    <div className={`no-print z-20 flex shrink-0 justify-end bg-[#edf2f7] pr-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:fixed lg:right-0 lg:bottom-3 lg:bg-transparent lg:py-0 ${sidebarOpen ? 'invisible lg:visible' : ''}`}>
      <a
        href="https://chatgpt.com/"
        target="_blank"
        rel="noopener noreferrer"
        aria-labelledby="chatgpt-link-label"
        aria-describedby="chatgpt-link-description"
        className="chatgpt-shortcut flex min-h-12 shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-[#1E4A5C] shadow-md hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 lg:w-36"
      >
        <MessageCircle size={19} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          <span id="chatgpt-link-label" className="flex items-center gap-1 text-sm font-semibold leading-tight">
            {t('open_chatgpt')}
            <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
          </span>
          <span id="chatgpt-link-description" className="mt-0.5 block text-xs leading-tight">
            {t('chatgpt_new_tab')}
          </span>
        </span>
      </a>
    </div>
  );
}

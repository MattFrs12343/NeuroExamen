import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function ChatGptShortcut({ sidebarOpen }: { sidebarOpen: boolean }) {
  const { t } = useTranslation();
  const label = t('open_chatgpt');

  return (
    <div className={`no-print z-20 flex shrink-0 justify-end bg-[#F7F8FA] pr-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:fixed lg:right-0 lg:bottom-3 lg:bg-transparent lg:py-0 ${sidebarOpen ? 'invisible lg:visible' : ''}`}>
      <a
        href="https://chatgpt.com/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        className="chatgpt-shortcut group relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-[#1E4A5C] shadow-md hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
      >
        <MessageCircle size={23} aria-hidden="true" />
        <span aria-hidden="true" className="pointer-events-none invisible absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white group-hover:visible group-focus-visible:visible">
          {label}
        </span>
      </a>
    </div>
  );
}

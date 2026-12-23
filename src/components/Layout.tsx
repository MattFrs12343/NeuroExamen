import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ChatGptShortcut } from './ChatGptShortcut';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="relative flex h-dvh min-h-0 flex-col text-slate-900 lg:h-auto lg:min-h-screen">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#F7F8FA]" aria-hidden="true">
        <div className="app-bg-static" />
      </div>
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [&>header]:shrink-0 lg:overflow-visible lg:pl-[272px]">
        <Header onMenuToggle={() => setSidebarOpen(true)} />
        <div className="flex flex-1 lg:pr-16">
          <main className="uppercase-form-values flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in no-print">
            {children}
          </main>
        </div>
      </div>
      <ChatGptShortcut sidebarOpen={sidebarOpen} />
    </div>
  );
};

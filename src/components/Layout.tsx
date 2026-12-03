import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="relative min-h-screen flex text-slate-900">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#F7F8FA]" aria-hidden="true">
        <div className="app-bg-static" />
      </div>
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[272px]">
        <Header onMenuToggle={() => setSidebarOpen(true)} />
        <main className="uppercase-form-values flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in no-print">
          {children}
        </main>
      </div>
    </div>
  );
};

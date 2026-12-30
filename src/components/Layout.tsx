import React, { useState } from 'react';
import Drawer from '@mui/material/Drawer';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ChatGptShortcut } from './ChatGptShortcut';

interface LayoutProps {
  children: React.ReactNode;
  panel?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({ children, panel = false }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const desktop = useMediaQuery('(min-width:1024px)');

  return (
    <div className="admin-shell relative flex h-dvh min-h-0 flex-col text-slate-900 lg:h-auto lg:min-h-screen">
      {desktop ? (
        <div className="admin-sidebar-fixed no-print">
          <Sidebar isOpen={false} setIsOpen={setSidebarOpen} />
        </div>
      ) : (
        <Drawer
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          slotProps={{ paper: { className: 'admin-drawer no-print' } }}
        >
          <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
        </Drawer>
      )}
      <div className="app-scroll-root flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [&>header]:shrink-0 lg:overflow-visible lg:pl-72">
        <Header onMenuToggle={() => {
          (document.activeElement as HTMLElement | null)?.blur();
          setSidebarOpen(true);
        }} />
        <div className={`flex flex-1 lg:pr-40${panel ? ' panel-ambient' : ''}`}>
          <main className="admin-content uppercase-form-values min-w-0 flex-1 p-4 pb-24 md:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in no-print">
            {children}
          </main>
        </div>
      </div>
      <ChatGptShortcut sidebarOpen={!desktop && sidebarOpen} />
    </div>
  );
};

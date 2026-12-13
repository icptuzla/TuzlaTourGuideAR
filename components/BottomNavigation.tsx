import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Gamepad2, Info } from 'lucide-react';
import type { Language } from '../types';

const MAIN_TABS = [
  {
    path: '/city-guide',
    label: { en: 'City Guide', bs: 'Gradski Vodič', de: 'Stadtführer', tr: 'Şehir Rehberi' },
    icon: BookOpen,
  },
  {
    path: '/quest',
    label: { en: 'Quest', bs: 'Potraga', de: 'Quest', tr: 'Görev' },
    icon: Gamepad2,
  },
  {
    path: '/tour-info',
    label: { en: 'Tour Info', bs: 'Info za turu', de: 'Tour-Info', tr: 'Tur Bilgisi' },
    icon: Info,
  },
];

interface BottomNavigationProps {
  lang: Language;
}

const BottomNavigation: React.FC<BottomNavigationProps> = ({ lang }) => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-0 right-0 z-[85] border-t border-sky-200/70 bg-gradient-to-r from-white/90 via-sky-50/88 to-blue-50/90 shadow-[0_-8px_28px_rgba(59,130,246,0.13),inset_0_2px_18px_rgba(37,99,235,0.42)] backdrop-blur-2xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent" />
      <div className="relative mx-auto flex h-[55px] max-w-md items-center justify-around px-1">
        {MAIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = location.pathname === tab.path
            || (tab.path === '/quest' && ['/ar', '/qr-scan'].includes(location.pathname));

          return (
            <button
              key={tab.path}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => navigate(tab.path)}
              className="group flex h-full flex-1 select-none flex-col items-center justify-center gap-0.5 outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              <span className={`relative flex h-7 w-14 items-center justify-center rounded-full border transition-all duration-200 ${
                isActive
                  ? 'border-sky-200/70 bg-gradient-to-r from-blue-700 to-blue-800 shadow-md shadow-blue-900/20'
                  : 'border-transparent bg-white/35 group-hover:bg-white/75'
              }`}>
                <Icon className={`relative z-10 h-5 w-5 transition-transform duration-200 group-hover:scale-105 ${
                  isActive ? 'text-amber-300' : 'text-slate-600'
                }`} />
              </span>
              <span className={`text-[11px] leading-none tracking-tight ${
                isActive ? 'font-black text-blue-950' : 'font-bold text-slate-600'
              }`}>
                {tab.label[lang] || tab.label.en}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default React.memo(BottomNavigation);

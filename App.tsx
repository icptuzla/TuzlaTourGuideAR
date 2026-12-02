import React, { useState, useEffect, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Menu, UserRound } from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();
import { Analytics } from "@vercel/analytics/react"
import CookieConsentBanner from './components/CookieConsentBanner';
import Sidebar from './components/Sidebar';
import LandingPage from './components/LandingPage';
import LanguageSelector from './components/LanguageSelector';
import FullScreenImageViewer from './components/FullScreenImageViewer';
import ErrorBoundary from './components/ErrorBoundary';
import ReloadPrompt from './components/ReloadPrompt';
import OfflineIndicator from './components/OfflineIndicator';
import MapQuestView from "./components/MapQuestView";
import { AppTab } from './types';

import { QUEST_TARGETS } from './constants/questData';
import { ImageProvider } from './hooks/ImageContext';
import { GlobalAppProvider, useGlobalApp } from './contexts/GlobalAppContext';
import { SupabaseAuthProvider, useSupabaseAuth } from './contexts/SupabaseAuthContext';
import { AudioGuideProvider, useAudioGuide } from './contexts/AudioGuideContext';
import AudioControlBar from './components/AudioControlBar';
import { useDraggablePopups } from './hooks/useDraggablePopups';
import { useGeolocationWatcher } from './hooks/useGeolocationWatcher';
import { SpeedInsights } from "@vercel/speed-insights/react"

import MapView from './components/MapView';
import CityGuide from './components/CityGuide';
import Transportation from './components/TransportTab';
import TaskManager from './components/TaskManager';
import AccountPage from './components/AccountPage';
import { supabase } from './utils/supabaseClient';
import { getQuestCompletionArgs, isQuestCompletionResult } from './utils/questBackend';
import type { QuestCompletionResult } from './utils/questBackend';

const History = React.lazy(() => import('./components/History'));
const Food = React.lazy(() => import('./components/Food'));
const Accommodation = React.lazy(() => import('./components/Accommodation'));
const WalletPage = React.lazy(() => import('./components/Wallet'));
const PlayerDashboard = React.lazy(() => import('./components/PlayerDashboard'));
const getTabFromPath = (path: string): AppTab => {
  switch (path) {
    case '/': return AppTab.LANDING;
    case '/city-guide': return AppTab.CITY_GUIDE;
    case '/history': return AppTab.HISTORY;
    case '/transportation': return AppTab.TRANSPORTATION;
    case '/map': return AppTab.MAP;
    case '/quest': return AppTab.QUEST;
    case '/qr-scan': return AppTab.QUEST;
    case '/dashboard': return AppTab.DASHBOARD;
    case '/admin': return AppTab.DASHBOARD;
    case '/wallet': return AppTab.WALLET;
    case '/task-manager': return AppTab.TASK_MANAGER;
    case '/food': return AppTab.FOOD;
    case '/accommodation': return AppTab.ACCOMMODATION;
    case '/ar': return AppTab.QUEST;
    default: return AppTab.LANDING;
  }
};

const getPathFromTab = (tab: AppTab): string => {
  switch (tab) {
    case AppTab.LANDING: return '/';
    case AppTab.CITY_GUIDE: return '/city-guide';
    case AppTab.HISTORY: return '/history';
    case AppTab.TRANSPORTATION: return '/transportation';
    case AppTab.MAP: return '/map';
    case AppTab.QUEST: return '/quest';
    case AppTab.QR_SCAN: return '/quest';
    case AppTab.DASHBOARD: return '/dashboard';
    case AppTab.WALLET: return '/wallet';
    case AppTab.TASK_MANAGER: return '/task-manager';
    case AppTab.FOOD: return '/food';
    case AppTab.ACCOMMODATION: return '/accommodation';
    case AppTab.AR: return '/quest';
    default: return '/';
  }
};

const AppContent: React.FC = () => {
  const {
    lang,
    setLang,
    features,
    unlockedRewards,
    setUnlockedRewards,
   
  } = useGlobalApp();
  const {
    currentNarration,
    isPlaying,
    isPaused,
    isMuted,
    playNarration,
    pauseNarration,
    resumeNarration,
    stopNarration,
    toggleMute,
    disableAudioGuide
  } = useAudioGuide();
  const { user } = useSupabaseAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const isLocationTab = location.pathname === '/map' || location.pathname === '/quest';
  useDraggablePopups();

  const { position: userGps } = useGeolocationWatcher({
    enabled: isLocationTab,
  });

  const activeTab = getTabFromPath(location.pathname);
  const [navigationTarget, setNavigationTarget] = useState<any | null>(null);
  const [autoOpenScanner, setAutoOpenScanner] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);


  const completeQuest = async (
    questId: string,
    qrPayload: string,
  ): Promise<QuestCompletionResult> => {
    if (!user) return { ok: false, code: 'auth_required' };
    try {
      const position = userGps ? { lat: userGps.lat, lon: userGps.lng } : null;
      const args = getQuestCompletionArgs(questId, qrPayload, position);
      const { data, error } = await supabase.rpc('complete_tuzla_quest', args);
      if (error) throw error;

      const completionResponse: unknown = data;
      if (isQuestCompletionResult(completionResponse) && completionResponse.ok) {
        setUnlockedRewards((previous) => previous.includes(questId) ? previous : [...previous, questId]);
        return completionResponse;
      }
      return isQuestCompletionResult(completionResponse)
        ? completionResponse
        : { ok: false, code: 'invalid_completion_response' };
    } catch (error) {
      console.error('[Quest] Secure completion failed:', error);
      return { ok: false, code: 'quest_completion_failed' };
    }
  };

  useEffect(() => {
    let active = true;
    if (!user) {
      setUnlockedRewards(['mesa_selimovic']);
      return () => { active = false; };
    }

    const loadQuestProgress = async () => {
      const { data, error } = await supabase
        .from('quest_completions')
        .select('quest_id')
        .eq('user_id', user.id);
      if (error) {
        console.error('[Quest] Could not sync account progress:', error);
        return;
      }
      if (active) setUnlockedRewards(data.map(({ quest_id }) => quest_id));
    };

    void loadQuestProgress();
    return () => { active = false; };
  }, [user, setUnlockedRewards]);

  const navigateToTab = (tab: AppTab, options?: { openScanner?: boolean }) => {
    const path = getPathFromTab(tab);
    if (location.pathname !== path) {
      navigate(path);
    }
    setAutoOpenScanner(options?.openScanner || false);
    setIsDrawerOpen(false);
  };

  useEffect(() => {
    const handleBackButton = async () => {
      if (isDrawerOpen) {
        setIsDrawerOpen(false);
        return;
      }

      if (location.pathname !== '/') {
        navigate(-1);
      } else {
        const confirmed = window.confirm(lang === 'bs' ? 'Da li želite izaći iz aplikacije?' : 'Would you like to exit app?');
        if (confirmed) {
          CapApp.exitApp();
        }
      }
    };

    if (Capacitor.getPlatform() === 'web') return;

    const registration = CapApp.addListener('backButton', handleBackButton);

    return () => {
      registration.then(r => r.remove()).catch(() => { });
    };
  }, [isDrawerOpen, lang, location.pathname, navigate]);

  useEffect(() => {
    (window as any).playPoiAudio = (poiId: string, poiTitle: string, audioUrl?: string) => {
      const target = QUEST_TARGETS.find(t => t.id === poiId);
      const audioSrc = audioUrl || target?.audio;
      if (!audioSrc) return;
      if (currentNarration?.id === poiId && isPlaying) {
        pauseNarration();
        return;
      }
      playNarration({
        id: poiId,
        title: poiTitle,
        text: '',
        lang,
        audioSrc
      });
    };

    (window as any).openQRScan = () => {
      navigate('/qr-scan');
    };


    return () => {
      delete (window as any).playPoiAudio;
      delete (window as any).openQRScan;
  
    };
  }, [lang, currentNarration, isPlaying, playNarration, pauseNarration, navigate]);

  return (
    <ImageProvider>
      <ReloadPrompt />
      <OfflineIndicator lang={lang} />
      <CookieConsentBanner lang={lang} onConsentChange={setAnalyticsConsent} />
      {analyticsConsent && (
        <>
          <Analytics />
          <SpeedInsights />
        </>
      )}

      <header className="fixed top-0 left-0 right-0 bg-white/80 backdrop-blur-md z-[80] border-b border-slate-100 flex items-center justify-between px-3 sm:px-6 shadow-sm" style={{ height: 'calc(58px + env(safe-area-inset-top, 0px))', paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <div className="flex items-center z-10 w-16 sm:w-20">
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="flex flex-col items-center justify-center p-0.7 bg-transparent border-none transition-all active:scale-95 group focus:outline-none"
          >
            <Menu className="w-6 h-6 sm:w-7 sm:h-7 text-blue-900 transition-transform group-hover:scale-110" />
            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-blue-900 mt-0.5">Menu</span>
          </button>
        </div>

        <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center justify-center z-0 w-[55%] sm:w-auto pointer-events-none">
          <h1 className="text-[4vw] sm:text-xl lg:text-2xl font-black tracking-tight leading-none uppercase flex flex-row flex-wrap sm:flex-nowrap justify-center items-center gap-1 sm:gap-1.5 text-center">
            <span className="text-blue-900">Tuzla Tour Guide AR</span>
          </h1>
        </div>

        <div className="flex items-center justify-end z-10 w-16 sm:w-20">
          <button
            type="button"
            onClick={() => navigate('/account')}
            aria-label={user ? (lang === 'bs' ? 'Račun' : 'Account') : (lang === 'bs' ? 'Prijava' : 'Sign in')}
            className="mr-2 rounded-full p-2 text-blue-900 transition-colors hover:bg-blue-50"
          >
            <UserRound className="h-5 w-5" />
          </button>
          <LanguageSelector currentLang={lang} onSelect={setLang} />
        </div>
      </header>

      <svg style={{ position: 'absolute', width: 0, height: 0 }}>
        <filter id="remove-black-background" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            1 1 1 0 -0.05
          " />
        </filter>
      </svg>

      <div className="relative h-[100dvh] min-h-[100dvh] max-h-[100dvh] w-full max-w-full bg-white flex overflow-hidden" style={{ paddingTop: 'calc(58px + env(safe-area-inset-top, 0px))' }}>
        <Sidebar
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          activeTab={activeTab}
          onSelectTab={navigateToTab}
          lang={lang}
        />

        <div
          className="flex-1 flex flex-col overflow-hidden w-full min-w-0"
          style={{
            height: 'calc(100dvh - 58px - env(safe-area-inset-top, 0px))',
            minHeight: 'calc(100dvh - 58px - env(safe-area-inset-top, 0px))',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}
        >
          <main
            className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain flex flex-col w-full min-w-0"
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
            }}
          >
            <ErrorBoundary>
              <Suspense fallback={
                <div className="h-full flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm z-50">
                  <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
                  <p className="text-blue-900 font-black uppercase text-xs tracking-widest animate-pulse">
                    {lang === 'en' ? 'Loading Tuzla...' : 'Učitavanje...'}
                  </p>
                </div>
              }>
                <Routes>
                  <Route path="/" element={<LandingPage lang={lang} onNavigate={navigateToTab} />} />
                  <Route path="/city-guide" element={<CityGuide lang={lang} />} />
                  <Route path="/history" element={<History lang={lang} />} />
                  <Route path="/transportation" element={
                    <Transportation
                      lang={lang}
                      unlockedRewards={unlockedRewards}
                      onNavigateToTarget={(target) => {
                        setNavigationTarget(target);
                        navigateToTab(AppTab.QUEST);
                      }}
                    />
                  } />
                  <Route path="/map" element={
                    <MapView
                      lang={lang}
                      features={features}
                      unlockedRewards={unlockedRewards}
                    />
                  } />
                  <Route path="/quest" element={
                    <MapQuestView
                      lang={lang}
                      features={features}
                      unlockedRewards={unlockedRewards}
                      onRewardFound={completeQuest}
                      onAuthRequired={() => navigate('/account')}
                      navigationTarget={navigationTarget}
                      onClearNavigation={() => setNavigationTarget(null)}
                      initialOpenScanner={autoOpenScanner}
                    />
                  } />
                  <Route path="/qr-scan" element={<Navigate to="/quest" replace />} />
                  <Route path="/dashboard" element={
                    <PlayerDashboard
                      lang={lang}
                      onNavigateToAccount={() => navigate('/account')}
                      onNavigateToTarget={(target) => {
                        setNavigationTarget(target);
                        navigateToTab(AppTab.QUEST);
                      }}
                    />
                  } />
                  <Route path="/wallet" element={
                    <WalletPage
                      lang={lang}
                      onNavigateToTarget={(target) => {
                        setNavigationTarget(target);
                        navigateToTab(AppTab.QUEST);
                      }}
                    />
                  } />
                  <Route path="/account" element={
                    <AccountPage lang={lang} onNavigateToDashboard={() => navigate('/dashboard')} />
                  } />
                  <Route path="/admin" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/task-manager" element={<TaskManager lang={lang} />} />
                  <Route
                    path="/food"
                    element={<Food lang={lang} />}
                  />
                  <Route path="/accommodation" element={<Accommodation lang={lang} />} />
                  <Route path="/ar" element={<Navigate to="/quest" replace />} />

                </Routes>
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>

      {/* Floating Global Audio Control Bar */}
      {currentNarration && (
        <AudioControlBar
          lang={lang}
          title={currentNarration.title}
          isPlaying={isPlaying}
          isPaused={isPaused}
          isMuted={isMuted}
          onPlay={resumeNarration}
          onPause={pauseNarration}
          onResume={resumeNarration}
          onStop={stopNarration}
          onToggleMute={toggleMute}
          onDisableAudioGuide={disableAudioGuide}
          onClose={stopNarration}
        />
      )}
      <FullScreenImageViewer />
    </ImageProvider>
  );
};

const App: React.FC = () => {
  return (
    <SupabaseAuthProvider>
      <QueryClientProvider client={queryClient}>
        <GlobalAppProvider>
          <AudioGuideProvider>
            <BrowserRouter>
              <ErrorBoundary>
                <AppContent />
              </ErrorBoundary>
            </BrowserRouter>
          </AudioGuideProvider>
        </GlobalAppProvider>
      </QueryClientProvider>
    </SupabaseAuthProvider>
  );
};

export default App;

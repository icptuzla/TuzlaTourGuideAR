import React, { useState, useEffect, useRef, useMemo } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { globalPMTilesProtocol, ensureTuzlaOfflineMapDownloaded } from '../utils/pmtilesProtocol.ts';
import { OFFLINE_STYLE_SPEC } from '../utils/offlineMapStyle.ts';
import { motion, AnimatePresence } from 'framer-motion';
import { QrCode, Navigation, Route, Info, X, Compass, Landmark, Hotel as HotelIcon, Layers, Check, ChevronUp, ChevronDown, Footprints, Pause, Play } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AppFeatures } from '../utils/platform.ts';
import { Language } from '../types.ts';
import { TUZLA_CENTER, LOCATIONS } from '../constants.tsx';
import { useNetwork } from '../hooks/useNetwork.ts';
import { useQuestRuntimePolicy } from '../hooks/useQuestRuntimePolicy.ts';
import { useGeolocationWatcher } from '../hooks/useGeolocationWatcher.ts';
import { useQuestStepCounter, type QuestPhaseNumber } from '../hooks/useQuestStepCounter.ts';
import { getDistance } from '../utils/geoUtils.ts';
import { AdaptiveLowPassFilter } from '../utils/arProjection'; // PRO FIX: Import centralized filter
import { QUEST_TARGETS, QUEST_TARGET_COORDS, POI_COLORS, ROUTE_POI_PRESETS, PHASE_1_POIS, PHASE_2_POIS, PHASE_3_POIS, GRAND_FINALE_POIS, QUEST_GAME_RULES, isPoiRewardUnlocked } from '../constants/questData.ts';
import { getQuestProximityNotification } from '../constants/questNotificationTemplates.ts';
import { isWithinQuestProximity } from '../utils/questProximity.ts';
import { NavigationHud } from './NavigationHud.tsx';
import { QrScannerModal } from './QrScannerModal.tsx';
import ARGuide from './ARGuide.tsx';
import { useAudioGuide } from '../contexts/AudioGuideContext.tsx';
import type { QuestCompletionResult } from '../utils/questBackend.ts';

export interface MapQuestViewProps {
  lang: Language; features: AppFeatures; unlockedRewards: string[];
  onRewardFound: (id: string, qrPayload: string) => Promise<QuestCompletionResult>;
  onAuthRequired?: () => void;
  navigationTarget?: any | null; onClearNavigation?: () => void; initialOpenScanner?: boolean;
}

const TUZLA_HOTELS = [
  { name: 'Hotel Mellain', latitude: 44.537521, longitude: 18.683412, rating: '5.0', priceRange: '120-220 KM' },
  { name: 'Grand Hotel Tuzla', latitude: 44.532912, longitude: 18.676389, rating: '4.8', priceRange: '90-160 KM' },
  { name: 'Hotel Salis', latitude: 44.536102, longitude: 18.665241, rating: '4.7', priceRange: '80-140 KM' },
  { name: 'Hotel Heartland', latitude: 44.539120, longitude: 18.676912, rating: '4.6', priceRange: '70-120 KM' },
  { name: 'Hotel Tehnograd', latitude: 44.541230, longitude: 18.705120, rating: '4.5', priceRange: '60-100 KM' },
];

const GEOAPIFY_API_KEY = '765d67152f78438bacd2c66f73665a91';
const VITE_PROTOMAPS_CARTO_API = '78417d24f3c5d515';
export const GEOAPIFY_MAPTILER_3D = `https://maps.geoapify.com/v1/styles/maptiler-3d/style.json?apiKey=${GEOAPIFY_API_KEY}`;
export const CARTO_VOYAGER_STYLE = `https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?apiKey=${VITE_PROTOMAPS_CARTO_API}`;
export const OFFLINE_STYLE = '/maps/offline-vector-style.json';

const MAP_LAYER_OPTIONS = [
  { id: 'geoapify', name: { bs: 'Geoapify 3D (Primarna)', en: 'Geoapify 3D (Primary)' }, url: GEOAPIFY_MAPTILER_3D },
  { id: 'voyager', name: { bs: 'CARTO Voyager (Rezervna)', en: 'CARTO Voyager (Fallback)' }, url: CARTO_VOYAGER_STYLE },
  { id: 'offline', name: { bs: 'Lokalna PMTiles 3D (Offline)', en: 'Local PMTiles 3D (Offline)' }, url: OFFLINE_STYLE },
];

const QUEST_NOTIFICATION_MESSAGES: Record<Language, { denied: string; unavailable: string; failed: string }> = {
  en: {
    denied: 'Proximity notifications are disabled. Allow notifications in your device settings.',
    unavailable: 'Proximity notifications are unavailable on this device or browser.',
    failed: 'Could not display the proximity notification for this location.',
  },
  bs: {
    denied: 'Obavijesti za blizinu su isključene. Dozvolite obavijesti u postavkama uređaja.',
    unavailable: 'Obavijesti za blizinu nisu dostupne na ovom uređaju ili pregledniku.',
    failed: 'Nije moguće prikazati obavijest za ovu lokaciju.',
  },
  de: {
    denied: 'Nähe-Benachrichtigungen sind deaktiviert. Erlauben Sie Benachrichtigungen in den Geräteeinstellungen.',
    unavailable: 'Nähe-Benachrichtigungen sind auf diesem Gerät oder in diesem Browser nicht verfügbar.',
    failed: 'Die Nähe-Benachrichtigung für diesen Ort konnte nicht angezeigt werden.',
  },
  tr: {
    denied: 'Yakınlık bildirimleri kapalı. Cihaz ayarlarından bildirimlere izin verin.',
    unavailable: 'Yakınlık bildirimleri bu cihazda veya tarayıcıda kullanılamıyor.',
    failed: 'Bu konum için yakınlık bildirimi gösterilemedi.',
  },
};

const notifiedQuestTargetIds = new Set<string>();

const MapQuestView: React.FC<MapQuestViewProps> = ({ lang, features, unlockedRewards, onRewardFound, onAuthRequired, navigationTarget, onClearNavigation, initialOpenScanner = false }) => {
  const { playNarration, currentNarration, isPlaying, pauseNarration } = useAudioGuide();
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [pitch, setPitch] = useState<number>(55);
  const [bearing, setBearing] = useState<number>(-15);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [activeStyle, setActiveStyle] = useState<string>(GEOAPIFY_MAPTILER_3D);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const userLocationRef = useRef<[number, number] | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(initialOpenScanner);
  const [showARGuide, setShowARGuide] = useState(false);
  const [selectedNavTarget, setSelectedNavTarget] = useState<{ name: string; lat: number; lon: number; questTargetId?: string } | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [canSendQuestNotifications, setCanSendQuestNotifications] = useState<boolean | null>(null);
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);
  const notificationPermissionRequestRef = useRef<Promise<boolean> | null>(null);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<'quest' | 'poi' | 'hotel'>('quest');
  const [playingQuestVideo, setPlayingQuestVideo] = useState<{ url: string; title: string } | null>(null);
  const [playingQuestPanorama, setPlayingQuestPanorama] = useState<{ url: string; title: string; haov?: number } | null>(null);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [routeDistance, setRouteDistance] = useState<number | null>(null);
  const [routeTime, setRouteTime] = useState<number | null>(null);
  const [isRouteLoading, setIsRouteLoading] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [isHudHidden, setIsHudHidden] = useState(false);

  const isPhase1Done = PHASE_1_POIS.every(id => isPoiRewardUnlocked(id, unlockedRewards));
  const isPhase2Done = isPhase1Done && PHASE_2_POIS.every(id => isPoiRewardUnlocked(id, unlockedRewards));
  const isPhase3Done = isPhase2Done && PHASE_3_POIS.every(id => isPoiRewardUnlocked(id, unlockedRewards));
  const isGrandFinaleDone = isPhase3Done && GRAND_FINALE_POIS.every(id => isPoiRewardUnlocked(id, unlockedRewards));
  const currentPhase: QuestPhaseNumber = !isPhase1Done ? 1 : !isPhase2Done ? 2 : !isPhase3Done ? 3 : 4;

  const currentNavTargetColor = useMemo(() => {
    if (!selectedNavTarget) return '#10b981';
    const target = QUEST_TARGETS.find(
      (q) =>
        q.id === selectedNavTarget.name ||
        q.name.bs === selectedNavTarget.name ||
        q.name.en === selectedNavTarget.name
    );
    const matchedLoc = LOCATIONS.find(
      (l) =>
        l.id === selectedNavTarget.name ||
        l.name.bs === selectedNavTarget.name ||
        l.name.en === selectedNavTarget.name
    );
    const targetId = target?.id || matchedLoc?.id || '';
    return POI_COLORS[targetId] || '#10b981';
  }, [selectedNavTarget]);

  const requestQuestNotificationPermission = (): Promise<boolean> => {
    if (notificationPermissionRequestRef.current) return notificationPermissionRequestRef.current;

    const request = (async () => {
      try {
        let granted = false;
        if (Capacitor.isNativePlatform()) {
          granted = (await LocalNotifications.requestPermissions()).display === 'granted';
        } else if (typeof Notification !== 'undefined' && Notification.requestPermission) {
          granted = (await Notification.requestPermission()) === 'granted';
        } else {
          throw new Error('Notification permission API is unavailable.');
        }

        setCanSendQuestNotifications(granted);
        setNotificationNotice(granted ? null : QUEST_NOTIFICATION_MESSAGES[lang].denied);
        if (!granted) console.warn('Quest proximity notifications are not permitted.');
        return granted;
      } catch (error) {
        console.error('Could not enable quest proximity notifications:', error);
        setCanSendQuestNotifications(false);
        setNotificationNotice(QUEST_NOTIFICATION_MESSAGES[lang].unavailable);
        return false;
      } finally {
        notificationPermissionRequestRef.current = null;
      }
    })();

    notificationPermissionRequestRef.current = request;
    return request;
  };

  const handleStartNavigation = (name: string, lat: number, lon: number, questTargetId?: string) => {
    const isQuestTarget = !!questTargetId && QUEST_TARGETS.some((target) => target.id === questTargetId);
    setSelectedNavTarget({ name, lat, lon, questTargetId: isQuestTarget ? questTargetId : undefined });
    setIsNavigating(true);
    if (isQuestTarget && questTargetId && !isPoiRewardUnlocked(questTargetId, unlockedRewards)) {
      void requestQuestNotificationPermission();
    }
    if (map.current && userLocationRef.current) {
      map.current.flyTo({
        center: [userLocationRef.current[0], userLocationRef.current[1]],
        zoom: activeStyle === OFFLINE_STYLE ? 15 : 17.5,
        pitch: 60,
        bearing: -15,
        duration: 2000
      });
    }
  };

  useEffect(() => {
    if (!navigationTarget || !Number.isFinite(navigationTarget.lat) || !Number.isFinite(navigationTarget.lon)) return;
    handleStartNavigation(navigationTarget.name, navigationTarget.lat, navigationTarget.lon, navigationTarget.id);
    onClearNavigation?.();
  }, [navigationTarget]);

  const handleToggleARMode = () => {
    if (!showARGuide && isNavigating) {
      setIsNavigating(false);
      setSelectedNavTarget(null);
      clearRoute();
    }
    setShowARGuide(previous => !previous);
  };

  const markersRef = useRef<{ [key: string]: maplibregl.Marker }>({});
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const gpsFilterRef = useRef(new AdaptiveLowPassFilter()); // PRO FIX: Instantiate filter

  useEffect(() => {
    (window as any).startNavigationFromPopup = (name: string, lat: number, lon: number, questTargetId?: string) => {
      // Close any open popups to declutter the screen
      const popups = document.getElementsByClassName('maplibregl-popup');
      for (let i = 0; i < popups.length; i++) {
        (popups[i] as HTMLElement).remove();
      }
      handleStartNavigation(name, lat, lon, questTargetId);
    };
    (window as any).startArTrailFromPopup = (poiId: string, name: string, lat: number, lon: number) => {
      const popups = document.getElementsByClassName('maplibregl-popup');
      for (let i = 0; i < popups.length; i++) {
        (popups[i] as HTMLElement).remove();
      }
      handleStartNavigation(name, lat, lon, poiId);
      setShowARGuide(true);
    };
    (window as any).playQuestVideo = (videoUrl: string, title?: string) => {
      setPlayingQuestVideo({ url: videoUrl, title: title || (lang === 'bs' ? 'Cinematic Video' : 'Cinematic Video') });
    };
    (window as any).openQuestPanorama = (panoramaUrl: string, title?: string, haov: number = 270) => {
      const popups = document.getElementsByClassName('maplibregl-popup');
      for (let i = 0; i < popups.length; i++) {
        (popups[i] as HTMLElement).remove();
      }
      setPlayingQuestPanorama({
        url: panoramaUrl,
        title: title || (lang === 'bs' ? 'Panoramski Prikaz 270°' : '270° Panoramic View'),
        haov: haov || 270
      });
    };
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
    return () => {
      delete (window as any).startNavigationFromPopup;
      delete (window as any).playQuestVideo;
      delete (window as any).openQuestPanorama;
      delete (window as any).playPoiAudio;
    };
  }, [activeStyle, lang, currentNarration, isPlaying, unlockedRewards, playNarration, pauseNarration]);

  useEffect(() => {
    globalPMTilesProtocol.init();
    ensureTuzlaOfflineMapDownloaded().catch((err) => console.warn('Offline cache init:', err));
  }, []);

  const applyGeoapifyPaintOverrides = (mapInstance: maplibregl.Map) => {
    const safeSet = (layerId: string, prop: string, value: any) => {
      try { if (mapInstance.getLayer(layerId)) mapInstance.setPaintProperty(layerId, prop, value); } catch (_) { }
    };
    safeSet('background', 'background-color', '#ebf0d2');
    safeSet('landuse-residential', 'fill-color', '#d5c2a7');
    safeSet('landcover_grass', 'fill-color', '#91e147');
    safeSet('park', 'fill-color', 'rgba(163, 219, 65, 0.82)');
    safeSet('landcover_wood', 'fill-color', '#95b959');
    safeSet('road_path', 'line-color', '#656262');
    safeSet('road_minor', 'line-color', '#ffffff');
    safeSet('road_trunk_primary', 'line-color', '#f4ca61');
    safeSet('road_secondary_tertiary', 'line-color', '#fcfb8f');
    safeSet('building-3d', 'fill-extrusion-color', '#e9edf6');
  };

  useEffect(() => {
    if (!mapContainer.current || map.current) return;
    const initialStyle = navigator.onLine ? GEOAPIFY_MAPTILER_3D : OFFLINE_STYLE_SPEC;
    const mapInstance = new maplibregl.Map({
      container: mapContainer.current, style: initialStyle, center: [TUZLA_CENTER[1], TUZLA_CENTER[0]],
      zoom: 15.5, pitch: 55, bearing: -15, dragRotate: true, pitchWithRotate: true, touchPitch: true, touchZoomRotate: true, attributionControl: false,
    });
    map.current = mapInstance;
    mapInstance.on('load', () => {
      setIsLoaded(true);
      mapInstance.dragRotate.enable(); mapInstance.touchPitch.enable(); mapInstance.touchZoomRotate.enable();
      mapInstance.on('pitch', () => setPitch(Math.round(mapInstance.getPitch())));
      mapInstance.on('rotate', () => setBearing(Math.round(mapInstance.getBearing())));
      if (mapInstance.getStyle().name?.toLowerCase().includes('maptiler') || (mapInstance as any)._requestedStyleURL?.includes('geoapify')) applyGeoapifyPaintOverrides(mapInstance);
      mapInstance.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'bottom-right');
      if (initialStyle === OFFLINE_STYLE_SPEC) {
        mapInstance.setMaxZoom(16);
        if (mapInstance.getZoom() > 16) mapInstance.setZoom(16);
      }
    });
    mapInstance.on('styledata', () => {
      if (map.current) {
        const styleName = map.current.getStyle()?.name?.toLowerCase() || '';
        const reqUrl = (map.current as any)._requestedStyleURL || '';
        if (styleName.includes('maptiler') || reqUrl.includes('geoapify')) {
          applyGeoapifyPaintOverrides(map.current);
        }
      }
    });
    mapInstance.on('error', async (e) => {
      const msg = e.error?.message || '';
      console.warn('🗺️ Map style notice:', msg);
      if (!navigator.onLine && !isOfflineMode) {
        setIsOfflineMode(true);
        setActiveStyle(OFFLINE_STYLE);
        mapInstance.setMaxZoom(16);
        if (mapInstance.getZoom() > 16) mapInstance.setZoom(16);
        mapInstance.setStyle(OFFLINE_STYLE_SPEC);
        ensureTuzlaOfflineMapDownloaded().catch(() => { });
      }
    });
    return () => { mapInstance.remove(); map.current = null; };
  }, []);

  const handleSwitchLayer = (styleUrl: string) => {
    if (!map.current || activeStyle === styleUrl) {
      setShowLayerMenu(false);
      return;
    }

    setActiveStyle(styleUrl);
    if (styleUrl === OFFLINE_STYLE) {
      setIsOfflineMode(true);
      map.current.setMaxZoom(16);
      if (map.current.getZoom() > 16) map.current.setZoom(16);
      map.current.setStyle(OFFLINE_STYLE_SPEC);
      ensureTuzlaOfflineMapDownloaded().catch(() => { });
    } else {
      setIsOfflineMode(false);
      map.current.setMaxZoom(20);
      map.current.setStyle(styleUrl);
    }
    map.current.once('style.load', () => {
      setIsLoaded(true);
      if (isNavigating && selectedNavTarget) {
        const start = userLocationRef.current || [TUZLA_CENTER[1], TUZLA_CENTER[0]];
        calculateRoute(start, selectedNavTarget);
      }
    });
    setShowLayerMenu(false);
  };

  useEffect(() => {
    if (!map.current || !isLoaded) return;
    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};
    const visibleTargets = QUEST_TARGETS.filter((target) => {
      if (currentPhase === 1) return PHASE_1_POIS.includes(target.id);
      if (currentPhase === 2) return PHASE_1_POIS.includes(target.id) || PHASE_2_POIS.includes(target.id);
      if (currentPhase === 3) return PHASE_1_POIS.includes(target.id) || PHASE_2_POIS.includes(target.id) || PHASE_3_POIS.includes(target.id);
      return true;
    });
    visibleTargets.forEach((target) => {
      const isUnlocked = unlockedRewards.includes(target.id);
      const matchedLoc = LOCATIONS.find((l) => l.id === target.id || l.id.toLowerCase() === target.id.toLowerCase() || l.name.bs.toLowerCase().includes(target.name.bs.toLowerCase()) || l.name.en.toLowerCase().includes(target.name.en.toLowerCase()));
      const coords = QUEST_TARGET_COORDS[target.id] || (matchedLoc ? { lat: matchedLoc.coordinates[0], lon: matchedLoc.coordinates[1] } : null);
      if (!coords) return;
      const title = target.name[lang] || target.name.bs;
      const imageUrl = target.Image || matchedLoc?.image || '/assets/Gallery/QuestQRLocations/trgslobode.webp';
      const description = matchedLoc?.description?.[lang] || matchedLoc?.description?.bs || matchedLoc?.description?.en || (lang === 'bs' ? 'Kulturna i historijska znamenitost grada Tuzle.' : 'Cultural and historical landmark of Tuzla.');
      const customPoiColor = POI_COLORS[target.id] || '#3b82f6';
      const el = document.createElement('div');
      el.className = 'quest-target-marker cursor-pointer select-none';
      el.style.width = '42px';
      el.style.height = '42px';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';

      el.innerHTML = `<div class="relative flex items-center justify-center group pointer-events-auto transition-transform duration-200 ease-out hover:scale-110 active:scale-95" title="${title}"><div class="w-10 h-10 rounded-2xl flex items-center justify-center shadow-2xl border-2 pointer-events-none" style="background-color: ${customPoiColor}; border-color: ${isUnlocked ? '#fef08a' : '#ffffff'}; box-shadow: 0 0 12px ${customPoiColor};"><span class="text-xs font-black text-white pointer-events-none">${isUnlocked ? '★' : '🔒'}</span></div><div class="absolute -bottom-1 w-2.5 h-2.5 rotate-45 rounded-sm pointer-events-none" style="background-color: ${customPoiColor};"></div></div>`;
      const marker = new maplibregl.Marker(el).setLngLat([coords.lon, coords.lat]).addTo(map.current!);
      const hasVideo = !!(target as any).video && (isUnlocked || target.id === 'mesa_selimovic');
      const videoBtnHtml = hasVideo
        ? `<button onclick="window.playQuestVideo('${(target as any).video}', '${title.replace(/'/g, "\\'")}')" style="background: linear-gradient(135deg, #f59e0b, #d97706); border: none; border-radius: 10px; color: #090d16; padding: 7px 10px; font-weight: 900; font-size: 10px; cursor: pointer; font-family: 'Quicksand', sans-serif; box-shadow: 0 4px 12px rgba(245, 158, 11, 0.4); display: flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">🎬 Video</button>`
        : '';

      // 270 Panorama button temporarily hidden
      const panoramaBtnHtml = '';

      const noAudioPoiIds = ['salt_square', 'palancinkara', 'slapovi', 'bingo_city_centar', 'mesa_selimovic'];
      const hasAudio = !!(target as any).audio && !noAudioPoiIds.includes(target.id);
      const audioBtnHtml = hasAudio
        ? `<button onclick="window.playPoiAudio && window.playPoiAudio('${target.id}', '${title.replace(/'/g, "\\'")}', '${(target as any).audio}')" style="background: linear-gradient(135deg, #2563eb, #1d4ed8); border: none; border-radius: 10px; color: white; padding: 7px 11px; font-weight: 800; font-size: 10px; cursor: pointer; font-family: 'Quicksand', sans-serif; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4); display: flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;" title="${lang === 'bs' ? 'Audio Vodič' : 'Audio Guide'}">🎧 Audio</button>`
        : '';

      const popupHtml = `<div style="font-family: 'Quicksand', sans-serif; padding: 10px; background: #090d16; border-radius: 16px; color: white; width: 230px; border: 1px solid ${customPoiColor}; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.7);"><div style="position: relative; overflow: hidden; border-radius: 10px; height: 100px; margin-bottom: 8px; background: #1e293b;"><img src="${imageUrl}" alt="${title}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400'"/><div style="position: absolute; top: 4px; right: 4px; background: ${isUnlocked ? customPoiColor : 'rgba(15, 23, 42, 0.9)'}; color: #ffffff; padding: 2px 6px; border-radius: 8px; font-weight: 900; font-size: 9px;">${isUnlocked ? '★ ' + (lang === 'bs' ? 'Otključano' : 'Unlocked') : '🔒 ' + (lang === 'bs' ? 'Zaključano' : 'Locked')}</div></div><h4 style="font-weight: 800; font-size: 13px; margin: 0 0 4px 0; color: #f8fafc; line-height: 1.2;">${title}</h4><p style="font-size: 10px; margin: 0 0 10px 0; color: #94a3b8; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${description}</p><div style="display: flex; gap: 5px; flex-wrap: wrap;"><button onclick="window.startNavigationFromPopup('${title.replace(/'/g, "\\'")}', ${coords.lat}, ${coords.lon}, '${target.id}')" style="flex: 1; min-width: 78px; background: ${customPoiColor}; border: none; border-radius: 10px; color: white; padding: 7px 4px; font-weight: 800; font-size: 10px; cursor: pointer; font-family: 'Quicksand', sans-serif; box-shadow: 0 4px 12px ${customPoiColor}66; display: flex; align-items: center; justify-content: center; gap: 3px;">${lang === 'bs' ? '🧭 Navigacija' : '🧭 Navigate'}</button><button onclick="window.startArTrailFromPopup('${target.id}', '${title.replace(/'/g, "\\'")}', ${coords.lat}, ${coords.lon})" style="background: ${customPoiColor}25; border: 1.5px solid ${customPoiColor}; border-radius: 10px; color: ${customPoiColor}; padding: 7px 8px; font-weight: 900; font-size: 10px; cursor: pointer; font-family: 'Quicksand', sans-serif; box-shadow: 0 4px 12px ${customPoiColor}44; display: flex; align-items: center; justify-content: center; gap: 3px;" title="${lang === 'bs' ? 'AR Staza' : 'AR Trail'}">👣 AR</button>${audioBtnHtml}${videoBtnHtml}${panoramaBtnHtml}</div></div>`;
      const popup = new maplibregl.Popup({ offset: 25, closeButton: false, maxWidth: '240px' }).setHTML(popupHtml);
      marker.setPopup(popup);
      markersRef.current[target.id] = marker;
    });
    return () => { Object.values(markersRef.current).forEach((m) => m.remove()); markersRef.current = {}; };
  }, [isLoaded, unlockedRewards, lang, currentPhase]);

  const clearRoute = () => {
    if (map.current) {
      try {
        if (map.current.getLayer('route-layer')) map.current.removeLayer('route-layer');
        if (map.current.getLayer('route-layer-casing')) map.current.removeLayer('route-layer-casing');
        if (map.current.getSource('route-source')) map.current.removeSource('route-source');
      } catch (err) { console.warn('Error clearing route layers:', err); }
    }
    setRouteDistance(null); setRouteTime(null);
  };

  const calculateRoute = async (startLoc: [number, number], target: { name: string; lat: number; lon: number }) => {
    if (!map.current || !isLoaded) return;
    setIsRouteLoading(true);
    try {
      const ROUTE_MAP_KEY = (import.meta as any).env?.VITE_GEOAPIFY_ROUTING_API || '';
      const apiKey = (import.meta as any).env?.VITE_GEOAPIFY_ROUTING_API || (import.meta as any).env?.VITE_GEOAPIFY_STATIC_API || ROUTE_MAP_KEY;
      const startLng = startLoc[0];
      const startLat = startLoc[1];
      const url = `https://api.geoapify.com/v1/routing?waypoints=${startLat},${startLng}|${target.lat},${target.lon}&mode=walk&details=instruction_details,elevation&apiKey=${apiKey}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Routing API request failed');
      const data = await res.json();
      if (!data || !data.features || data.features.length === 0) throw new Error('No route found');
      const routeFeature = data.features[0];
      setRouteDistance(routeFeature.properties.distance);
      setRouteTime(routeFeature.properties.time);
      if (!map.current) return;
      if (map.current.getSource('route-source')) {
        (map.current.getSource('route-source') as maplibregl.GeoJSONSource).setData(data);
      } else {
        map.current.addSource('route-source', { type: 'geojson', data: data });
        map.current.addLayer({
          id: 'route-layer-casing',
          type: 'line',
          source: 'route-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#581c87', 'line-width': 10, 'line-opacity': 0.7 }
        });
        map.current.addLayer({
          id: 'route-layer',
          type: 'line',
          source: 'route-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#a855f7', 'line-width': 5, 'line-opacity': 0.95 }
        });
      }
      // Fly into user location to start navigation view
      if (map.current) {
        map.current.flyTo({
          center: [startLng, startLat],
          zoom: activeStyle === OFFLINE_STYLE ? 15 : 17.5,
          pitch: 60,
          bearing: -15,
          duration: 2000
        });
      }
    } catch (error) {
      console.warn('Geoapify route fallback triggered:', error);
      const startLng = startLoc[0];
      const startLat = startLoc[1];
      const distMeters = getDistance(startLat, startLng, target.lat, target.lon);
      setRouteDistance(distMeters);
      setRouteTime(distMeters / 1.4);
      if (map.current) {
        map.current.flyTo({
          center: [startLng, startLat],
          zoom: activeStyle === OFFLINE_STYLE ? 15 : 17.5,
          pitch: 60,
          bearing: -15,
          duration: 2000
        });
      }
    } finally { setIsRouteLoading(false); }
  };

  useEffect(() => {
    if (isNavigating && selectedNavTarget && isLoaded) {
      const start = userLocationRef.current || [TUZLA_CENTER[1], TUZLA_CENTER[0]];
      calculateRoute(start, selectedNavTarget);
    } else { clearRoute(); }
  }, [isNavigating, selectedNavTarget, isLoaded]);

  const { position: rawGeoPosition } = useGeolocationWatcher({
    onError: (err) => console.error("MapQuest Geolocation Error:", err),
  });
  const stepCounter = useQuestStepCounter({
    currentPhase,
    geoPosition: rawGeoPosition
      ? {
          lat: rawGeoPosition.lat,
          lng: rawGeoPosition.lng,
          accuracy: rawGeoPosition.accuracy,
          timestamp: rawGeoPosition.timestamp,
          altitude: rawGeoPosition.elevation,
        }
      : null,
  });

  useEffect(() => {
    const targetId = selectedNavTarget?.questTargetId;
    if (
      !isNavigating ||
      document.visibilityState !== 'visible' ||
      !targetId ||
      canSendQuestNotifications !== true ||
      !rawGeoPosition
    ) return;
    if (isPoiRewardUnlocked(targetId, unlockedRewards) || notifiedQuestTargetIds.has(targetId)) return;

    const coords = QUEST_TARGET_COORDS[targetId];
    if (!coords) return;
    const distance = getDistance(rawGeoPosition.lat, rawGeoPosition.lng, coords.lat, coords.lon);
    if (!isWithinQuestProximity(distance)) return;

    const target = QUEST_TARGETS.find((questTarget) => questTarget.id === targetId);
    if (!target) return;

    notifiedQuestTargetIds.add(targetId);
    const poiName = target.name[lang] || target.name.en || target.name.bs;
    const copy = getQuestProximityNotification(targetId, poiName, lang);
    const notificationId = QUEST_TARGETS.findIndex((questTarget) => questTarget.id === targetId) + 1;

    void LocalNotifications.schedule({
      notifications: [{ id: notificationId, title: copy.title, body: copy.body }],
    }).catch((error) => {
      console.error(`Could not send proximity notification for ${targetId}:`, error);
      setNotificationNotice(QUEST_NOTIFICATION_MESSAGES[lang].failed);
    });
  }, [rawGeoPosition, selectedNavTarget, isNavigating, canSendQuestNotifications, unlockedRewards, lang]);

  const hasFlownToUserRef = useRef<boolean>(false);

  // User Marker Update driven by single geolocation watcher stream
  useEffect(() => {
    if (!rawGeoPosition) return;

    const rawLat = rawGeoPosition.lat;
    const rawLng = rawGeoPosition.lng;

    let targetLat = null; let targetLng = null;
    if (selectedNavTarget) { targetLat = selectedNavTarget.lat; targetLng = selectedNavTarget.lon; }
    else {
      const lockedPoints = LOCATIONS.filter(l => !unlockedRewards.includes(l.id) && l.category !== 'hotel' && l.category !== 'food' && l.category !== 'shop');
      if (lockedPoints.length > 0) {
        let closest = lockedPoints[0];
        let minDist = getDistance(rawLat, rawLng, closest.coordinates[0], closest.coordinates[1]);
        lockedPoints.forEach(p => { const d = getDistance(rawLat, rawLng, p.coordinates[0], p.coordinates[1]); if (d < minDist) { minDist = d; closest = p; } });
        targetLat = closest.coordinates[0]; targetLng = closest.coordinates[1];
      }
    }

    let distance = Infinity;
    if (targetLat !== null && targetLng !== null) {
      distance = getDistance(rawLat, rawLng, targetLat, targetLng);
    }

    const smoothed = gpsFilterRef.current.update(rawLat, rawLng, distance);
    const latitude = smoothed.lat;
    const longitude = smoothed.lng ?? rawLng;

    setUserLocation([latitude, longitude]);
    userLocationRef.current = [longitude, latitude];

    if (map.current && isLoaded) {
      if (!userMarkerRef.current) {
        const el = document.createElement('div');
        el.className = 'user-gps-marker';
        el.innerHTML = `<div class="relative flex items-center justify-center w-6 h-6"><div class="absolute w-full h-full bg-purple-500 rounded-full animate-ping opacity-75"></div><div class="relative w-4 h-4 bg-purple-600 border-2 border-white rounded-full shadow-lg"></div></div>`;
        userMarkerRef.current = new maplibregl.Marker(el).setLngLat([longitude, latitude]).addTo(map.current);
      } else {
        userMarkerRef.current.setLngLat([longitude, latitude]);
      }
      (window as any).currentUserLngLat = [longitude, latitude];

      // Smooth initial fly-in to user location once GPS lock is acquired
      if (!hasFlownToUserRef.current) {
        hasFlownToUserRef.current = true;
        map.current.flyTo({ center: [longitude, latitude], zoom: activeStyle === OFFLINE_STYLE ? 15 : 17, pitch: 60, bearing: -15, duration: 2500 });
      }
    }
  }, [rawGeoPosition, isLoaded, navigationTarget, unlockedRewards, selectedNavTarget, activeStyle]);

  const handleEndNavigation = () => {
    setIsNavigating(false); setSelectedNavTarget(null); setRouteDistance(null); setRouteTime(null);
    if (onClearNavigation) onClearNavigation();
  };

  const [splitHeight, setSplitHeight] = useState<number>(35);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  const handleDragStart = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDraggingSplit(true);
  };

  useEffect(() => {
    if (!isDraggingSplit) return;
    const handleMove = (e: MouseEvent | TouchEvent) => {
      const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
      const containerHeight = window.innerHeight - 88;
      const percentage = Math.min(80, Math.max(15, (clientY / containerHeight) * 100));
      setSplitHeight(percentage);
    };
    const handleEnd = () => setIsDraggingSplit(false);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('touchmove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchend', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchend', handleEnd);
    };
  }, [isDraggingSplit]);

  useEffect(() => {
    if (map.current) { const timer = setTimeout(() => { map.current?.resize(); }, 100); return () => clearTimeout(timer); }
  }, [showARGuide, splitHeight]);

  const unlockedItemsCount = unlockedRewards.length;
  const totalItemsCount = QUEST_TARGETS.length;

  return (
    <div className="h-[calc(100vh-70px)] w-full relative flex flex-col overflow-hidden bg-slate-950 font-quicksand select-none">
      {/* 3D Map Container */}
      <div
        ref={mapContainer}
        style={{ height: showARGuide ? `${splitHeight}%` : '100%' }}
        className={`w-full relative overflow-hidden z-0 ${showARGuide ? 'flex-shrink-0 border-b border-amber-500/40 shadow-2xl' : 'flex-1'}`}
      />

      {notificationNotice && (
        <div role="status" aria-live="polite" className="absolute top-3 left-1/2 -translate-x-1/2 z-[80] max-w-[calc(100%-1.5rem)] flex items-center gap-3 rounded-xl border border-amber-400/40 bg-slate-950/95 px-4 py-3 text-xs font-semibold text-slate-100 shadow-xl">
          <span>{notificationNotice}</span>
          <button onClick={() => setNotificationNotice(null)} aria-label={lang === 'bs' ? 'Zatvori obavijest' : 'Dismiss notification message'} className="shrink-0 text-slate-400 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {showARGuide && (
        <>
          <div
            onMouseDown={handleDragStart}
            onTouchStart={handleDragStart}
            className="h-3.5 w-full bg-slate-900/90 hover:bg-amber-500/40 active:bg-amber-500/60 cursor-ns-resize flex items-center justify-center border-y border-amber-500/40 z-40 shrink-0 transition-colors"
            title={lang === 'bs' ? 'Povuci za promjenu veličine mape i AR vodiča' : 'Drag to resize map and AR guide'}
          >
            <div className="w-12 h-1 bg-amber-400/80 rounded-full" />
          </div>
          <div
            style={{ height: `calc(${100 - splitHeight}% - 14px)` }}
            className="w-full relative flex flex-col bg-slate-950 overflow-hidden shadow-2xl shrink-0 z-10"
          >
            <ARGuide
              lang={lang}
              features={features}
              initialTarget={selectedNavTarget ? LOCATIONS.find(location => location.name.bs === selectedNavTarget.name || location.name.en === selectedNavTarget.name || location.id === selectedNavTarget.name) : null}
              unlockedRewards={unlockedRewards}
              onRewardFound={onRewardFound}
              onAuthRequired={onAuthRequired}
              initialTrailActive={true}
              onNavigate={(poi) => {
                setShowARGuide(false);
                handleStartNavigation(poi.name[lang] || poi.name.bs, poi.coordinates[0], poi.coordinates[1], poi.id);
              }}
            />
          </div>
        </>
      )}

      {/* TOP HUD CONTAINER WITH HIDE / SHOW ANIMATION */}
      <div
        className={`absolute top-2.5 inset-x-0 mx-auto z-30 w-[78%] max-w-[380px] transition-transform duration-300 ease-in-out pointer-events-auto ${isHudHidden ? '-translate-y-[calc(100%+16px)] pointer-events-none' : 'translate-y-0'
          }`}
      >
        <div className="bg-slate-900/95 backdrop-blur-xl px-3.5 py-2.5 rounded-2xl border border-blue-500/30 shadow-2xl flex flex-col gap-2 relative">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping" />
              {lang === 'bs' ? 'Tuzla Potraga' : 'Tuzla Quest'}
            </h2>
            <div className="flex items-center gap-1.5">
              <div className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-[9px] font-black text-blue-400">
                {unlockedItemsCount} / {totalItemsCount} {lang === 'bs' ? 'Otključano' : 'Unlocked'}
              </div>
              <button
                onClick={() => setIsHudHidden(true)}
                className="p-1 rounded-full bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-all active:scale-95"
                title={lang === 'bs' ? 'Sakrij zaglavlje' : 'Hide HUD'}
              >
                <ChevronUp size={14} />
              </button>
            </div>
          </div>
          <div className="flex gap-1.5">
            <button onClick={() => setIsScannerOpen(true)} className="flex-1 flex flex-col items-center gap-0.5 py-1.5 bg-gradient-to-b from-amber-500/20 to-amber-600/10 hover:from-amber-500 hover:to-amber-600 text-amber-300 hover:text-slate-950 rounded-xl border border-amber-500/30 transition-all active:scale-95 shadow-md"><QrCode className="w-4 h-4" /><span className="text-[8px] font-black uppercase tracking-wider">QR Code</span></button>
            <button onClick={handleToggleARMode} className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded-xl border transition-all active:scale-95 shadow-md ${showARGuide ? 'bg-purple-500 text-slate-950 border-purple-300' : 'bg-gradient-to-b from-purple-500/20 to-purple-600/10 hover:from-purple-500 hover:to-purple-600 text-purple-300 hover:text-slate-950 border-purple-500/30'}`}><Compass className="w-4 h-4" /><span className="text-[8px] font-black uppercase tracking-wider">AR Guide</span></button>
            <button onClick={() => setIsPresetModalOpen(true)} className="flex-1 flex flex-col items-center gap-0.5 py-1.5 bg-gradient-to-b from-blue-500/20 to-blue-600/10 hover:from-blue-500 hover:to-blue-600 text-blue-300 hover:text-white rounded-xl border border-blue-500/30 transition-all active:scale-95 shadow-md"><Route className="w-4 h-4" /><span className="text-[8px] font-black uppercase tracking-wider">GPS Route</span></button>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2">
            <div className="flex min-w-0 items-center gap-2 text-slate-200">
              <Footprints className="h-4 w-4 shrink-0 text-emerald-300" />
              <span className="truncate text-[10px] font-black uppercase tracking-wide">
                {lang === 'bs' ? 'Koraci' : 'Steps'}: {stepCounter.totalSteps.toLocaleString()}
              </span>
              <span className="shrink-0 text-[9px] text-slate-400">
                {Math.round(stepCounter.totalDistanceMeters).toLocaleString()} m
              </span>
            </div>
            <button
              type="button"
              onClick={stepCounter.toggleEnabled}
              aria-pressed={stepCounter.isEnabled}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wide transition-colors ${
                stepCounter.isEnabled
                  ? 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              {stepCounter.isEnabled ? (
                <span className="flex items-center gap-1"><Pause size={12} />{lang === 'bs' ? 'Pauza' : 'Pause'}</span>
              ) : (
                <span className="flex items-center gap-1"><Play size={12} />{lang === 'bs' ? 'Pokreni' : 'Start'}</span>
              )}
            </button>
          </div>
          {stepCounter.syncError && (
            <p role="status" className="text-[9px] font-semibold text-amber-200">
              {lang === 'bs' ? 'Sinhronizacija koraka nije uspjela.' : 'Step sync failed; progress remains on this device.'}
            </p>
          )}
        </div>
      </div>

      {/* SMALL ARROW INDICATOR TAB WHEN HUD IS HIDDEN */}
      {isHudHidden && (
        <button
          onClick={() => setIsHudHidden(false)}
          className="absolute top-2 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 bg-slate-900/90 backdrop-blur-md border border-amber-500/40 rounded-full text-amber-400 hover:text-amber-300 shadow-2xl flex items-center gap-1 transition-all text-[9px] font-black uppercase tracking-wider animate-bounce cursor-pointer active:scale-95"
          title={lang === 'bs' ? 'Prikaži zaglavlje' : 'Tap to show HUD'}
        >
          <ChevronDown size={12} />
          <span>{lang === 'bs' ? 'Tuzla Potraga' : 'Tuzla Quest'}</span>
        </button>
      )}

      {/* FLOATING ACTION BUTTONS (LOCATION, RULES, LAYERS) */}
      <div
        className="absolute z-30 flex items-center gap-1.5 transition-all duration-150 left-3"
        style={showARGuide ? { bottom: `calc(${100 - splitHeight}% + 14px)` } : { bottom: '0.85rem' }}
      >
        <button
          onClick={() => {
            if (userLocationRef.current && map.current) {
              map.current.flyTo({
                center: [userLocationRef.current[0], userLocationRef.current[1]],
                zoom: activeStyle === OFFLINE_STYLE ? 15 : 17.5,
                pitch: 60,
                bearing: -15,
                duration: 2000
              });
            } else if (rawGeoPosition && map.current) {
              map.current.flyTo({
                center: [rawGeoPosition.lng, rawGeoPosition.lat],
                zoom: activeStyle === OFFLINE_STYLE ? 15 : 17.5,
                pitch: 60,
                bearing: -15,
                duration: 2000
              });
            } else if (navigator.geolocation && map.current) {
              navigator.geolocation.getCurrentPosition((pos) => {
                const { longitude, latitude } = pos.coords;
                userLocationRef.current = [longitude, latitude];
                setUserLocation([latitude, longitude]);
                map.current?.flyTo({
                  center: [longitude, latitude],
                  zoom: activeStyle === OFFLINE_STYLE ? 15 : 17.5,
                  pitch: 60,
                  bearing: -15,
                  duration: 2000
                });
              });
            }
          }}
          className="w-9 h-9 flex items-center justify-center bg-purple-600/90 backdrop-blur-xl border border-purple-400/40 rounded-full shadow-lg text-white active:scale-95 transition-all hover:bg-purple-500"
          title={lang === 'bs' ? 'Moja Lokacija' : 'My Location'}
        >
          <Navigation size={16} />
        </button>
        <button onClick={() => setShowRules((prev) => !prev)} className="w-9 h-9 flex items-center justify-center bg-slate-900/90 backdrop-blur-xl border border-purple-400/30 rounded-full shadow-lg text-purple-400 hover:text-white active:scale-95 transition-all" title={lang === 'bs' ? 'Pravila Potrage' : 'Quest Rules'}><Info size={16} /></button>
        <button onClick={() => setShowLayerMenu((prev) => !prev)} className="w-9 h-9 flex items-center justify-center bg-slate-900/90 backdrop-blur-xl border border-purple-400/40 rounded-full shadow-xl text-purple-400 hover:text-white hover:border-purple-400 active:scale-95 transition-all" title={lang === 'bs' ? 'Promijeni Sloj Mape' : 'Switch Map Layer'}><Layers size={16} /></button>
      </div>

      {/* Layer Menu Dropdown */}
      <AnimatePresence>
        {showLayerMenu && (
          <motion.div initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.9 }} className="absolute z-30 w-64 p-3 bg-slate-900/95 backdrop-blur-2xl border border-blue-500/30 rounded-2xl shadow-2xl space-y-1.5 transition-all duration-150 left-3" style={{ bottom: '4.5rem' }}>
            <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-2 py-1 border-b border-white/5 flex items-center justify-between"><span>{lang === 'bs' ? 'Sloj Mape' : 'Map Layer'}</span><Layers size={12} className="text-blue-400" /></div>
            {MAP_LAYER_OPTIONS.map((layerOpt) => {
              const isSelected = activeStyle === layerOpt.url;
              return (
                <button key={layerOpt.id} onClick={() => handleSwitchLayer(layerOpt.url)} className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold text-left flex items-center justify-between transition-all ${isSelected ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
                  <span className="truncate">{layerOpt.name[lang as 'bs' | 'en'] || layerOpt.name.bs}</span>
                  {isSelected && <Check size={14} className="shrink-0 text-white" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quest Game Rules Dialog */}
      <AnimatePresence>
        {showRules && (
          <motion.div initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }} className="absolute z-40 max-w-[300px] p-4 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-amber-500/40 shadow-2xl text-xs text-slate-200 left-3" style={{ bottom: '4.5rem' }}>
            <div className="flex items-center justify-between mb-2 pb-1 border-b border-white/10">
              <span className="font-black text-amber-400 uppercase tracking-wide text-[10px]">{QUEST_GAME_RULES[lang]?.title || QUEST_GAME_RULES.en.title}</span>
              <button onClick={() => setShowRules(false)} className="text-white/60 hover:text-white"><X size={14} /></button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300 font-medium">{QUEST_GAME_RULES[lang]?.text || QUEST_GAME_RULES.en.text}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Presets Modal */}
      <AnimatePresence>
        {isPresetModalOpen && (
          <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', damping: 25, stiffness: 350 }} className="w-full max-w-lg overflow-hidden border bg-slate-900/95 backdrop-blur-2xl border-blue-500/30 rounded-3xl shadow-2xl flex flex-col max-h-[80vh]">
              <div className="p-5 border-b border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2"><Compass className="text-blue-400" size={22} />{lang === 'bs' ? 'Odaberi Odredište Potrage' : 'Choose Quest Target'}</h3>
                  <p className="text-xs font-bold text-slate-400 mt-0.5">{lang === 'bs' ? 'Započni pješačku GPS rutu do lokacije' : 'Start a walking GPS route to the location'}</p>
                </div>
                <button onClick={() => setIsPresetModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full text-slate-400 hover:text-white transition-all"><X size={18} /></button>
              </div>
              <div className="px-5 py-2 border-b border-white/5 flex gap-2">
                <button onClick={() => setActiveModalTab('quest')} className={`flex-1 py-2.5 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all ${activeModalTab === 'quest' ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><Trophy size={14} />{lang === 'bs' ? 'Ciljevi' : 'Targets'}</button>
                <button onClick={() => setActiveModalTab('poi')} className={`flex-1 py-2.5 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all ${activeModalTab === 'poi' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><Landmark size={14} />{lang === 'bs' ? 'Znamenitosti' : 'Attractions'}</button>
                <button onClick={() => setActiveModalTab('hotel')} className={`flex-1 py-2.5 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all ${activeModalTab === 'hotel' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><HotelIcon size={14} />{lang === 'bs' ? 'Hoteli' : 'Hotels'}</button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-3 custom-scrollbar">
                {activeModalTab === 'quest' ? (
                  QUEST_TARGETS.map((target) => {
                    const isUnlocked = unlockedRewards.includes(target.id);
                    const coords = QUEST_TARGET_COORDS[target.id];
                    const title = target.name[lang] || target.name.bs;
                    return (
                      <button key={target.id} onClick={() => { if (coords) { handleStartNavigation(title, coords.lat, coords.lon, target.id); setIsPresetModalOpen(false); } }} className="w-full p-3.5 bg-white/5 hover:bg-amber-500/20 hover:border-amber-500/50 border border-white/5 rounded-2xl transition-all flex items-center justify-between group text-left">
                        <div className="flex items-center gap-3.5">
                          <img src={target.Image} alt={title} className="w-12 h-12 rounded-xl object-cover border border-white/10 shadow-md" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                          <div>
                            <h4 className="font-extrabold text-sm text-white group-hover:text-amber-300 transition-colors">{title}</h4>
                            <span className={`text-[10px] uppercase font-black tracking-wider ${isUnlocked ? 'text-amber-400' : 'text-blue-400/80'}`}>{isUnlocked ? '★ ' + (lang === 'bs' ? 'Otključano' : 'Unlocked') : '🔒 ' + (lang === 'bs' ? 'Zaključano' : 'Locked')}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2"><span className="text-xs font-bold text-amber-400 group-hover:underline">{lang === 'bs' ? 'Navigacija' : 'Navigate'}</span><Route size={18} className="text-amber-400 group-hover:translate-x-1 transition-all" /></div>
                      </button>
                    );
                  })
                ) : activeModalTab === 'poi' ? (
                  ROUTE_POI_PRESETS.map((poi, idx) => (
                    <button key={idx} onClick={() => { handleStartNavigation(poi.name[lang as 'bs' | 'en'] ?? poi.name.en, poi.lat, poi.lon); setIsPresetModalOpen(false); }} className="w-full p-3.5 bg-white/5 hover:bg-blue-600/20 hover:border-blue-500/50 border border-white/5 rounded-2xl transition-all flex items-center justify-between group text-left">
                      <div className="flex items-center gap-3.5">
                        <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl group-hover:bg-blue-500 group-hover:text-white transition-all"><Landmark size={20} /></div>
                        <div>
                          <h4 className="font-extrabold text-sm text-white group-hover:text-blue-300 transition-colors">{poi.name[lang as 'bs' | 'en'] ?? poi.name.en}</h4>
                          <span className="text-[10px] uppercase font-bold tracking-wider text-blue-400/80">{poi.category}</span>
                        </div>
                      </div>
                      <Route size={18} className="text-blue-400 group-hover:translate-x-1 transition-all" />
                    </button>
                  ))
                ) : (
                  TUZLA_HOTELS.map((hotel, idx) => (
                    <button key={idx} onClick={() => { handleStartNavigation(hotel.name, hotel.latitude, hotel.longitude); setIsPresetModalOpen(false); }} className="w-full p-3.5 bg-white/5 hover:bg-blue-600/20 hover:border-blue-500/50 border border-white/5 rounded-2xl transition-all flex items-center justify-between group text-left">
                      <div className="flex items-center gap-3.5">
                        <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl group-hover:bg-blue-500 group-hover:text-white transition-all"><HotelIcon size={20} /></div>
                        <div>
                          <h4 className="font-extrabold text-sm text-white group-hover:text-blue-300 transition-colors">{hotel.name}</h4>
                          <span className="text-[10px] uppercase font-bold tracking-wider text-blue-400/80">{hotel.rating} ★ • {hotel.priceRange}</span>
                        </div>
                      </div>
                      <Route size={18} className="text-blue-400 group-hover:translate-x-1 transition-all" />
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <NavigationHud
        isNavigating={isNavigating}
        selectedNavTarget={selectedNavTarget}
        lang={lang}
        routeDistance={routeDistance}
        routeTime={routeTime}
        isRouteLoading={isRouteLoading}
        onEndNavigation={handleEndNavigation}
        targetColor={currentNavTargetColor}
        isArTrailActive={showARGuide}
        onActivateArTrail={() => setShowARGuide(true)}
      />
      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        lang={lang}
        unlockedRewards={unlockedRewards}
        onRewardFound={onRewardFound}
        onAuthRequired={onAuthRequired}
      />

      {/* Direct Video Overlay in Map View */}
      <AnimatePresence>
        {playingQuestVideo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[7000] bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-0 sm:p-6"
          >
            {(() => {
              const isVertical = playingQuestVideo.url.includes('MesaSelimovic');
              return (
                <div className={`w-full bg-black border-0 sm:border border-white/15 overflow-hidden shadow-2xl flex flex-col h-full sm:h-auto ${
                  isVertical
                    ? 'sm:max-w-[420px] sm:max-h-[92vh] rounded-none sm:rounded-[2.5rem]'
                    : 'sm:max-w-2xl rounded-none sm:rounded-[2.5rem]'
                }`}>
                  <div className="p-3.5 sm:p-4 flex items-center justify-between border-b border-white/10 bg-white/5 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center border border-amber-400/30">
                        <Play className="w-4 h-4 fill-amber-400" />
                      </div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider block">
                          {lang === 'bs' ? 'Cinematic Video' : 'Cinematic Video'}
                        </span>
                        <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-tight truncate max-w-[200px] sm:max-w-xs">
                          {playingQuestVideo.title}
                        </h3>
                      </div>
                    </div>

                    <button
                      onClick={() => setPlayingQuestVideo(null)}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                      aria-label="Close"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className={`relative w-full bg-black flex items-center justify-center overflow-hidden ${
                    isVertical
                      ? 'flex-1 sm:flex-none sm:aspect-[9/16] sm:max-h-[75vh]'
                      : 'flex-1 sm:flex-none aspect-video sm:max-h-[60vh]'
                  }`}>
                    <video
                      src={playingQuestVideo.url}
                      autoPlay
                      controls
                      playsInline
                      preload="auto"
                      className={`w-full h-full ${isVertical ? 'object-cover sm:object-contain' : 'object-contain'}`}
                    />
                  </div>

                  <div className="p-3.5 sm:p-4 border-t border-white/10 bg-white/5 flex items-center justify-between shrink-0">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-400 truncate max-w-[170px] sm:max-w-none">
                      {lang === 'bs' ? 'Tuzla Tour Video Vodič' : 'Tuzla Tour Video Guide'}
                    </span>
                    <button
                      onClick={() => setPlayingQuestVideo(null)}
                      className="px-5 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-black text-xs uppercase tracking-wider hover:scale-105 active:scale-95 transition-all"
                    >
                      {lang === 'bs' ? 'Zatvori' : 'Close'}
                    </button>
                  </div>
                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Direct Pannellum 270 Panorama Overlay in Map View */}
      <AnimatePresence>
        {playingQuestPanorama && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[7000] bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-3 sm:p-6"
          >
            <div className="w-full max-w-4xl h-[82vh] max-h-[750px] bg-black border border-purple-500/40 rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col">
              <div className="p-4 sm:p-5 flex items-center justify-between border-b border-white/10 bg-white/5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center border border-purple-400/40 text-lg">
                    🌐
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-purple-400 tracking-wider block">
                      {lang === 'bs' ? 'Pannellum 270° Panoramski Prikaz' : 'Pannellum 270° Panoramic View'}
                    </span>
                    <h3 className="text-base font-black text-white uppercase tracking-tight">
                      {playingQuestPanorama.title}
                    </h3>
                  </div>
                </div>

                <button
                  onClick={() => setPlayingQuestPanorama(null)}
                  className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative w-full flex-1 bg-black">
                <iframe
                  title="Pannellum 270 Panorama"
                  src={`/assets/Gallery/QuestQRLocations/Tvrko%20pannellum/pannellum/pannellum.htm?panorama=${encodeURIComponent(playingQuestPanorama.url)}&autoLoad=true&haov=${playingQuestPanorama.haov || 270}&title=${encodeURIComponent(playingQuestPanorama.title)}`}
                  className="w-full h-full border-0"
                  allowFullScreen
                />
              </div>

              <div className="p-3.5 border-t border-white/10 bg-white/5 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-2">
                  <Compass className="w-4 h-4 text-purple-400" />
                  {lang === 'bs' ? 'Prevuci prstom ili mišem za rotaciju 270° panorame' : 'Drag or swipe to explore 270° panorama'}
                </span>
                <button
                  onClick={() => setPlayingQuestPanorama(null)}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-black text-xs uppercase tracking-wider hover:scale-105 active:scale-95 transition-all shadow-lg shadow-purple-500/20"
                >
                  {lang === 'bs' ? 'Zatvori Panoramu' : 'Close Panorama'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MapQuestView;

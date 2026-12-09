import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, History, Pause, Play, RotateCcw, Settings, Zap} from 'lucide-react';
import {AlarmModal} from './components/AlarmModal';
import {AlarmRingingModal} from './components/AlarmRingingModal';
import {EggplantTimerRing} from './components/EggplantTimerRing';
import {HistoryView} from './components/HistoryView';
import {SettingsModal} from './components/SettingsModal';
import {useAlarm} from './hooks/useAlarm';
import {SET_DURATION_MS, useKintoreTimer} from './hooks/useKintoreTimer';
import {useWakeLock} from './hooks/useWakeLock';
import {
  APP_ICON_PATH,
  DEFAULT_SETTINGS,
  PRESET_BACKGROUNDS,
  type AppSettings,
} from './types/settings';
import {
  getLocalDateKey,
  incrementHistoryForDate,
  loadHistoryMap,
  loadLastHistoryScale,
  saveLastHistoryScale,
  setRecordForDate,
  type DailyHistoryMap,
  type HistoryScale,
} from './utils/historyStorage';

type AppScreen = 'timer' | 'history' | 'alarm' | 'settings';

const SETTINGS_STORAGE_KEY = 'ii_kintore_nasu_timer_settings_v1';
const LEGACY_SETTINGS_STORAGE_KEY = 'ii_kintore_timer_settings_v1';

function loadSavedSettings(): AppSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [screen, setScreen] = useState<AppScreen>('timer');
  const [historyMap, setHistoryMap] = useState<DailyHistoryMap>(() => loadHistoryMap());
  const historyMapRef = useRef<DailyHistoryMap>(historyMap);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey(new Date()));
  const [historyScale, setHistoryScale] = useState<HistoryScale>(() => loadLastHistoryScale());

  useEffect(() => {
    historyMapRef.current = historyMap;
  }, [historyMap]);

  useEffect(() => {
    const syncTodayKey = () => {
      const current = getLocalDateKey(new Date());
      setTodayKey((prev) => (prev === current ? prev : current));
    };

    syncTodayKey();

    const intervalId = window.setInterval(syncTodayKey, 1000);
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        syncTodayKey();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', syncTodayKey);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', syncTodayKey);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      try {
        localStorage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify({...settings, customBackgroundDataUrl: null, backgroundPreset: 'gradient'}),
        );
      } catch {
        // Ignore storage error
      }
    }
  }, [settings]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({...prev, ...partial}));
  }, []);

  const handleSetComplete = useCallback(() => {
    const completionDateKey = getLocalDateKey(new Date());
    setTodayKey((prev) => (prev === completionDateKey ? prev : completionDateKey));
    const nextMap = incrementHistoryForDate(completionDateKey, historyMapRef.current);
    historyMapRef.current = nextMap;
    setHistoryMap(nextMap);
  }, []);

  const handleChangeScale = useCallback((nextScale: HistoryScale) => {
    setHistoryScale(nextScale);
    saveLastHistoryScale(nextScale);
  }, []);

  const handleUpdateRecord = useCallback(
    (dateKey: string, sets: number, weight: number | null) => {
      const nextMap = setRecordForDate(dateKey, sets, weight, historyMapRef.current);
      historyMapRef.current = nextMap;
      setHistoryMap(nextMap);
    },
    [],
  );

  const alarm = useAlarm();

  const timer = useKintoreTimer({
    soundEnabled: settings.soundEnabled,
    onSetComplete: handleSetComplete,
  });

  useWakeLock(
    timer.status === 'running' ||
      screen === 'alarm' ||
      alarm.status === 'armed' ||
      alarm.status === 'ringing',
  );

  const completedSets = historyMap[todayKey]?.sets ?? 0;

  const activeBackgroundUrl = useMemo(() => {
    if (settings.backgroundPreset === 'custom' && settings.customBackgroundDataUrl) {
      return settings.customBackgroundDataUrl;
    }
    const preset = PRESET_BACKGROUNDS.find((item) => item.id === settings.backgroundPreset);
    return preset?.imagePath ?? null;
  }, [settings.backgroundPreset, settings.customBackgroundDataUrl]);

  const primaryActionLabel =
    timer.status === 'idle' ? '開始' : timer.status === 'running' ? '停止' : '再開';

  const isResetDisabled =
    timer.status === 'idle' && timer.remainingMs === SET_DURATION_MS;

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#15081F] text-[#FAF5FF] flex flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]">
      {/* Eggplant Atmospheric Gradient Base */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(74,124,89,0.22),transparent_42%),radial-gradient(circle_at_85%_82%,rgba(245,158,11,0.14),transparent_46%),linear-gradient(160deg,#230D36_0%,#14071E_55%,#0C0412_100%)]"
        aria-hidden="true"
      />

      {/* User-Configured Background Photo */}
      {activeBackgroundUrl && (
        <img
          src={activeBackgroundUrl}
          alt="タイマー背景写真"
          referrerPolicy="no-referrer"
          className="pointer-events-none fixed inset-0 w-full h-full object-cover"
        />
      )}

      {/* Contrast Scrim Over Background */}
      <div
        className="pointer-events-none fixed inset-0 transition-opacity duration-200"
        style={{
          backgroundColor: `rgba(17, 6, 26, ${activeBackgroundUrl ? settings.overlayOpacity : 0.2})`,
        }}
        aria-hidden="true"
      />

      {/* Top Title Row: Back Arrow on Sub-screens or Icon+Title on Timer, Action Icons on Right */}
      <header className="relative z-20 w-full pt-[env(safe-area-inset-top)] px-4 sm:px-8 border-b border-white/10 bg-[#15081F]/55 backdrop-blur-md">
        <div className="h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {screen !== 'timer' ? (
              <button
                type="button"
                onClick={() => setScreen('timer')}
                aria-label="タイマーに戻る"
                className="min-h-[44px] px-3 -ml-2 inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-[#E9D5FF] hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <ArrowLeft className="w-5 h-5" />
                <span>タイマー</span>
              </button>
            ) : (
              <>
                <img
                  src={APP_ICON_PATH}
                  alt="ii-KinToreNasuTimer アプリアイコン"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-white/20 shadow-sm shrink-0"
                />
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#FAF5FF] whitespace-nowrap shrink-0">
                  ii-KinToreNasuTimer
                </h1>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setScreen((prev) => (prev === 'alarm' ? 'timer' : 'alarm'))}
              aria-label={screen === 'alarm' ? 'タイマーに戻る' : 'アラーム設定を開く'}
              aria-pressed={screen === 'alarm'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                screen === 'alarm'
                  ? 'bg-white/15 text-[#FDE68A]'
                  : 'text-[#E9D5FF] hover:text-white hover:bg-white/10'
              }`}
            >
              <Zap className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setScreen((prev) => (prev === 'history' ? 'timer' : 'history'))}
              aria-label={screen === 'history' ? 'タイマーに戻る' : '履歴を見る'}
              aria-pressed={screen === 'history'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                screen === 'history'
                  ? 'bg-white/15 text-[#FDE68A]'
                  : 'text-[#E9D5FF] hover:text-white hover:bg-white/10'
              }`}
            >
              <History className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setScreen((prev) => (prev === 'settings' ? 'timer' : 'settings'))}
              aria-label={screen === 'settings' ? 'タイマーに戻る' : '設定を開く'}
              aria-pressed={screen === 'settings'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                screen === 'settings'
                  ? 'bg-white/15 text-[#FDE68A]'
                  : 'text-[#E9D5FF] hover:text-white hover:bg-white/10'
              }`}
            >
              <Settings className="w-6 h-6" />
            </button>
          </div>
        </div>
      </header>

      {screen === 'history' ? (
        <HistoryView
          historyMap={historyMap}
          scale={historyScale}
          todayKey={todayKey}
          onChangeScale={handleChangeScale}
          onUpdateRecord={handleUpdateRecord}
        />
      ) : screen === 'alarm' ? (
        <AlarmModal
          status={alarm.status}
          hour={alarm.hour}
          minute={alarm.minute}
          onChangeTime={alarm.updateTime}
          onToggleStartStop={alarm.toggleStartStop}
        />
      ) : screen === 'settings' ? (
        <SettingsModal
          settings={settings}
          onUpdateSettings={updateSettings}
        />
      ) : (
        /* Main Timer Stage */
        <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-5 sm:py-8 flex flex-col justify-between">
          {/* Top-Left Completed Sets Counter */}
          <div className="self-start">
            <div className="inline-flex flex-col px-4 py-2.5 rounded-2xl bg-[#1A0B26]/65 backdrop-blur-sm border border-white/12">
              <span className="text-xs font-medium text-[#D8B4FE] tracking-wide">
                完了セット
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span
                  className="font-display text-4xl sm:text-5xl font-extrabold tabular-nums text-[#FAF5FF] leading-none"
                  aria-label={`完了セット数 ${completedSets}`}
                >
                  {completedSets}
                </span>
                <span className="text-sm font-medium text-white/70">セット</span>
              </div>
            </div>
          </div>

          {/* Center Circular Countdown Timer + Controls Below */}
          <div className="flex-1 flex flex-col items-center justify-center py-4 gap-8 sm:gap-10">
            <EggplantTimerRing
              displaySeconds={timer.displaySeconds}
              progress={timer.progress}
              isRedPhase={timer.isRedPhase}
              status={timer.status}
              vibePulseKey={timer.vibePulseKey}
            />

            <div className="w-full max-w-sm flex flex-col items-center gap-4">
              {/* Action Buttons Below Timer */}
              <div className="w-full flex items-center justify-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={timer.toggleStartPauseResume}
                  className={`flex-1 max-w-[200px] min-h-[54px] px-6 py-3 rounded-2xl inline-flex items-center justify-center gap-2.5 text-base font-bold whitespace-nowrap shrink-0 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    timer.status === 'running'
                      ? 'bg-[#3B1B54] hover:bg-[#4B236A] text-white border border-white/25 shadow-lg shadow-black/35'
                      : 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#180A24] shadow-lg shadow-[#F59E0B]/25'
                  }`}
                >
                  {timer.status === 'running' ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current" />
                  )}
                  <span>{primaryActionLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={timer.reset}
                  disabled={isResetDisabled}
                  className="min-h-[54px] px-5 py-3 rounded-2xl inline-flex items-center justify-center gap-2 text-sm font-semibold whitespace-nowrap shrink-0 bg-[#230E34]/80 hover:bg-[#32154A] text-white/90 border border-white/15 active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>リセット</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quiet Bottom Spacer for vertical balance */}
          <div className="h-2 sm:h-4" aria-hidden="true" />
        </main>
      )}

      <AlarmRingingModal
        isOpen={alarm.status === 'ringing'}
        hour={alarm.hour}
        minute={alarm.minute}
        onStop={alarm.stopAlarm}
      />
    </div>
  );
}

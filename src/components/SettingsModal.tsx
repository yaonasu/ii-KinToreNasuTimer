import React, {useRef, useState} from 'react';
import {ImagePlus, RotateCcw, Smartphone, Volume2} from 'lucide-react';
import {
  PRESET_BACKGROUNDS,
  type AppSettings,
  type BackgroundPresetId,
} from '../types/settings';
import {compressImageToDataUrl, playVibeTone, triggerVibrate, unlockAudioContext, VIBE_DURATION_MS} from '../utils/feedback';

interface SettingsModalProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  const handleSelectPreset = (presetId: Exclude<BackgroundPresetId, 'custom'>) => {
    setUploadError(null);
    onUpdateSettings({backgroundPreset: presetId});
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('画像ファイルを選択してください。');
      return;
    }

    setUploadError(null);
    setIsProcessingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1600, 0.84);
      onUpdateSettings({
        backgroundPreset: 'custom',
        customBackgroundDataUrl: dataUrl,
      });
    } catch {
      setUploadError('写真の読み込みに失敗しました。別の画像でお試しください。');
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleClearCustomPhoto = () => {
    setUploadError(null);
    onUpdateSettings({
      backgroundPreset: 'gradient',
      customBackgroundDataUrl: null,
    });
  };

  const handleTestVibe = () => {
    unlockAudioContext();
    triggerVibrate(VIBE_DURATION_MS, 'test');
    if (settings.soundEnabled) {
      playVibeTone(VIBE_DURATION_MS, false);
    }
  };

  return (
    <div className="relative z-10 flex-1 w-full max-w-2xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
      <section
        className="rounded-3xl bg-[#1A0B26]/80 backdrop-blur-md border border-white/12 p-5 sm:p-6 space-y-8"
        aria-labelledby="settings-screen-title"
      >
        <h2 id="settings-screen-title" className="text-base sm:text-lg font-bold text-[#FAF5FF]">
          設定
        </h2>

        <div className="space-y-8">
          {/* Background Photo Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-bold text-[#E9D5FF]">背景写真</h3>
              {settings.customBackgroundDataUrl && (
                <button
                  type="button"
                  onClick={handleClearCustomPhoto}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-white/70 hover:text-white min-h-[36px] px-2 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  写真をクリア
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              {PRESET_BACKGROUNDS.map((preset) => {
                const isSelected = settings.backgroundPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`group relative overflow-hidden rounded-2xl border text-left transition-all min-h-[84px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                      isSelected
                        ? 'border-[#F59E0B] ring-2 ring-[#F59E0B]/40'
                        : 'border-white/15 hover:border-white/35'
                    }`}
                  >
                    {preset.imagePath ? (
                      <img
                        src={preset.imagePath}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className="absolute inset-0 bg-gradient-to-br from-[#3B155F] via-[#1C0B2B] to-[#12071B]"
                        aria-hidden="true"
                      />
                    )}
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
                      aria-hidden="true"
                    />
                    <span className="relative z-10 flex items-end h-full p-2.5 text-xs font-semibold text-white">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom Photo Upload */}
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isProcessingImage}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#4C1D95] hover:bg-[#5B21B6] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <ImagePlus className="w-4 h-4" />
                {isProcessingImage ? '読み込み中...' : '端末から写真を選ぶ'}
              </button>

              {settings.customBackgroundDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({backgroundPreset: 'custom'})}
                  className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    settings.backgroundPreset === 'custom'
                      ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#FDE68A]'
                      : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                  }`}
                >
                  <img
                    src={settings.customBackgroundDataUrl}
                    alt="選択中の背景写真"
                    className="w-6 h-6 rounded object-cover"
                  />
                  選択した写真を使う
                </button>
              )}
            </div>

            {uploadError && (
              <p className="text-xs text-[#FCA5A5]" role="alert">
                {uploadError}
              </p>
            )}

            {/* Overlay Darkness Slider */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs text-white/75">
                <label htmlFor="overlay-opacity-range">背景の暗さ（タイマーの見やすさ調整）</label>
                <span className="tabular-nums font-semibold">
                  {Math.round(settings.overlayOpacity * 100)}%
                </span>
              </div>
              <input
                id="overlay-opacity-range"
                type="range"
                min={0.2}
                max={0.85}
                step={0.05}
                value={settings.overlayOpacity}
                onChange={(e) => onUpdateSettings({overlayOpacity: Number(e.target.value)})}
                className="w-full accent-[#F59E0B] cursor-pointer h-2 bg-white/15 rounded-lg"
              />
            </div>
          </section>

          <hr className="border-white/10" />

          {/* Vibration & Audio Feedback */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-bold text-[#E9D5FF]">バイブレーション（200ms / 完了時 600ms）</h3>
              <button
                type="button"
                onClick={handleTestVibe}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <Smartphone className="w-3.5 h-3.5" />
                テスト振動
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs leading-relaxed text-white/70">
                1セット60秒のうち、残り 47秒・46秒・45秒・15秒・5秒・4秒・3秒・2秒・1秒 で 200ms、0秒（セット完了時）で 600ms 振動します。
              </p>
              <p className="text-xs leading-relaxed text-white/65">
                ※ iPhoneなど、バイブレーション非対応端末では振動しません。
              </p>
            </div>

            <label className="flex items-center justify-between gap-4 min-h-[48px] px-4 py-3 rounded-2xl bg-white/5 border border-white/10 cursor-pointer">
              <span className="flex items-center gap-2.5 text-sm font-medium text-white">
                <Volume2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
                バイブ時に通知音も鳴らす
              </span>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => onUpdateSettings({soundEnabled: e.target.checked})}
                className="w-5 h-5 accent-[#F59E0B] rounded cursor-pointer"
              />
            </label>
          </section>
        </div>

        <footer className="pt-4 border-t border-white/10 text-center text-xs leading-relaxed text-white/50">
          <p>ii-KinToreNasuTimer v{__APP_VERSION__}</p>
          <p>© 八百茄子</p>
        </footer>
      </section>
    </div>
  );
};

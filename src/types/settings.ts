export type BackgroundPresetId = 'gradient' | 'nasu-night' | 'aubergine-gym' | 'custom';

export interface AppSettings {
  backgroundPreset: BackgroundPresetId;
  customBackgroundDataUrl: string | null;
  overlayOpacity: number; // 0.2 to 0.85
  soundEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  backgroundPreset: 'gradient',
  customBackgroundDataUrl: null,
  overlayOpacity: 0.56,
  soundEnabled: false,
};

export const APP_ICON_PATH = './assets/images/app-icon.png';

export const PRESET_BACKGROUNDS: Array<{
  id: Exclude<BackgroundPresetId, 'custom'>;
  label: string;
  imagePath: string | null;
}> = [
  {
    id: 'gradient',
    label: '茄子グラデ',
    imagePath: null,
  },
  {
    id: 'nasu-night',
    label: '茄子ナイト',
    imagePath: './assets/images/bg-nasu-night.jpg',
  },
  {
    id: 'aubergine-gym',
    label: '茄子ジム',
    imagePath: './assets/images/bg-aubergine-gym.jpg',
  },
];

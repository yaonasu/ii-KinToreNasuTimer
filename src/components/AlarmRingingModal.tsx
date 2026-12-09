import React from 'react';
import {APP_ICON_PATH} from '../types/settings';

interface AlarmRingingModalProps {
  isOpen: boolean;
  hour: number;
  minute: number;
  onStop: () => void;
}

export const AlarmRingingModal: React.FC<AlarmRingingModalProps> = ({
  isOpen,
  hour,
  minute,
  onStop,
}) => {
  if (!isOpen) return null;

  const formattedTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-6"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alarm-ringing-title"
    >
      <div className="w-full max-w-sm rounded-3xl bg-[#1D0F2B] border border-white/15 text-[#F8F5FA] shadow-2xl p-6 space-y-6">
        <div className="flex items-center justify-center gap-3">
          <img
            src={APP_ICON_PATH}
            alt="ii-KinToreNasuTimer アイコン"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-white/15 shrink-0"
          />
          <h2 id="alarm-ringing-title" className="text-lg font-bold tracking-tight">
            アラーム
          </h2>
        </div>

        <div className="py-2 text-center">
          <span className="font-display text-5xl font-extrabold tracking-tight text-[#FAF5FF] tabular-nums">
            {formattedTime}
          </span>
        </div>

        <button
          type="button"
          onClick={onStop}
          className="w-full min-h-[54px] px-6 py-3 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-base font-bold whitespace-nowrap shadow-lg shadow-[#DC2626]/25 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          停止
        </button>
      </div>
    </div>
  );
};

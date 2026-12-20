import React from 'react';
import { Heart } from 'lucide-react';
import { FROM_PREFIX, HUG_PHRASES } from '../i18n';
import { LanguageCode } from '../types';

interface HugOverlayProps {
  visible: boolean;
  senderName: string;
  targetLang: LanguageCode;
}

export const HugOverlay: React.FC<HugOverlayProps> = ({
  visible,
  senderName,
  targetLang,
}) => {
  if (!visible) return null;

  const phrase = HUG_PHRASES[targetLang] || HUG_PHRASES.en;
  const fromWord = FROM_PREFIX[targetLang] || FROM_PREFIX.en;

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center p-6 bg-black/20"
      aria-live="polite"
    >
      <div className="animate-hug-bloom bg-white border border-rose-200 rounded-3xl px-8 py-7 max-w-sm w-full text-center shadow-xl">
        <div className="mx-auto w-20 h-20 rounded-full bg-rose-50 flex items-center justify-center mb-4">
          <Heart className="w-12 h-12 text-rose-600 fill-rose-600" />
        </div>
        <p className="font-serif-warm text-2xl font-semibold text-[#18181B] leading-snug">
          {phrase}
        </p>
        <p className="mt-2 text-sm font-medium text-rose-700">
          {fromWord} {senderName}
        </p>
      </div>
    </div>
  );
};

import React from 'react';
import { MessageCircle, Star, Video } from 'lucide-react';
import { TEST_MARY } from '../utils/testMode';
import { AvatarView, LevelMarker } from './AvatarView';

interface TestMaryCardProps {
  actionLabel?: string;
  onStartChat: () => void;
}

export const TestMaryCard: React.FC<TestMaryCardProps> = ({
  actionLabel = 'Chat with Test Mary',
  onStartChat,
}) => {
  return (
    <div
      data-testid="test-mary-card"
      className="bg-white border border-[#E5E0D8] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <AvatarView
          name={TEST_MARY.name}
          avatarId={TEST_MARY.avatarId}
          profilePicture={TEST_MARY.profilePicture}
          level={TEST_MARY.level}
          size="lg"
          showPhoto={true}
        />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#18181B] truncate">{TEST_MARY.name}</h3>
            <span className="text-xs font-semibold text-emerald-700">Online · Test Mode</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
            <LevelMarker level={TEST_MARY.level} />
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#18181B] tabular-nums">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              {TEST_MARY.totalStars.toLocaleString()} stars
            </span>
          </div>
          <p className="text-xs text-[#52525B]">
            Ready for testing when no real users are online.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="btn-one-tap-call"
          onClick={onStartChat}
          className="min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Video className="w-4 h-4" />
          <span>1-Tap Video Call</span>
        </button>

        <button
          type="button"
          onClick={onStartChat}
          className="min-h-[44px] px-4 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4" />
          <span>{actionLabel}</span>
        </button>
      </div>
    </div>
  );
};

import React from 'react';
import { Crown, ShieldCheck, Star } from 'lucide-react';
import { AvatarId, LevelName } from '../types';

export const AVATAR_OPTIONS: { id: AvatarId; label: string; bg: string; fg: string }[] = [
  { id: 'sun', label: 'Warm Sun', bg: '#FEF3C7', fg: '#B45309' },
  { id: 'leaf', label: 'Olive Leaf', bg: '#DCFCE7', fg: '#15803D' },
  { id: 'dove', label: 'Peace Dove', bg: '#E0F2FE', fg: '#0369A1' },
  { id: 'wave', label: 'Calm Wave', bg: '#CCFBF1', fg: '#0F766E' },
  { id: 'star', label: 'North Star', bg: '#EDE9FE', fg: '#6D28D9' },
  { id: 'lantern', label: 'Night Lantern', bg: '#FFE4E6', fg: '#BE123C' },
];

function renderAvatarSvg(avatarId: AvatarId, fg: string) {
  switch (avatarId) {
    case 'sun':
      return (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" fill={fg} fillOpacity="0.2" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" fill={fg} fillOpacity="0.18" />
          <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </svg>
      );
    case 'dove':
      return (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 7h.01" />
          <path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20" fill={fg} fillOpacity="0.15" />
          <path d="m20 7 2 .5-2 .5" />
          <path d="M10 18v3" />
          <path d="M14 17.75V21" />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round">
          <path d="M2 10c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3.5-1.5 5 0" />
          <path d="M2 15c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3.5-1.5 5 0" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill={fg} fillOpacity="0.2" stroke={fg} strokeWidth="2" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    case 'lantern':
    default:
      return (
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill="none" stroke={fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 4h6" />
          <rect x="7" y="7" width="10" height="11" rx="3" fill={fg} fillOpacity="0.18" />
          <path d="M12 11v3" />
          <path d="M9 21h6" />
        </svg>
      );
  }
}

interface AvatarViewProps {
  name: string;
  avatarId?: AvatarId;
  profilePicture?: string;
  level?: LevelName | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showPhoto?: boolean;
}

export const AvatarView: React.FC<AvatarViewProps> = ({
  name,
  avatarId = 'sun',
  profilePicture = '',
  level = 'New SOMEONE',
  size = 'md',
  showPhoto = true,
}) => {
  const [imgLoaded, setImgLoaded] = React.useState(false);
  const [imgError, setImgError] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement | null>(null);

  React.useEffect(() => {
    setImgError(false);
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [profilePicture, showPhoto]);

  const option = AVATAR_OPTIONS.find((a) => a.id === avatarId) || AVATAR_OPTIONS[0];
  const isSuper = level === 'Super SOMEONE' || level === 'Guardian';
  const isGuardian = level === 'Guardian';

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'md'
      ? 'w-11 h-11'
      : size === 'lg'
      ? 'w-16 h-16'
      : 'w-24 h-24';

  const ringClass = isSuper
    ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-[#FAF9F7]'
    : 'border border-[#E5E0D8]';

  const shouldShowPhoto = showPhoto && Boolean(profilePicture) && !imgError;

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center">
      <div
        data-testid="avatar-container"
        className={`relative ${sizeClass} ${ringClass} rounded-full overflow-hidden flex items-center justify-center`}
        style={{ backgroundColor: option.bg }}
      >
        {/* Always render Avatar immediately so circle is never blank while loading or on error */}
        <span
          aria-hidden={shouldShowPhoto && imgLoaded ? true : undefined}
          className="flex items-center justify-center w-full h-full"
        >
          {renderAvatarSvg(avatarId, option.fg)}
        </span>

        {shouldShowPhoto && (
          <img
            ref={imgRef}
            src={profilePicture}
            alt={name}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              setImgError(true);
              setImgLoaded(false);
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-150 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>

      {isSuper && (
        <span
          title={isGuardian ? 'Guardian' : 'Super SOMEONE'}
          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-sm"
        >
          {isGuardian ? <ShieldCheck className="w-3 h-3" /> : <Crown className="w-3 h-3" />}
        </span>
      )}
    </div>
  );
};

export const LevelMarker: React.FC<{ level: LevelName | string; stars?: number }> = ({
  level,
  stars,
}) => {
  const isSuper = level === 'Super SOMEONE';
  const isGuardian = level === 'Guardian';
  const isTrusted = level === 'Trusted SOMEONE';

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium ${
        isSuper || isGuardian
          ? 'text-amber-700'
          : isTrusted
          ? 'text-[#0F5C5B]'
          : 'text-[#52525B]'
      }`}
    >
      {isSuper && <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
      {isGuardian && <ShieldCheck className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
      {!isSuper && !isGuardian && <Star className="w-3 h-3 shrink-0" />}
      <span>{level}</span>
      {typeof stars === 'number' && (
        <span className="tabular-nums text-[#71717A]">· {stars}</span>
      )}
    </span>
  );
};

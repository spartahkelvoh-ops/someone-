import React, { useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Camera, Crown, Heart, Image as ImageIcon, ShieldCheck, Sparkles, Star, Trash2, UserCheck } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { formatStr, t } from '../i18n';
import { AvatarId, UserPrivate, UserPublic } from '../types';
import { getNextLevelProgress, LEVEL_MILESTONES } from '../utils/levels';
import { processAndValidateProfileImage } from '../utils/safety';
import { AVATAR_OPTIONS, AvatarView, LevelMarker } from './AvatarView';

interface ProfileViewProps {
  profile: UserPublic;
  privateInfo: UserPrivate | null;
  onUpdated: () => void;
  onLocalUpdate?: (updates: Partial<UserPublic>) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  privateInfo,
  onUpdated,
  onLocalUpdate,
}) => {
  const copy = t(profile.language);
  const progress = getNextLevelProgress(profile.totalStars);
  const isSuper = profile.totalStars >= 3500;

  const [displayName, setDisplayName] = useState(profile.name);
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarId>(profile.avatarId);
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.profilePicture || '');
  const [showPhotoSheet, setShowPhotoSheet] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [photoInfo, setPhotoInfo] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Super SOMEONE Reward Account
  const [rewardType, setRewardType] = useState<'data' | 'money'>(
    privateInfo?.rewardType === 'money' ? 'money' : 'data'
  );
  const [rewardDestination, setRewardDestination] = useState(
    privateInfo?.rewardDestination || ''
  );
  const [rewardNetwork, setRewardNetwork] = useState(
    privateInfo?.rewardNetwork || ''
  );
  const [rewardSavedMsg, setRewardSavedMsg] = useState('');

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setPhotoInfo('');
    const result = await processAndValidateProfileImage(file);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }

    setPhotoDataUrl(result.dataUrl);
    setShowPhotoSheet(false);
    setPhotoInfo(`Compressed to ${result.sizeKb} KB (max 200 KB) for low data.`);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (!cleanName || cleanName.length > 60) {
      setErrorMsg('Please enter a name between 1 and 60 characters.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    if (!auth.currentUser) {
      onLocalUpdate?.({
        name: cleanName,
        avatarId: selectedAvatar,
        profilePicture: photoDataUrl,
      });
      setPhotoInfo('Profile saved for this Test Mode session.');
      setSaving(false);
      onUpdated();
      return;
    }

    const path = `users/${profile.uid}`;
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        name: cleanName,
        avatarId: selectedAvatar,
        profilePicture: photoDataUrl,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPhotoInfo('Profile saved.');
      onUpdated();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRewardAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuper) return;
    if (!rewardDestination.trim()) {
      setErrorMsg('Enter your mobile number or payout destination.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setRewardSavedMsg('');
    if (!auth.currentUser) {
      setRewardSavedMsg('Reward Account preview saved in Test Mode.');
      setSaving(false);
      onUpdated();
      return;
    }
    try {
      await updateDoc(doc(db, 'users_private', profile.uid), {
        rewardType,
        rewardDestination: rewardDestination.trim().slice(0, 80),
        rewardNetwork: rewardNetwork.trim().slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', profile.uid), {
        hasRewardAccount: true,
        updatedAt: serverTimestamp(),
      });
      setRewardSavedMsg('Reward Account saved securely.');
      onUpdated();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_private/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Profile Card */}
      <section
        className={`rounded-2xl p-6 border ${
          isSuper
            ? 'bg-gradient-to-br from-amber-50/90 via-white to-amber-50/40 border-amber-300'
            : 'bg-white border-[#E5E0D8]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="flex flex-col items-center sm:items-start gap-2">
            <button
              type="button"
              onClick={() => setShowPhotoSheet((prev) => !prev)}
              aria-label="Change profile photo or avatar"
              className="group relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C5B]"
            >
              <AvatarView
                name={displayName || profile.name}
                avatarId={selectedAvatar}
                profilePicture={photoDataUrl}
                level={profile.level}
                size="xl"
              />
              <span className="mt-2 block text-xs font-semibold text-[#0F5C5B] underline-offset-2 group-hover:underline">
                Tap circle to edit photo
              </span>
            </button>
          </div>

          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-[#18181B] flex items-center gap-2">
                  <span>{profile.name}</span>
                  {isSuper && <Crown className="w-5 h-5 text-amber-500" />}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <LevelMarker level={profile.level} />
                  {profile.totalStars >= 500 && (
                    <span className="text-xs font-medium text-[#0F5C5B]">
                      · Fast Priority Match
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Stars & Hugs Metrics */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-xs text-[#52525B]">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  <span>{copy.starsLabel}</span>
                </div>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#18181B]">
                  {profile.totalStars.toLocaleString()}
                </p>
              </div>
              <div className="bg-[#FAF9F7] border border-[#E5E0D8] rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-xs text-[#52525B]">
                  <Heart className="w-3.5 h-3.5 text-rose-600 fill-rose-600" />
                  <span>{copy.hugsLabel}</span>
                </div>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#18181B]">
                  {profile.totalHugs.toLocaleString()}
                </p>
              </div>
            </div>

            {/* Progress Bar to Next Level */}
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-medium text-[#18181B]">
                {progress.isMax
                  ? formatStr(copy.maxLevelReached, { current: progress.current })
                  : formatStr(copy.levelProgress, {
                      current: progress.current,
                      target: progress.target,
                      next: progress.nextLevel,
                    })}
              </p>
              <div className="w-full h-2.5 bg-[#E5E0D8] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isSuper ? 'bg-amber-500' : 'bg-[#0F5C5B]'
                  }`}
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Photo Options Drawer */}
        {showPhotoSheet && (
          <div className="mt-5 pt-5 border-t border-[#E5E0D8] space-y-4">
            <p className="text-sm font-semibold text-[#18181B]">{copy.profilePhotoTitle}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] hover:bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4 text-[#0F5C5B]" />
                <span>{copy.takePhoto}</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] hover:bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center justify-center gap-2"
              >
                <ImageIcon className="w-4 h-4 text-[#0F5C5B]" />
                <span>{copy.chooseGallery}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAvatarPicker((prev) => !prev)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] hover:bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-[#0F5C5B]" />
                <span>{copy.chooseAvatar}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhotoDataUrl('');
                  setPhotoInfo('Photo removed. Showing your chosen Avatar.');
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>{copy.removePhoto}</span>
              </button>
            </div>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFilePicked}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleFilePicked}
              className="hidden"
            />

            {showAvatarPicker && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-2">
                {AVATAR_OPTIONS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => {
                      setSelectedAvatar(av.id);
                      setPhotoDataUrl('');
                    }}
                    className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1.5 ${
                      selectedAvatar === av.id && !photoDataUrl
                        ? 'border-[#0F5C5B] bg-[#0F5C5B]/5'
                        : 'border-[#E5E0D8] bg-white'
                    }`}
                  >
                    <AvatarView name={av.label} avatarId={av.id} size="sm" showPhoto={false} />
                    <span className="text-[11px] font-medium text-[#18181B]">{av.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {errorMsg}
          </div>
        )}
        {photoInfo && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {photoInfo}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="mt-5 pt-5 border-t border-[#E5E0D8] flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={displayName}
            maxLength={60}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your display name"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm text-[#18181B]"
          />
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : copy.saveProfile}
          </button>
        </form>
      </section>

      {/* Super SOMEONE Reward Account (3500+ stars) */}
      <section
        className={`rounded-2xl p-6 border ${
          isSuper ? 'bg-white border-amber-300' : 'bg-[#F1EFEA]/60 border-[#E5E0D8]'
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#18181B] flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" />
              <span>{copy.rewardAccountTitle}</span>
            </h2>
            <p className="mt-1 text-sm text-[#52525B]">{copy.rewardAccountDesc}</p>
          </div>
          {!isSuper && (
            <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">
              Unlocks at 3,500 stars
            </span>
          )}
        </div>

        {isSuper ? (
          <form onSubmit={handleSaveRewardAccount} className="mt-4 space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRewardType('data')}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border ${
                  rewardType === 'data'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-[#FAF9F7] text-[#18181B] border-[#E5E0D8]'
                }`}
              >
                {copy.rewardTypeData}
              </button>
              <button
                type="button"
                onClick={() => setRewardType('money')}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border ${
                  rewardType === 'money'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-[#FAF9F7] text-[#18181B] border-[#E5E0D8]'
                }`}
              >
                {copy.rewardTypeMoney}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={rewardDestination}
                onChange={(e) => setRewardDestination(e.target.value)}
                placeholder="Phone number or payout account"
                maxLength={80}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />
              <input
                type="text"
                value={rewardNetwork}
                onChange={(e) => setRewardNetwork(e.target.value)}
                placeholder="Carrier / Provider (optional)"
                maxLength={40}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />
            </div>

            {rewardSavedMsg && (
              <p className="text-xs font-medium text-emerald-700">{rewardSavedMsg}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 transition-colors"
            >
              {copy.saveRewardAccount}
            </button>
          </form>
        ) : (
          <p className="mt-3 text-xs text-[#71717A]">
            Keep spreading kindness in Private Chat and Circles. At 3,500 stars you unlock your golden crown profile, the People Who Need You inbox, and your Reward Account.
          </p>
        )}
      </section>

      {/* Level Ladder */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-[#18181B]">Kindness Levels</h2>
        <div className="divide-y divide-[#F1EFEA]">
          {LEVEL_MILESTONES.map((m) => {
            const unlocked = profile.totalStars >= m.minStars;
            return (
              <div key={m.name} className="py-3 flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#18181B]">{m.name}</span>
                    {unlocked && (
                      <UserCheck className="w-4 h-4 text-[#0F5C5B]" aria-label="Unlocked" />
                    )}
                    {m.name === 'Guardian' && (
                      <ShieldCheck className="w-4 h-4 text-amber-600" />
                    )}
                  </div>
                  <p className="text-xs text-[#52525B]">{m.perk}</p>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[#71717A] whitespace-nowrap">
                  {m.minStars.toLocaleString()} stars
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

import React, { useState } from 'react';
import { signOut } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { FlaskConical, Globe, LogOut, Smartphone, Volume2, Wifi } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { SUPPORTED_LANGUAGES, t } from '../i18n';
import { LanguageCode, UserPublic } from '../types';
import { MicTestWidget, SpeakerToggleButton } from './MediaPrepModal';

interface SettingsViewProps {
  profile: UserPublic;
  dataSaver: boolean;
  testMode: boolean;
  speakerEnabled: boolean;
  onToggleDataSaver: (nextVal: boolean) => void;
  onToggleTestMode: (nextVal: boolean) => void;
  onToggleSpeaker: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onExitTestModeSession?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  dataSaver,
  testMode,
  speakerEnabled,
  onToggleDataSaver,
  onToggleTestMode,
  onToggleSpeaker,
  onChangeLanguage,
  onExitTestModeSession,
}) => {
  const copy = t(profile.language);
  const [savedNotice, setSavedNotice] = useState('');

  const handleLanguageSelect = async (lang: LanguageCode) => {
    onChangeLanguage(lang);
    if (!auth.currentUser) {
      setSavedNotice('Language updated.');
      window.setTimeout(() => setSavedNotice(''), 2500);
      return;
    }
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        language: lang,
        updatedAt: serverTimestamp(),
      });
      setSavedNotice('Language updated across app and Hug heart messages.');
      window.setTimeout(() => setSavedNotice(''), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const handleDataSaverToggle = async () => {
    const next = !dataSaver;
    onToggleDataSaver(next);
    if (!auth.currentUser) {
      setSavedNotice(`Data Saver turned ${next ? 'ON' : 'OFF'}.`);
      window.setTimeout(() => setSavedNotice(''), 2500);
      return;
    }
    try {
      await updateDoc(doc(db, 'users_private', profile.uid), {
        dataSaver: next,
        updatedAt: serverTimestamp(),
      });
      setSavedNotice(`Data Saver turned ${next ? 'ON' : 'OFF'}.`);
      window.setTimeout(() => setSavedNotice(''), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users_private/${profile.uid}`);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-[#18181B]">{copy.settingsTitle}</h1>

      {savedNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
          {savedNotice}
        </div>
      )}

      {/* Test Mode Toggle */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#18181B] flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-[#0F5C5B]" />
              <span>Test Mode</span>
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Shows 1 simulated online user (Test Mary with photo and stars) when no real users are online so you can test chat, voice, and video anytime.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={testMode}
            onClick={() => {
              onToggleTestMode(!testMode);
              setSavedNotice(`Test Mode turned ${!testMode ? 'ON' : 'OFF'}.`);
              window.setTimeout(() => setSavedNotice(''), 2500);
            }}
            className={`min-h-[44px] min-w-[78px] px-4 rounded-xl text-xs font-bold transition-colors shrink-0 ${
              testMode
                ? 'bg-[#0F5C5B] text-white'
                : 'bg-[#F1EFEA] text-[#52525B] border border-[#E5E0D8]'
            }`}
          >
            {testMode ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      {/* Sound & Mic Check */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#18181B] flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-[#0F5C5B]" />
              <span>Speaker & Microphone Check</span>
            </h2>
            <p className="text-xs text-[#52525B]">
              Turn speaker sound ON or OFF and test your microphone before chatting.
            </p>
          </div>
          <SpeakerToggleButton speakerEnabled={speakerEnabled} onToggle={onToggleSpeaker} />
        </div>
        <MicTestWidget />
      </section>

      {/* Language Picker */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="w-5 h-5 text-[#0F5C5B]" />
          <h2 className="text-base font-semibold text-[#18181B]">{copy.languageLabel}</h2>
        </div>
        <p className="text-xs text-[#52525B]">
          All interface labels and incoming “You Are Not Alone” double-tap hugs automatically translate to your chosen language.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = profile.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleLanguageSelect(lang.code)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold text-left transition-colors ${
                  active
                    ? 'border-[#0F5C5B] bg-[#0F5C5B] text-white'
                    : 'border-[#E5E0D8] bg-[#FAF9F7] text-[#18181B] hover:bg-[#F1EFEA]'
                }`}
              >
                <span className="block leading-tight">{lang.native}</span>
                <span
                  className={`text-[11px] font-normal ${
                    active ? 'text-white/80' : 'text-[#71717A]'
                  }`}
                >
                  {lang.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Data Saver ON/OFF */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#18181B] flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#0F5C5B]" />
              <span>{copy.dataSaverLabel}</span>
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">{copy.dataSaverDesc}</p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={dataSaver}
            onClick={handleDataSaverToggle}
            className={`min-h-[44px] min-w-[78px] px-4 rounded-xl text-xs font-bold transition-colors shrink-0 ${
              dataSaver
                ? 'bg-[#0F5C5B] text-white'
                : 'bg-[#F1EFEA] text-[#52525B] border border-[#E5E0D8]'
            }`}
          >
            {dataSaver ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="pt-3 border-t border-[#F1EFEA] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#52525B]">
          <div className="flex items-start gap-2">
            <Wifi className="w-4 h-4 text-[#0F5C5B] shrink-0 mt-0.5" />
            <span>Video defaults to 144p (~10 fps). HD is locked to WiFi only.</span>
          </div>
          <div className="flex items-start gap-2">
            <Smartphone className="w-4 h-4 text-[#0F5C5B] shrink-0 mt-0.5" />
            <span>Works on all mobile networks. Zero carrier ads. Zero background sync when closed.</span>
          </div>
        </div>
      </section>

      {/* Sign Out */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#18181B]">Account Session</p>
          <p className="text-xs text-[#52525B]">
            {auth.currentUser
              ? 'Sign out safely from this device.'
              : 'Exit local Test Mode and return to Sign In.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (auth.currentUser) {
              void signOut(auth);
            } else {
              onExitTestModeSession?.();
            }
          }}
          className="min-h-[44px] px-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>{auth.currentUser ? copy.signOut : 'Exit Test Mode'}</span>
        </button>
      </section>
    </div>
  );
};

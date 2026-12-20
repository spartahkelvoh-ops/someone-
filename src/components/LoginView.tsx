import React, { useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
} from 'firebase/auth';
import { Globe, HeartHandshake, Phone, ShieldCheck } from 'lucide-react';
import { auth } from '../firebase';
import { SUPPORTED_LANGUAGES, t } from '../i18n';
import { LanguageCode } from '../types';

interface LoginViewProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onEnterTestMode: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  language,
  onChangeLanguage,
  onEnterTestMode,
}) => {
  const copy = t(language);
  const [mode, setMode] = useState<'choice' | 'phone'>('choice');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup error
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Gmail.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSendPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleaned = phoneNumber.trim();
    if (!cleaned.startsWith('+') || cleaned.length < 8) {
      setErrorMsg('Enter full phone number with country code, e.g. +254712345678');
      return;
    }

    setLoading(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'recaptcha-container', {
          size: 'invisible',
        });
      }
      const result = await signInWithPhoneNumber(auth, cleaned, recaptchaRef.current);
      setConfirmationResult(result);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setErrorMsg(
          'Phone sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method → Phone). You can also enter instantly with Gmail above.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to send SMS code.');
      }
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setErrorMsg('');
    setLoading(true);
    try {
      await confirmationResult.confirm(otpCode.trim());
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] flex flex-col justify-between">
      <header className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <span className="text-xl font-bold tracking-tight text-[#0F5C5B] whitespace-nowrap">
          SOMEONE
        </span>
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#52525B]" aria-hidden="true" />
          <select
            aria-label={copy.languageLabel}
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            className="min-h-[40px] bg-white border border-[#E5E0D8] rounded-lg px-2.5 text-xs font-medium text-[#18181B]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-5">
          <p className="text-xs font-medium text-[#0F5C5B] tracking-wide">
            {copy.freeForeverBadge}
          </p>
          <h1 className="font-serif-warm text-3xl sm:text-5xl font-semibold text-[#18181B] leading-tight text-balance">
            {copy.signInTitle}
          </h1>
          <p className="text-base text-[#52525B] max-w-xl leading-relaxed">
            {copy.signInSubtitle}
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#52525B]">
            <span className="inline-flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-[#0F5C5B]" />
              {copy.notDatingRule}
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#18181B]">Enter SOMEONE</h2>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {mode === 'choice' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <span>{loading ? 'Connecting...' : copy.continueGmail}</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setErrorMsg('');
                    setMode('phone');
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F1EFEA] text-[#18181B] text-sm font-semibold hover:bg-[#E7E3DC] transition-colors flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4 text-[#0F5C5B]" />
                  <span>{copy.continuePhone}</span>
                </button>

                <button
                  type="button"
                  onClick={onEnterTestMode}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0F5C5B]/30 bg-white text-[#0F5C5B] text-xs font-semibold hover:bg-[#0F5C5B]/5 transition-colors flex items-center justify-center"
                >
                  Enter Test Mode (Chat with Test Mary)
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {!confirmationResult ? (
                  <form onSubmit={handleSendPhoneCode} className="space-y-3">
                    <label className="block text-xs font-medium text-[#52525B]">
                      Phone Number (with country code)
                      <input
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder={copy.phonePlaceholder}
                        className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm text-[#18181B]"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[48px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors disabled:opacity-60"
                    >
                      {loading ? 'Sending...' : copy.sendCode}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    <label className="block text-xs font-medium text-[#52525B]">
                      {copy.enterOtp}
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm tracking-widest tabular-nums text-[#18181B]"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[48px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors disabled:opacity-60"
                    >
                      {loading ? 'Verifying...' : copy.verifyCode}
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('choice');
                    setConfirmationResult(null);
                    setErrorMsg('');
                  }}
                  className="w-full min-h-[40px] text-xs font-medium text-[#52525B] hover:text-[#18181B]"
                >
                  Back to Gmail & Phone options
                </button>
              </div>
            )}

            <div id="recaptcha-container" />

            <p className="pt-2 border-t border-[#F1EFEA] text-xs text-[#71717A] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F5C5B] shrink-0 mt-0.5" />
              <span>
                No ads. No selling user data. Zero tracking. Works smoothly on 1GB RAM phones & 2G/3G networks.
              </span>
            </p>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 text-xs text-[#71717A] flex items-center justify-between">
        <span>SOMEONE · Kindness Sanctuary</span>
        <span>Data Saver ON by default</span>
      </footer>
    </div>
  );
};

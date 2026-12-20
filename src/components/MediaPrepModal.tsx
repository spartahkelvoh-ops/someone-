import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Mic, MicOff, ShieldAlert, Volume2, VolumeX, X } from 'lucide-react';
import { computeSoundWaveHeights } from '../utils/messaging';
import { computeMicLevelPercent } from '../utils/testMode';
import { markMediaPermissionsAllowed } from '../utils/videoCall';

export interface SoundWaveMeterProps {
  level: number;
  active: boolean;
  compact?: boolean;
}

export const SoundWaveMeter: React.FC<SoundWaveMeterProps> = ({
  level,
  active,
  compact = false,
}) => {
  const bars = computeSoundWaveHeights(active ? level : 0, 5);
  return (
    <div
      data-testid="sound-wave-meter"
      aria-label={active ? `Sound wave active, level ${level}%` : 'Sound wave idle'}
      className={`inline-flex items-center gap-0.5 ${compact ? 'h-5 px-1.5' : 'h-7 px-2'} rounded-lg bg-emerald-50 border border-emerald-200`}
    >
      {bars.map((ratio, idx) => (
        <span
          key={idx}
          className={`w-1 rounded-full origin-center transition-transform duration-75 ${
            active && level > 4 ? 'bg-emerald-600' : 'bg-emerald-300'
          } ${compact ? 'h-3.5' : 'h-5'}`}
          style={{ transform: `scaleY(${ratio})` }}
        />
      ))}
    </div>
  );
};

export interface SpeakerToggleButtonProps {
  speakerEnabled: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export const SpeakerToggleButton: React.FC<SpeakerToggleButtonProps> = ({
  speakerEnabled,
  onToggle,
  compact = false,
}) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={speakerEnabled}
      aria-label={speakerEnabled ? 'Speaker ON — tap to mute sound' : 'Speaker OFF — tap to unmute sound'}
      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C5B] ${
        speakerEnabled
          ? 'bg-[#0F5C5B] border-[#0F5C5B] text-white hover:bg-[#0C4A49]'
          : 'bg-[#F1EFEA] border-[#E5E0D8] text-[#52525B] hover:bg-[#E5E0D8]'
      }`}
    >
      {speakerEnabled ? (
        <Volume2 className="w-4 h-4 shrink-0" />
      ) : (
        <VolumeX className="w-4 h-4 shrink-0" />
      )}
      <span>{compact ? (speakerEnabled ? 'Speaker ON' : 'Speaker OFF') : speakerEnabled ? 'Speaker ON' : 'Speaker OFF'}</span>
    </button>
  );
};

interface MicTestWidgetProps {
  onPermissionGranted?: () => void;
  onPermissionBlocked?: () => void;
}

export const MicTestWidget: React.FC<MicTestWidgetProps> = ({
  onPermissionGranted,
  onPermissionBlocked,
}) => {
  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micStatus, setMicStatus] = useState<'idle' | 'working' | 'error'>('idle');
  const [micMessage, setMicMessage] = useState('Press Test My Mic and speak to see the green sound wave move.');

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMicTest = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setTestingMic(false);
    setMicLevel(0);
  };

  useEffect(() => {
    return () => {
      stopMicTest();
    };
  }, []);

  const handleToggleMicTest = async () => {
    if (testingMic) {
      stopMicTest();
      setMicMessage('Mic test stopped.');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('error');
      setMicMessage('Mic Blocked Tap to Allow');
      onPermissionBlocked?.();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      markMediaPermissionsAllowed(true);
      onPermissionGranted?.();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtx) {
        setMicStatus('working');
        setTestingMic(true);
        setMicLevel(40);
        setMicMessage('Mic works — speak now to test sound wave.');
        return;
      }

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const samples = new Uint8Array(analyser.frequencyBinCount);
      setTestingMic(true);
      setMicStatus('working');
      setMicMessage('Mic works — speak now and watch the green bar & wave move.');

      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        const pct = computeMicLevelPercent(samples);
        setMicLevel(pct);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      stopMicTest();
      setMicStatus('error');
      setMicMessage('Mic Blocked Tap to Allow');
      onPermissionBlocked?.();
    }
  };

  return (
    <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMicTest}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              testingMic
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-white border border-[#E5E0D8] text-[#18181B] hover:bg-[#F1EFEA]'
            }`}
          >
            {testingMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#0F5C5B]" />}
            <span>{testingMic ? 'Stop Mic Test' : 'Test My Mic'}</span>
          </button>

          <SoundWaveMeter level={micLevel} active={testingMic} compact />
        </div>

        <span className="text-xs font-medium tabular-nums text-[#52525B]">
          {testingMic ? `Level: ${micLevel}%` : micStatus === 'working' ? 'Mic ready' : 'Not tested yet'}
        </span>
      </div>

      {/* Live Green Sound Bar */}
      <div className="space-y-1.5">
        <div
          role="progressbar"
          aria-label="Microphone level"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={micLevel}
          data-testid="mic-green-bar-track"
          className="w-full h-3.5 rounded-full bg-[#E5E0D8] overflow-hidden"
        >
          <div
            data-testid="mic-green-bar"
            className="h-full w-full bg-emerald-500 rounded-full origin-left transition-transform duration-75"
            style={{
              transform: `scaleX(${testingMic ? Math.max(0.06, micLevel / 100) : 0})`,
            }}
          />
        </div>
        {micStatus === 'error' ? (
          <button
            type="button"
            onClick={handleToggleMicTest}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 border border-rose-300 text-xs font-semibold text-rose-700 hover:bg-rose-100 flex items-center gap-2 text-left"
          >
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Mic Blocked Tap to Allow</span>
          </button>
        ) : (
          <p
            className={`text-xs flex items-center gap-1.5 ${
              micStatus === 'working' ? 'text-emerald-800 font-medium' : 'text-[#52525B]'
            }`}
          >
            {micStatus === 'working' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
            <span>{micMessage}</span>
          </p>
        )}
      </div>
    </div>
  );
};

interface MediaPrepModalProps {
  open: boolean;
  speakerEnabled: boolean;
  onToggleSpeaker: () => void;
  onProceedToChat: () => void;
  onCancel: () => void;
}

export const MediaPrepModal: React.FC<MediaPrepModalProps> = ({
  open,
  speakerEnabled,
  onToggleSpeaker,
  onProceedToChat,
  onCancel,
}) => {
  const [permState, setPermState] = useState<'pending' | 'granted' | 'mic_only' | 'denied'>('pending');
  const [permMessage, setPermMessage] = useState(
    'Asking for Microphone and Camera permission. Camera, mic, and speaker turn ON automatically when chat starts.'
  );
  const [requesting, setRequesting] = useState(false);

  const handleRequestPermissions = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermState('denied');
      setPermMessage('Mic Blocked Tap to Allow — you can still send fast text messages.');
      return;
    }
    setRequesting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      stream.getTracks().forEach((tr) => tr.stop());
      markMediaPermissionsAllowed(true);
      setPermState('granted');
      setPermMessage('Microphone and Camera allowed. Next time calls start in 1 tap.');
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioOnly.getTracks().forEach((tr) => tr.stop());
        markMediaPermissionsAllowed(true);
        setPermState('mic_only');
        setPermMessage('Microphone allowed (no camera detected). Voice & text are ready.');
      } catch {
        setPermState('denied');
        setPermMessage('Microphone permission is blocked right now.');
      }
    } finally {
      setRequesting(false);
    }
  }, []);

  // Automatically ask for Microphone and Camera permission when popup opens before chat starts
  useEffect(() => {
    if (!open) return;
    void handleRequestPermissions();
  }, [open, handleRequestPermissions]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-prep-title"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E5E0D8] p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="media-prep-title" className="text-lg font-bold text-[#18181B]">
              Allow Microphone and Camera
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">{permMessage}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close permission popup"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F1EFEA] shrink-0"
          >
            <X className="w-5 h-5 text-[#52525B]" />
          </button>
        </div>

        {permState === 'denied' && (
          <button
            type="button"
            onClick={() => void handleRequestPermissions()}
            className="w-full min-h-[44px] px-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-100 flex items-center justify-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Mic Blocked Tap to Allow</span>
          </button>
        )}

        {/* Allow Microphone & Camera Button */}
        <button
          type="button"
          disabled={requesting}
          onClick={() => void handleRequestPermissions()}
          className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            permState === 'granted' || permState === 'mic_only'
              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
              : 'bg-[#0F5C5B] text-white hover:bg-[#0C4A49]'
          } disabled:opacity-60`}
        >
          <Mic className="w-4 h-4" />
          <Camera className="w-4 h-4" />
          <span>
            {requesting
              ? 'Asking for Microphone & Camera...'
              : permState === 'granted'
              ? 'Microphone & Camera Allowed'
              : permState === 'mic_only'
              ? 'Microphone Allowed'
              : 'Allow Microphone and Camera'}
          </span>
        </button>

        {/* Test My Mic + Sound Wave + Green Bar */}
        <MicTestWidget
          onPermissionGranted={() => {
            setPermState((prev) => (prev === 'granted' ? 'granted' : 'mic_only'));
            setPermMessage('Microphone allowed and ready.');
          }}
          onPermissionBlocked={() => setPermState('denied')}
        />

        {/* Speaker ON / OFF Control */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div>
            <p className="text-sm font-semibold text-[#18181B]">Speaker Sound</p>
            <p className="text-xs text-[#52525B]">
              Speaker turns ON automatically when 2 users connect.
            </p>
          </div>
          <SpeakerToggleButton speakerEnabled={speakerEnabled} onToggle={onToggleSpeaker} />
        </div>

        {/* Continue into Chat */}
        <div className="pt-2 border-t border-[#E5E0D8] flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onProceedToChat}
            className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors"
          >
            Continue to Chat
          </button>
          <button
            type="button"
            onClick={onProceedToChat}
            className="min-h-[44px] px-4 rounded-xl bg-[#F1EFEA] text-[#18181B] text-xs font-semibold hover:bg-[#E5E0D8] transition-colors"
          >
            Text Only
          </button>
        </div>
      </div>
    </div>
  );
};

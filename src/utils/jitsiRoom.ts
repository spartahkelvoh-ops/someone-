import type { VideoQuality } from './videoCall';

export const JITSI_DOMAIN = 'meet.jit.si';
export const JITSI_EXTERNAL_API_URL = `https://${JITSI_DOMAIN}/external_api.js`;
export const VIDEO_FAIL_TIMEOUT_MS = 10_000;
export const VIDEO_FAILED_VOICE_MESSAGE = 'Video failed, switched to Voice';

export interface JitsiMeetApiInstance {
  executeCommand: (command: string, ...args: unknown[]) => void;
  addListener: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  getNumberOfParticipants: () => number;
  isAudioMuted?: () => Promise<boolean>;
  isVideoMuted?: () => Promise<boolean>;
  dispose: () => void;
}

export interface JitsiMeetApiConstructor {
  new (domain: string, options: Record<string, unknown>): JitsiMeetApiInstance;
}

declare global {
  interface Window {
    JitsiMeetExternalAPI?: JitsiMeetApiConstructor;
  }
}

/**
 * Generates a deterministic, URL-safe Jitsi room name from the Private Chat ID
 * so both users join the exact same free room with no API key or setup required.
 */
export function buildJitsiRoomName(chatId: string): string {
  const cleaned = String(chatId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = cleaned || `room-${Date.now()}`;
  const prefixed = base.startsWith('someone-private-') ? base : `someone-private-${base}`;
  return prefixed.slice(0, 96);
}

export function extractJitsiRoomName(payload: string): string | null {
  if (!payload || !payload.startsWith('jitsi_room:')) return null;
  const raw = payload.slice('jitsi_room:'.length).trim();
  if (!raw || !/^[a-zA-Z0-9_-]+$/.test(raw)) return null;
  return raw;
}

export function getJitsiResolution(quality: VideoQuality): number {
  return quality === '720p' ? 720 : 144;
}

export function buildJitsiConfigOverwrite(opts: {
  quality: VideoQuality;
  voiceOnly: boolean;
  micMuted: boolean;
}): Record<string, unknown> {
  const resolution = getJitsiResolution(opts.quality);
  return {
    prejoinPageEnabled: false,
    prejoinConfig: { enabled: false },
    enableWelcomePage: false,
    enableClosePage: false,
    disableDeepLinking: true,
    startWithAudioMuted: opts.micMuted,
    startWithVideoMuted: opts.voiceOnly,
    startAudioOnly: opts.voiceOnly,
    disableSelfView: false,
    disableThirdPartyRequests: true,
    enableNoAudioDetection: false,
    enableNoisyMicDetection: false,
    p2p: {
      enabled: true,
    },
    resolution,
    constraints: {
      video: {
        height: {
          ideal: resolution,
          max: opts.quality === '720p' ? 720 : 180,
          min: 144,
        },
        frameRate: {
          ideal: opts.quality === '720p' ? 24 : 15,
          max: opts.quality === '720p' ? 30 : 15,
        },
      },
    },
    toolbarButtons: [],
    notifications: [],
  };
}

export function buildJitsiInterfaceConfigOverwrite(): Record<string, unknown> {
  return {
    SHOW_JITSI_WATERMARK: false,
    SHOW_WATERMARK_FOR_GUESTS: false,
    SHOW_BRAND_WATERMARK: false,
    SHOW_POWERED_BY: false,
    SHOW_PROMOTIONAL_CLOSE_PAGE: false,
    MOBILE_APP_PROMO: false,
    DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
    HIDE_INVITE_MORE_HEADER: true,
    VIDEO_LAYOUT_FIT: 'both',
    DEFAULT_BACKGROUND: '#0B1212',
    TOOLBAR_BUTTONS: [],
    FILM_STRIP_MAX_HEIGHT: 120,
  };
}

export function buildJitsiDirectUrl(
  roomName: string,
  opts?: {
    quality?: VideoQuality;
    voiceOnly?: boolean;
    micMuted?: boolean;
  }
): string {
  const safeRoom = encodeURIComponent(buildJitsiRoomName(roomName));
  const resolution = getJitsiResolution(opts?.quality || '144p');
  const startAudioMuted = opts?.micMuted ? 'true' : 'false';
  const startVideoMuted = opts?.voiceOnly ? 'true' : 'false';
  const hashParts = [
    'config.prejoinPageEnabled=false',
    'config.prejoinConfig.enabled=false',
    'config.disableDeepLinking=true',
    `config.startWithAudioMuted=${startAudioMuted}`,
    `config.startWithVideoMuted=${startVideoMuted}`,
    `config.resolution=${resolution}`,
    'config.toolbarButtons=[]',
    'interfaceConfig.SHOW_JITSI_WATERMARK=false',
    'interfaceConfig.MOBILE_APP_PROMO=false',
  ];
  return `https://${JITSI_DOMAIN}/${safeRoom}#${hashParts.join('&')}`;
}

export function shouldAutoSwitchToVoiceOnly(state: {
  videoOpen: boolean;
  voiceOnlyMode: boolean;
  hasRemoteVideo: boolean;
  elapsedMs: number;
  timeoutMs?: number;
}): boolean {
  const threshold = state.timeoutMs ?? VIDEO_FAIL_TIMEOUT_MS;
  return Boolean(
    state.videoOpen &&
      !state.voiceOnlyMode &&
      !state.hasRemoteVideo &&
      state.elapsedMs >= threshold
  );
}

let jitsiScriptPromise: Promise<boolean> | null = null;

export function loadJitsiExternalApiScript(timeoutMs = 4500): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.JitsiMeetExternalAPI) {
    return Promise.resolve(true);
  }
  if (jitsiScriptPromise) {
    return jitsiScriptPromise;
  }

  jitsiScriptPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!ok) {
        jitsiScriptPromise = null;
      }
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${JITSI_EXTERNAL_API_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => finish(Boolean(window.JitsiMeetExternalAPI)), {
        once: true,
      });
      existing.addEventListener('error', () => finish(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = JITSI_EXTERNAL_API_URL;
    script.async = true;
    script.onload = () => finish(Boolean(window.JitsiMeetExternalAPI));
    script.onerror = () => finish(false);
    document.head.appendChild(script);
  });

  return jitsiScriptPromise;
}

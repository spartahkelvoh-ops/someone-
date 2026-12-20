import { isSlowNetworkConnection } from './messaging';

export type VideoQuality = '144p' | '720p';
export type CameraFacing = 'user' | 'environment';
export type RemoteCameraStatus = 'on' | 'off' | 'connecting' | 'voice_only';
export type CallConnectionStatus = 'waiting' | 'connecting' | 'ringing' | 'connected' | 'reconnecting' | 'left';
export type VideoModeSignal = 'cam_on' | 'cam_off' | 'ask_cam_on' | 'retry_video' | 'voice_only';

export const INITIAL_CALL_QUALITY: VideoQuality = '144p';
export const VIDEO_RETRY_INTERVAL_MS = 5000;
export const AUTO_UPGRADE_DELAY_MS = 2500;
export const MEDIA_ALLOWED_CACHE_KEY = 'someone_media_allowed_v1';

export interface NetworkConnectionLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

/**
 * Checks whether microphone/camera permissions were already granted so calls start in 1 tap
 * without repeating the permission dialog.
 */
export async function hasMediaPermissionsAlreadyAllowed(): Promise<boolean> {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(MEDIA_ALLOWED_CACHE_KEY) === 'true') {
      return true;
    }
  } catch {
    // ignore storage errors
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const micPerm = await Promise.race([
        navigator.permissions.query({ name: 'microphone' as PermissionName }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 250)),
      ]);
      if (micPerm && micPerm.state === 'granted') {
        markMediaPermissionsAllowed(true);
        return true;
      }
    }
  } catch {
    // Permissions API not supported for microphone on some browsers (e.g., iOS Safari)
  }

  return false;
}

export function markMediaPermissionsAllowed(allowed: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      if (allowed) {
        localStorage.setItem(MEDIA_ALLOWED_CACHE_KEY, 'true');
      } else {
        localStorage.removeItem(MEDIA_ALLOWED_CACHE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Determines whether an active Low 144p call should automatically upgrade to High 720p
 * once connected on a fast/WiFi network.
 */
export function shouldAutoUpgradeToHighQuality(opts: {
  videoOpen: boolean;
  voiceOnlyMode: boolean;
  currentQuality: VideoQuality;
  qualityManuallySet: boolean;
  callStatus: CallConnectionStatus;
  connection?: NetworkConnectionLike;
  isMobileDevice?: boolean;
}): boolean {
  if (!opts.videoOpen || opts.voiceOnlyMode) return false;
  if (opts.currentQuality !== '144p' || opts.qualityManuallySet) return false;
  if (opts.callStatus !== 'connected') return false;

  const conn =
    opts.connection ||
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as { connection?: NetworkConnectionLike }).connection
      : undefined);

  if (conn?.saveData || isSlowNetworkConnection(conn ? { connection: conn } : undefined)) {
    return false;
  }

  if (
    conn?.type === 'cellular' ||
    conn?.type === 'wimax' ||
    conn?.type === 'bluetooth' ||
    conn?.type === 'mixed'
  ) {
    return false;
  }

  if (conn?.type === 'wifi' || conn?.type === 'ethernet') {
    return true;
  }

  const isMobile =
    typeof opts.isMobileDevice === 'boolean'
      ? opts.isMobileDevice
      : typeof navigator !== 'undefined' &&
        (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
          (typeof window !== 'undefined' &&
            (navigator.maxTouchPoints || 0) > 0 &&
            window.innerWidth <= 1024));

  return !isMobile;
}

/**
 * Auto-selects Low (144p) on mobile data / slow networks / mobile devices without explicit WiFi,
 * and High (720p) on WiFi / wired desktop connections.
 */
export function getDefaultVideoQuality(opts?: {
  connection?: NetworkConnectionLike;
  isMobileDevice?: boolean;
  dataSaver?: boolean;
}): VideoQuality {
  const conn =
    opts?.connection ||
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as { connection?: NetworkConnectionLike }).connection
      : undefined);

  const slowNet = isSlowNetworkConnection(conn ? { connection: conn } : undefined);
  if (slowNet || conn?.saveData) {
    return '144p';
  }

  if (
    conn?.type === 'cellular' ||
    conn?.type === 'wimax' ||
    conn?.type === 'bluetooth' ||
    conn?.type === 'mixed'
  ) {
    return '144p';
  }

  if (conn?.type === 'wifi' || conn?.type === 'ethernet') {
    return '720p';
  }

  const isMobile =
    typeof opts?.isMobileDevice === 'boolean'
      ? opts.isMobileDevice
      : typeof navigator !== 'undefined' &&
        (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
          (typeof window !== 'undefined' &&
            (navigator.maxTouchPoints || 0) > 0 &&
            window.innerWidth <= 1024));

  if (isMobile || opts?.dataSaver) {
    return '144p';
  }

  return '720p';
}

export function getVideoConstraints(
  quality: VideoQuality,
  facingMode: CameraFacing = 'user'
): MediaTrackConstraints {
  if (quality === '720p') {
    return {
      width: { ideal: 1280, min: 640 },
      height: { ideal: 720, min: 360 },
      frameRate: { ideal: 24, max: 30 },
      facingMode: { ideal: facingMode },
    };
  }
  return {
    width: { ideal: 256 },
    height: { ideal: 144 },
    frameRate: { ideal: 12, max: 15 },
    facingMode: { ideal: facingMode },
  };
}

export function getMaxVideoBitrateBps(quality: VideoQuality): number {
  return quality === '720p' ? 1_500_000 : 180_000;
}

export function formatVideoQualityLabel(quality: VideoQuality): string {
  return quality === '720p' ? 'High 720p' : 'Low 144p';
}

export function getNextVideoQuality(current: VideoQuality): VideoQuality {
  return current === '144p' ? '720p' : '144p';
}

/**
 * Computes average perceptual brightness from sampled RGBA pixels.
 * Returns true when the video frame is dark/black (< threshold luma 0..255).
 */
export function isFrameLumaDark(rgbaPixels: ArrayLike<number>, threshold = 14): boolean {
  if (!rgbaPixels || rgbaPixels.length < 4) return true;
  let totalLuma = 0;
  let count = 0;
  for (let i = 0; i + 2 < rgbaPixels.length; i += 4) {
    const r = rgbaPixels[i];
    const g = rgbaPixels[i + 1];
    const b = rgbaPixels[i + 2];
    totalLuma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    count += 1;
  }
  if (count === 0) return true;
  return totalLuma / count < threshold;
}

export function shouldShowWaitingForRemoteVideo(state: {
  hasRemoteStream: boolean;
  hasLiveVideoTrack: boolean;
  videoWidth: number;
  videoHeight: number;
  isDark: boolean;
  remoteCameraOff?: boolean;
}): boolean {
  if (state.remoteCameraOff) return true;
  if (!state.hasRemoteStream) return true;
  if (!state.hasLiveVideoTrack) return true;
  if (state.videoWidth <= 0 || state.videoHeight <= 0) return true;
  if (state.isDark) return true;
  return false;
}

export function getRemoteCameraStatus(state: {
  voiceOnlyMode: boolean;
  remoteCameraOff: boolean;
  hasRemoteStream: boolean;
  hasLiveVideoTrack: boolean;
  videoWidth: number;
  videoHeight: number;
  isDark: boolean;
}): RemoteCameraStatus {
  if (state.voiceOnlyMode) return 'voice_only';
  if (state.remoteCameraOff) return 'off';
  if (!shouldShowWaitingForRemoteVideo(state)) return 'on';
  return 'connecting';
}

export function getRemoteCameraStatusText(status: RemoteCameraStatus): string {
  switch (status) {
    case 'on':
      return 'Camera is ON';
    case 'off':
      return 'Camera is OFF on other side';
    case 'voice_only':
      return 'Voice Only · Audio active';
    case 'connecting':
    default:
      return 'Waiting for other user video';
  }
}

export function getCallStatusText(status: CallConnectionStatus): string {
  switch (status) {
    case 'waiting':
      return 'Waiting for friend';
    case 'connecting':
      return 'Connecting';
    case 'ringing':
      return 'Ringing';
    case 'connected':
      return 'Connected';
    case 'reconnecting':
      return 'Reconnecting';
    case 'left':
      return 'Friend left';
  }
}

export function shouldAutoRetryRemoteVideo(state: {
  videoOpen: boolean;
  voiceOnlyMode: boolean;
  showWaitingForRemote: boolean;
}): boolean {
  return Boolean(state.videoOpen && !state.voiceOnlyMode && state.showWaitingForRemote);
}

export function parseVideoModeSignal(payload: string): VideoModeSignal | null {
  if (
    payload === 'cam_on' ||
    payload === 'cam_off' ||
    payload === 'ask_cam_on' ||
    payload === 'retry_video' ||
    payload === 'voice_only'
  ) {
    return payload;
  }
  return null;
}


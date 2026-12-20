import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLevel, getNextLevelProgress } from './levels';
import { checkMessageSafety, estimateDataSizeKb, isUnderMaxPhotoLimit, MAX_PROFILE_PHOTO_KB } from './safety';
import {
  computeSoundWaveHeights,
  isSlowNetworkConnection,
  LOW_DATA_TEXT_MAX_CHARS,
  mergeMessagesWithPending,
  sanitizeSmallChatText,
  TrackedMessage,
} from './messaging';
import {
  buildInitialTestMaryMessages,
  buildTestMaryReply,
  computeMicLevelPercent,
  createLocalTestUser,
  getEmptyQueueNotice,
  TEST_MARY,
} from './testMode';
import {
  buildJitsiConfigOverwrite,
  buildJitsiDirectUrl,
  buildJitsiRoomName,
  extractJitsiRoomName,
  getJitsiResolution,
  JITSI_DOMAIN,
  shouldAutoSwitchToVoiceOnly,
  VIDEO_FAIL_TIMEOUT_MS,
  VIDEO_FAILED_VOICE_MESSAGE,
} from './jitsiRoom';
import {
  AUTO_UPGRADE_DELAY_MS,
  formatVideoQualityLabel,
  getCallStatusText,
  getDefaultVideoQuality,
  getMaxVideoBitrateBps,
  getNextVideoQuality,
  getRemoteCameraStatus,
  getRemoteCameraStatusText,
  getVideoConstraints,
  hasMediaPermissionsAlreadyAllowed,
  INITIAL_CALL_QUALITY,
  isFrameLumaDark,
  markMediaPermissionsAllowed,
  MEDIA_ALLOWED_CACHE_KEY,
  parseVideoModeSignal,
  shouldAutoRetryRemoteVideo,
  shouldAutoUpgradeToHighQuality,
  shouldShowWaitingForRemoteVideo,
  VIDEO_RETRY_INTERVAL_MS,
} from './videoCall';

test('computeLevel maps star thresholds accurately', () => {
  assert.equal(computeLevel(0), 'New SOMEONE');
  assert.equal(computeLevel(499), 'New SOMEONE');
  assert.equal(computeLevel(500), 'Trusted SOMEONE');
  assert.equal(computeLevel(1000), 'Group Unlock');
  assert.equal(computeLevel(3500), 'Super SOMEONE');
  assert.equal(computeLevel(10000), 'Guardian');
});

test('getNextLevelProgress computes targets and max level', () => {
  const start = getNextLevelProgress(250);
  assert.equal(start.target, 500);
  assert.equal(start.percent, 50);
  assert.equal(start.isMax, false);

  const max = getNextLevelProgress(12000);
  assert.equal(max.isMax, true);
  assert.equal(max.percent, 100);
});

test('checkMessageSafety blocks unsafe financial/dating requests and allows kindness', () => {
  assert.equal(checkMessageSafety('   ').safe, false);
  assert.equal(checkMessageSafety('Please share your OTP code').safe, false);
  assert.equal(checkMessageSafety('Be my girlfriend and date me').safe, false);
  assert.equal(checkMessageSafety('You are not alone tonight, I am here to listen.').safe, true);
});

test('estimateDataSizeKb and photo max 200KB limit enforce low-data constraints', () => {
  assert.equal(estimateDataSizeKb(''), 0);
  assert.ok(estimateDataSizeKb('a'.repeat(4096)) >= 3);
  assert.equal(MAX_PROFILE_PHOTO_KB, 200);
  assert.equal(isUnderMaxPhotoLimit('a'.repeat(80000)), true);
  assert.equal(isUnderMaxPhotoLimit('a'.repeat(300000)), false);
});

test('TEST_MARY has photo, stars, and test companion data', () => {
  assert.equal(TEST_MARY.name, 'Test Mary');
  assert.ok(TEST_MARY.profilePicture.length > 0);
  assert.ok(TEST_MARY.totalStars > 0);
  assert.equal(TEST_MARY.isOnline, true);

  const localUser = createLocalTestUser('sw');
  assert.equal(localUser.language, 'sw');
  assert.ok(localUser.totalStars >= 1000);
});

test('getEmptyQueueNotice displays exact message when 0 users are online', () => {
  assert.equal(
    getEmptyQueueNotice(0),
    'No one online now. Please wait or invite a friend.'
  );
  assert.equal(getEmptyQueueNotice(1), null);
});

test('computeMicLevelPercent and computeSoundWaveHeights animate voice wave accurately', () => {
  assert.equal(computeMicLevelPercent([]), 0);
  assert.equal(computeMicLevelPercent([128, 128, 128, 128]), 0);
  const voiceLevel = computeMicLevelPercent([128, 160, 96, 175, 85]);
  assert.ok(voiceLevel > 0 && voiceLevel <= 100);
  assert.equal(computeMicLevelPercent([255, 0, 255, 0]), 100);

  const idleBars = computeSoundWaveHeights(0, 5);
  const speakingBars = computeSoundWaveHeights(80, 5);
  assert.equal(idleBars.length, 5);
  assert.ok(speakingBars[2] > idleBars[2]);
});

test('sanitizeSmallChatText blocks pasted images and caps 2G/3G message length', () => {
  const imgPaste = sanitizeSmallChatText('data:image/png;base64,AAAA', true);
  assert.equal(imgPaste.ok, false);

  const longMsg = 'a'.repeat(700);
  const trimmed = sanitizeSmallChatText(longMsg, true);
  assert.equal(trimmed.ok, true);
  if (trimmed.ok) {
    assert.equal(trimmed.text.length, LOW_DATA_TEXT_MAX_CHARS);
  }
});

test('mergeMessagesWithPending preserves instant Sending state then Delivered state', () => {
  const base: TrackedMessage = {
    id: 'm1',
    senderId: 'u1',
    senderName: 'Test Friend',
    senderAvatarId: 'wave',
    senderPicture: '',
    senderLevel: 'Group Unlock',
    type: 'text',
    text: 'Hello',
    audioData: '',
    audioDurationSec: 0,
    targetLang: 'en',
    helpedCount: 0,
    createdAt: null,
  };

  const mergedPending = mergeMessagesWithPending([], [{ ...base, deliveryStatus: 'sending' }]);
  assert.equal(mergedPending.length, 1);
  assert.equal(mergedPending[0].deliveryStatus, 'sending');

  const mergedDelivered = mergeMessagesWithPending(
    [{ ...base, deliveryStatus: 'delivered' }],
    [{ ...base, deliveryStatus: 'sending' }]
  );
  assert.equal(mergedDelivered.length, 1);
  assert.equal(mergedDelivered[0].deliveryStatus, 'delivered');
});

test('isSlowNetworkConnection detects 2G, 3G, and saveData connections', () => {
  assert.equal(isSlowNetworkConnection({ connection: { effectiveType: '2g' } }), true);
  assert.equal(isSlowNetworkConnection({ connection: { effectiveType: '3g' } }), true);
  assert.equal(isSlowNetworkConnection({ connection: { effectiveType: '4g', saveData: true } }), true);
  assert.equal(isSlowNetworkConnection({ connection: { effectiveType: '4g', saveData: false } }), false);
});

test('buildTestMaryReply and initial messages work cleanly', () => {
  const initial = buildInitialTestMaryMessages('cant-sleep');
  assert.equal(initial.length, 1);
  assert.equal(initial[0].senderName, 'Test Mary');
  assert.ok(buildTestMaryReply('Hello Mary').includes('Test Mary'));
  assert.ok(buildTestMaryReply('', 'hug').includes('hug'));
});

test('getDefaultVideoQuality defaults to Low 144p on mobile data and High 720p on WiFi', () => {
  assert.equal(getDefaultVideoQuality({ connection: { type: 'wifi', effectiveType: '4g' } }), '720p');
  assert.equal(getDefaultVideoQuality({ connection: { type: 'ethernet', effectiveType: '4g' } }), '720p');
  assert.equal(getDefaultVideoQuality({ connection: { type: 'cellular', effectiveType: '4g' } }), '144p');
  assert.equal(getDefaultVideoQuality({ connection: { effectiveType: '3g' } }), '144p');
  assert.equal(getDefaultVideoQuality({ connection: { type: 'wifi', saveData: true } }), '144p');
  assert.equal(getDefaultVideoQuality({ isMobileDevice: true }), '144p');
  assert.equal(getDefaultVideoQuality({ isMobileDevice: false }), '720p');
});

test('video constraints, bitrates, and labels match Low 144p and High 720p', () => {
  const low = getVideoConstraints('144p', 'user');
  const high = getVideoConstraints('720p', 'environment');
  assert.deepEqual(low.width, { ideal: 256 });
  assert.deepEqual(high.width, { ideal: 1280, min: 640 });
  assert.deepEqual(high.facingMode, { ideal: 'environment' });
  assert.ok(getMaxVideoBitrateBps('720p') >= 1_000_000);
  assert.equal(formatVideoQualityLabel('144p'), 'Low 144p');
  assert.equal(formatVideoQualityLabel('720p'), 'High 720p');
  assert.equal(getNextVideoQuality('144p'), '720p');
  assert.equal(getNextVideoQuality('720p'), '144p');
});

test('isFrameLumaDark detects dark/black video frames accurately', () => {
  assert.equal(isFrameLumaDark([]), true);
  assert.equal(isFrameLumaDark([0, 0, 0, 255, 4, 4, 4, 255]), true);
  assert.equal(isFrameLumaDark([120, 140, 130, 255, 90, 110, 100, 255]), false);
});

test('shouldShowWaitingForRemoteVideo triggers when remote video is dark or not received', () => {
  assert.equal(
    shouldShowWaitingForRemoteVideo({
      hasRemoteStream: false,
      hasLiveVideoTrack: false,
      videoWidth: 0,
      videoHeight: 0,
      isDark: false,
    }),
    true
  );
  assert.equal(
    shouldShowWaitingForRemoteVideo({
      hasRemoteStream: true,
      hasLiveVideoTrack: true,
      videoWidth: 1280,
      videoHeight: 720,
      isDark: true,
    }),
    true
  );
  assert.equal(
    shouldShowWaitingForRemoteVideo({
      hasRemoteStream: true,
      hasLiveVideoTrack: true,
      videoWidth: 1280,
      videoHeight: 720,
      isDark: false,
      remoteCameraOff: true,
    }),
    true
  );
  assert.equal(
    shouldShowWaitingForRemoteVideo({
      hasRemoteStream: true,
      hasLiveVideoTrack: true,
      videoWidth: 1280,
      videoHeight: 720,
      isDark: false,
      remoteCameraOff: false,
    }),
    false
  );
});

test('Jitsi Meet room helpers build deterministic room names, 144p default config, and switch to Voice Only at 10s', () => {
  assert.equal(JITSI_DOMAIN, 'meet.jit.si');
  assert.equal(buildJitsiRoomName('pc_123_userA_userB'), 'someone-private-pc_123_userA_userB');
  assert.equal(buildJitsiRoomName('bad room!@#'), 'someone-private-bad-room');
  assert.equal(buildJitsiRoomName('someone-private-abc'), 'someone-private-abc');

  assert.equal(
    extractJitsiRoomName('jitsi_room:someone-private-pc_123'),
    'someone-private-pc_123'
  );
  assert.equal(extractJitsiRoomName('cam_on'), null);
  assert.equal(extractJitsiRoomName('jitsi_room:bad room!'), null);

  assert.equal(getJitsiResolution('144p'), 144);
  assert.equal(getJitsiResolution('720p'), 720);

  const lowCfg = buildJitsiConfigOverwrite({ quality: '144p', voiceOnly: false, micMuted: false });
  assert.equal(lowCfg.resolution, 144);
  assert.equal(lowCfg.startWithAudioMuted, false);
  assert.equal(lowCfg.startWithVideoMuted, false);
  assert.equal(lowCfg.prejoinPageEnabled, false);

  const voiceCfg = buildJitsiConfigOverwrite({ quality: '144p', voiceOnly: true, micMuted: false });
  assert.equal(voiceCfg.startWithVideoMuted, true);
  assert.equal(voiceCfg.startAudioOnly, true);

  const directUrl = buildJitsiDirectUrl('chat_42', { quality: '144p', voiceOnly: false, micMuted: false });
  assert.ok(directUrl.startsWith('https://meet.jit.si/someone-private-chat_42#'));
  assert.ok(directUrl.includes('config.resolution=144'));
  assert.ok(directUrl.includes('config.startWithAudioMuted=false'));

  assert.equal(VIDEO_FAIL_TIMEOUT_MS, 10_000);
  assert.equal(VIDEO_FAILED_VOICE_MESSAGE, 'Video failed, switched to Voice');

  assert.equal(
    shouldAutoSwitchToVoiceOnly({
      videoOpen: true,
      voiceOnlyMode: false,
      hasRemoteVideo: false,
      elapsedMs: 9999,
    }),
    false
  );
  assert.equal(
    shouldAutoSwitchToVoiceOnly({
      videoOpen: true,
      voiceOnlyMode: false,
      hasRemoteVideo: false,
      elapsedMs: 10_000,
    }),
    true
  );
  assert.equal(
    shouldAutoSwitchToVoiceOnly({
      videoOpen: true,
      voiceOnlyMode: false,
      hasRemoteVideo: true,
      elapsedMs: 15_000,
    }),
    false
  );
});

test('getRemoteCameraStatus and labels accurately describe ON, OFF, Voice Only, and Waiting', () => {
  const offStatus = getRemoteCameraStatus({
    voiceOnlyMode: false,
    remoteCameraOff: true,
    hasRemoteStream: true,
    hasLiveVideoTrack: true,
    videoWidth: 640,
    videoHeight: 360,
    isDark: false,
  });
  assert.equal(offStatus, 'off');
  assert.equal(getRemoteCameraStatusText(offStatus), 'Camera is OFF on other side');

  const voiceStatus = getRemoteCameraStatus({
    voiceOnlyMode: true,
    remoteCameraOff: true,
    hasRemoteStream: false,
    hasLiveVideoTrack: false,
    videoWidth: 0,
    videoHeight: 0,
    isDark: false,
  });
  assert.equal(voiceStatus, 'voice_only');
  assert.equal(getRemoteCameraStatusText(voiceStatus), 'Voice Only · Audio active');

  const onStatus = getRemoteCameraStatus({
    voiceOnlyMode: false,
    remoteCameraOff: false,
    hasRemoteStream: true,
    hasLiveVideoTrack: true,
    videoWidth: 1280,
    videoHeight: 720,
    isDark: false,
  });
  assert.equal(onStatus, 'on');
  assert.equal(getRemoteCameraStatusText(onStatus), 'Camera is ON');

  const connectingStatus = getRemoteCameraStatus({
    voiceOnlyMode: false,
    remoteCameraOff: false,
    hasRemoteStream: false,
    hasLiveVideoTrack: false,
    videoWidth: 0,
    videoHeight: 0,
    isDark: false,
  });
  assert.equal(connectingStatus, 'connecting');
  assert.equal(getRemoteCameraStatusText(connectingStatus), 'Waiting for other user video');
});

test('auto retry interval is 5 seconds and only retries active waiting video', () => {
  assert.equal(VIDEO_RETRY_INTERVAL_MS, 5000);
  assert.equal(
    shouldAutoRetryRemoteVideo({
      videoOpen: true,
      voiceOnlyMode: false,
      showWaitingForRemote: true,
    }),
    true
  );
  assert.equal(
    shouldAutoRetryRemoteVideo({
      videoOpen: true,
      voiceOnlyMode: true,
      showWaitingForRemote: true,
    }),
    false
  );
  assert.equal(
    shouldAutoRetryRemoteVideo({
      videoOpen: true,
      voiceOnlyMode: false,
      showWaitingForRemote: false,
    }),
    false
  );
});

test('parseVideoModeSignal validates mode control signals and dataSaver defaults unknown mobile to 144p', () => {
  assert.equal(parseVideoModeSignal('ask_cam_on'), 'ask_cam_on');
  assert.equal(parseVideoModeSignal('retry_video'), 'retry_video');
  assert.equal(parseVideoModeSignal('voice_only'), 'voice_only');
  assert.equal(parseVideoModeSignal('cam_off'), 'cam_off');
  assert.equal(parseVideoModeSignal('cam_on'), 'cam_on');
  assert.equal(parseVideoModeSignal('invalid_action'), null);
  assert.equal(getDefaultVideoQuality({ isMobileDevice: false, dataSaver: true }), '144p');
  assert.equal(
    getDefaultVideoQuality({ connection: { type: 'wifi', effectiveType: '4g' }, dataSaver: true }),
    '720p'
  );
});

test('WhatsApp call statuses, initial 144p quality, and auto-upgrade logic behave reliably', () => {
  assert.equal(INITIAL_CALL_QUALITY, '144p');
  assert.equal(AUTO_UPGRADE_DELAY_MS, 2500);
  assert.equal(getCallStatusText('waiting'), 'Waiting for friend');
  assert.equal(getCallStatusText('connecting'), 'Connecting');
  assert.equal(getCallStatusText('ringing'), 'Ringing');
  assert.equal(getCallStatusText('connected'), 'Connected');
  assert.equal(getCallStatusText('reconnecting'), 'Reconnecting');
  assert.equal(getCallStatusText('left'), 'Friend left');

  // Upgrades to High 720p when connected on WiFi / desktop
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: false,
      currentQuality: '144p',
      qualityManuallySet: false,
      callStatus: 'connected',
      connection: { type: 'wifi', effectiveType: '4g' },
      isMobileDevice: true,
    }),
    true
  );
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: false,
      currentQuality: '144p',
      qualityManuallySet: false,
      callStatus: 'connected',
      isMobileDevice: false,
    }),
    true
  );

  // Stays on Low 144p if ringing, manual quality, cellular/3G, voice-only, or mobile without WiFi
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: false,
      currentQuality: '144p',
      qualityManuallySet: false,
      callStatus: 'ringing',
      connection: { type: 'wifi', effectiveType: '4g' },
    }),
    false
  );
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: false,
      currentQuality: '144p',
      qualityManuallySet: true,
      callStatus: 'connected',
      connection: { type: 'wifi', effectiveType: '4g' },
    }),
    false
  );
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: false,
      currentQuality: '144p',
      qualityManuallySet: false,
      callStatus: 'connected',
      connection: { type: 'cellular', effectiveType: '4g' },
    }),
    false
  );
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: false,
      currentQuality: '144p',
      qualityManuallySet: false,
      callStatus: 'connected',
      connection: { effectiveType: '3g' },
    }),
    false
  );
  assert.equal(
    shouldAutoUpgradeToHighQuality({
      videoOpen: true,
      voiceOnlyMode: true,
      currentQuality: '144p',
      qualityManuallySet: false,
      callStatus: 'connected',
      isMobileDevice: false,
    }),
    false
  );
});

test('media permission cache allows instant 1-tap calls without repeat modal', async () => {
  const store = new Map<string, string>();
  const prevStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  (globalThis as unknown as { localStorage: Partial<Storage> }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };

  try {
    markMediaPermissionsAllowed(false);
    assert.equal(await hasMediaPermissionsAlreadyAllowed(), false);

    markMediaPermissionsAllowed(true);
    assert.equal(store.get(MEDIA_ALLOWED_CACHE_KEY), 'true');
    assert.equal(await hasMediaPermissionsAlreadyAllowed(), true);

    markMediaPermissionsAllowed(false);
    assert.equal(store.has(MEDIA_ALLOWED_CACHE_KEY), false);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: Storage }).localStorage = prevStorage;
    }
  }
});





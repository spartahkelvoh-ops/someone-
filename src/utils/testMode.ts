import { ChatMessage, CircleId, LanguageCode, UserPublic } from '../types';

export const TEST_MARY_UID = 'test_mary_companion';
export const TEST_MARY_CHAT_ID = 'test_mary_chat';
export const TEST_MARY_PHOTO = '/src/assets/images/test_mary_avatar_1797453808066.jpg';

export const TEST_MARY: UserPublic = {
  uid: TEST_MARY_UID,
  name: 'Test Mary',
  profilePicture: TEST_MARY_PHOTO,
  avatarId: 'sun',
  totalStars: 4250,
  totalHugs: 184,
  level: 'Super SOMEONE',
  language: 'en',
  isOnline: true,
  role: 'user',
  isMuted: false,
  isBanned: false,
  hasRewardAccount: true,
  lastAwardId: '',
  lastActiveAt: null,
  createdAt: null,
  updatedAt: null,
};

export function createLocalTestUser(language: LanguageCode = 'en'): UserPublic {
  return {
    uid: 'test_local_user',
    name: 'Test Friend',
    profilePicture: '',
    avatarId: 'wave',
    totalStars: 1200,
    totalHugs: 12,
    level: 'Group Unlock',
    language,
    isOnline: true,
    role: 'user',
    isMuted: false,
    isBanned: false,
    hasRewardAccount: false,
    lastAwardId: '',
    lastActiveAt: null,
    createdAt: null,
    updatedAt: null,
  };
}

export function getEmptyQueueNotice(otherOnlineCount: number): string | null {
  if (otherOnlineCount <= 0) {
    return 'No one online now. Please wait or invite a friend.';
  }
  return null;
}

/**
 * Pure RMS audio level calculator from Web Audio time-domain byte samples (0..255, silence = 128).
 * Returns an integer 0..100 for driving the green microphone test bar.
 */
export function computeMicLevelPercent(samples: ArrayLike<number>): number {
  if (!samples || samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const normalized = (samples[i] - 128) / 128;
    sumSquares += normalized * normalized;
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  // Amplify gently for typical speech RMS (~0.02 - 0.25)
  const scaled = Math.round(Math.min(100, rms * 340));
  return Math.max(0, scaled);
}

export function buildTestMaryReply(
  userText: string,
  messageType: ChatMessage['type'] = 'text'
): string {
  if (messageType === 'hug') {
    return 'Thank you for that warm hug. You are not alone tonight — I am right here listening.';
  }
  if (messageType === 'voice') {
    return 'I heard your voice note clearly. Thank you for sharing how your day feels.';
  }
  const lower = userText.toLowerCase();
  if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
    return 'Hello! I am Test Mary. How is your heart feeling today? Take your time.';
  }
  if (lower.includes('lonely') || lower.includes('sad') || lower.includes('tired') || lower.includes('sleep')) {
    return 'I hear you, and I am glad you reached out. Even quiet company helps — what is on your mind tonight?';
  }
  if (lower.includes('test') || lower.includes('mic') || lower.includes('sound')) {
    return 'Test mode is working smoothly! Your messages and sound checks are coming through cleanly.';
  }
  return 'Thank you for sharing that with me. I am listening with kindness — tell me a bit more whenever you feel ready.';
}

export function buildInitialTestMaryMessages(circleId?: CircleId): ChatMessage[] {
  const roomHint = circleId ? ` in ${circleId.replace(/-/g, ' ')}` : '';
  return [
    {
      id: 'tm_welcome_1',
      senderId: TEST_MARY.uid,
      senderName: TEST_MARY.name,
      senderAvatarId: TEST_MARY.avatarId,
      senderPicture: TEST_MARY.profilePicture,
      senderLevel: TEST_MARY.level,
      type: 'text',
      text: `Hi there! I am Test Mary${roomHint}. I am online in Test Mode so you can test chat, voice, hugs, and speaker sound anytime.`,
      audioData: '',
      audioDurationSec: 0,
      targetLang: 'en',
      helpedCount: 3,
      createdAt: null,
    },
  ];
}

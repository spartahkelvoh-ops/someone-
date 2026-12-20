export type LevelName =
  | 'New SOMEONE'
  | 'Trusted SOMEONE'
  | 'Group Unlock'
  | 'Super SOMEONE'
  | 'Guardian';

export type LanguageCode = 'en' | 'sw' | 'pt' | 'hi' | 'es' | 'fr';

export type AvatarId = 'sun' | 'leaf' | 'dove' | 'wave' | 'star' | 'lantern';

export type CircleId =
  | 'cant-sleep'
  | 'lonely-tonight'
  | 'mothers'
  | 'students'
  | 'pray-with-me'
  | 'just-want-to-chat';

export type PartnerType =
  | 'Government'
  | 'Church'
  | 'School'
  | 'University'
  | 'Company'
  | 'NGO'
  | 'Hospital';

export type SponsorshipType =
  | 'circle'
  | 'data_for_helpers'
  | 'rewards_for_helpers';

export interface UserPublic {
  uid: string;
  name: string;
  profilePicture: string;
  avatarId: AvatarId;
  totalStars: number;
  totalHugs: number;
  level: LevelName;
  language: LanguageCode;
  isOnline: boolean;
  role: 'user' | 'guardian' | 'admin';
  isMuted: boolean;
  isBanned: boolean;
  hasRewardAccount: boolean;
  lastAwardId: string;
  lastActiveAt: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  phone: string;
  rewardType: '' | 'data' | 'money';
  rewardDestination: string;
  rewardNetwork: string;
  dataSaver: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface MatchQueueEntry {
  uid: string;
  name: string;
  avatarId: AvatarId;
  totalStars: number;
  level: LevelName;
  language: LanguageCode;
  status: 'waiting' | 'matched';
  matchedChatId: string;
  matchedWithUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PrivateChat {
  id: string;
  participantIds: string[];
  userAId: string;
  userAName: string;
  userAAvatar: AvatarId;
  userAPicture: string;
  userALevel: LevelName;
  userALang: LanguageCode;
  userBId: string;
  userBName: string;
  userBAvatar: AvatarId;
  userBPicture: string;
  userBLevel: LevelName;
  userBLang: LanguageCode;
  status: 'active' | 'ended';
  endedBy: string;
  source: 'random' | 'group_request' | 'super_inbox';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarId: AvatarId;
  senderPicture: string;
  senderLevel: LevelName | string;
  type: 'text' | 'voice' | 'hug' | 'system';
  text: string;
  audioData: string;
  audioDurationSec: number;
  targetLang: string;
  helpedCount: number;
  createdAt: unknown;
}

export interface VideoSignal {
  id: string;
  senderId: string;
  kind: 'offer' | 'answer' | 'ice' | 'hangup' | 'mode';
  payload: string;
  quality: '144p' | '720p' | 'audio';
  createdAt: unknown;
}

export interface CirclePresence {
  uid: string;
  name: string;
  level: LevelName;
  totalStars: number;
  avatarId: AvatarId;
  isOnline: boolean;
  lastSeenAt: unknown;
}

export interface PrivateRequest {
  id: string;
  senderId: string;
  senderName: string;
  senderLevel: LevelName;
  senderStars: number;
  recipientId: string;
  recipientName: string;
  circleId: CircleId;
  dateKey: string;
  status: 'pending' | 'accepted' | 'declined';
  chatId: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  reportedUid: string;
  reportedName: string;
  contextType: 'private_chat' | 'circle_message' | 'profile';
  contextId: string;
  messageExcerpt: string;
  reason: string;
  status: 'open' | 'reviewed' | 'actioned';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SosAlert {
  id: string;
  senderId: string;
  senderName: string;
  contextType: 'private_chat' | 'circle';
  contextId: string;
  otherUid: string;
  status: 'active' | 'resolved';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PartnerSponsor {
  id: string;
  name: string;
  partnerType: PartnerType;
  sponsorshipType: SponsorshipType;
  circleId: string;
  logoBadge: string;
  thankYouMessage: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PartnerInquiry {
  id: string;
  submittedByUid: string;
  organizationName: string;
  partnerType: PartnerType;
  sponsorshipFocus: SponsorshipType;
  circleId: string;
  contactEmail: string;
  message: string;
  status: 'new' | 'contacted';
  createdAt: unknown;
}

export type AppScreen =
  | 'home'
  | 'private_chat'
  | 'group_circles'
  | 'profile'
  | 'people_need_you'
  | 'guardian_desk'
  | 'support_someone'
  | 'settings';

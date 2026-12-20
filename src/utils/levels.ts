import { CircleId, LevelName, PartnerSponsor } from '../types';

export function computeLevel(totalStars: number): LevelName {
  if (totalStars >= 10000) return 'Guardian';
  if (totalStars >= 3500) return 'Super SOMEONE';
  if (totalStars >= 1000) return 'Group Unlock';
  if (totalStars >= 500) return 'Trusted SOMEONE';
  return 'New SOMEONE';
}

export interface LevelProgress {
  current: number;
  target: number;
  nextLevel: string;
  percent: number;
  isMax: boolean;
}

export function getNextLevelProgress(totalStars: number): LevelProgress {
  if (totalStars < 500) {
    return {
      current: totalStars,
      target: 500,
      nextLevel: 'Trusted',
      percent: Math.min(100, Math.round((totalStars / 500) * 100)),
      isMax: false,
    };
  }
  if (totalStars < 1000) {
    return {
      current: totalStars,
      target: 1000,
      nextLevel: 'Group Unlock',
      percent: Math.min(100, Math.round(((totalStars - 500) / 500) * 100)),
      isMax: false,
    };
  }
  if (totalStars < 3500) {
    return {
      current: totalStars,
      target: 3500,
      nextLevel: 'Super SOMEONE',
      percent: Math.min(100, Math.round(((totalStars - 1000) / 2500) * 100)),
      isMax: false,
    };
  }
  if (totalStars < 10000) {
    return {
      current: totalStars,
      target: 10000,
      nextLevel: 'Guardian',
      percent: Math.min(100, Math.round(((totalStars - 3500) / 6500) * 100)),
      isMax: false,
    };
  }
  return {
    current: totalStars,
    target: 10000,
    nextLevel: 'Guardian',
    percent: 100,
    isMax: true,
  };
}

export const LEVEL_MILESTONES: { name: LevelName; minStars: number; perk: string }[] = [
  { name: 'New SOMEONE', minStars: 0, perk: 'Private 1-to-1 kindness chat, voice notes & 144p video' },
  { name: 'Trusted SOMEONE', minStars: 500, perk: 'Trusted badge & faster priority matching' },
  { name: 'Group Unlock', minStars: 1000, perk: 'Full access to all 6 Support Circles' },
  { name: 'Super SOMEONE', minStars: 3500, perk: 'Golden crown profile, matched first to lonely newcomers, People Who Need You inbox & Reward Account' },
  { name: 'Guardian', minStars: 10000, perk: 'Helps Admin keep SOMEONE safe with mute & remove powers' },
];

export const CIRCLES: { id: CircleId; defaultName: string }[] = [
  { id: 'cant-sleep', defaultName: 'Cant Sleep' },
  { id: 'lonely-tonight', defaultName: 'Lonely Tonight' },
  { id: 'mothers', defaultName: 'Mothers' },
  { id: 'students', defaultName: 'Students' },
  { id: 'pray-with-me', defaultName: 'Pray With Me' },
  { id: 'just-want-to-chat', defaultName: 'Just Want To Chat' },
];

export const DEFAULT_PARTNERS: PartnerSponsor[] = [
  {
    id: 'st-mary-church',
    name: 'St Mary Church',
    partnerType: 'Church',
    sponsorshipType: 'circle',
    circleId: 'pray-with-me',
    logoBadge: 'SMC',
    thankYouMessage: 'May everyone in this room find peace, hope, and a listening heart tonight.',
    isActive: true,
  },
  {
    id: 'kibera-community-school',
    name: 'Hope Valley High School',
    partnerType: 'School',
    sponsorshipType: 'circle',
    circleId: 'students',
    logoBadge: 'HVH',
    thankYouMessage: 'Supporting students with safe evening encouragement and zero-cost peer support.',
    isActive: true,
  },
  {
    id: 'nairobi-metro-university',
    name: 'Metro Open University',
    partnerType: 'University',
    sponsorshipType: 'circle',
    circleId: 'lonely-tonight',
    logoBadge: 'MOU',
    thankYouMessage: 'Proud to sponsor Lonely Tonight so no young person or adult feels forgotten.',
    isActive: true,
  },
  {
    id: 'national-wellness-dept',
    name: 'Ministry of Community Care',
    partnerType: 'Government',
    sponsorshipType: 'data_for_helpers',
    circleId: '',
    logoBadge: 'MCC',
    thankYouMessage: 'Funding low-cost mobile data bundles for Super SOMEONEs who answer late-night calls.',
    isActive: true,
  },
];

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

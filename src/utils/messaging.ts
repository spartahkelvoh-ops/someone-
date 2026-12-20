import { ChatMessage } from '../types';
import { checkMessageSafety } from './safety';

export type MessageDeliveryStatus = 'sending' | 'delivered';

export interface TrackedMessage extends ChatMessage {
  deliveryStatus?: MessageDeliveryStatus;
}

export const LOW_DATA_TEXT_MAX_CHARS = 480;
export const STANDARD_TEXT_MAX_CHARS = 1000;

/**
 * Validates and bounds outgoing chat text so chat stays small-text-only
 * and fast on 2G/3G networks (blocking pasted base64 images or oversized blobs).
 */
export function sanitizeSmallChatText(
  rawText: string,
  lowDataMode = true
): { ok: true; text: string } | { ok: false; reason: string } {
  if (/data:image\//i.test(rawText) || /base64,/i.test(rawText)) {
    return {
      ok: false,
      reason: 'Images and large files cannot be sent in chat. Small text only for fast 2G/3G delivery.',
    };
  }

  const safety = checkMessageSafety(rawText);
  if (!safety.safe) {
    return { ok: false, reason: safety.reason || 'Message blocked for safety.' };
  }

  const maxChars = lowDataMode ? LOW_DATA_TEXT_MAX_CHARS : STANDARD_TEXT_MAX_CHARS;
  const trimmed = rawText.trim();
  if (trimmed.length > maxChars && lowDataMode) {
    return {
      ok: true,
      text: trimmed.slice(0, maxChars),
    };
  }

  return {
    ok: true,
    text: trimmed.slice(0, maxChars),
  };
}

/**
 * Merges Firestore snapshot messages (carrying pending/delivered status)
 * with optimistic local messages so sent messages appear immediately (0ms).
 */
export function mergeMessagesWithPending(
  snapshotMessages: TrackedMessage[],
  optimisticMessages: TrackedMessage[]
): TrackedMessage[] {
  const byId = new Map<string, TrackedMessage>();
  const orderedIds: string[] = [];

  for (const msg of snapshotMessages) {
    if (!byId.has(msg.id)) orderedIds.push(msg.id);
    byId.set(msg.id, {
      ...msg,
      deliveryStatus: msg.deliveryStatus || 'delivered',
    });
  }

  for (const opt of optimisticMessages) {
    if (!byId.has(opt.id)) {
      orderedIds.push(opt.id);
      byId.set(opt.id, {
        ...opt,
        deliveryStatus: opt.deliveryStatus || 'sending',
      });
    }
  }

  return orderedIds.map((id) => byId.get(id)!);
}

/**
 * Computes bar height ratios (0.18..1.0) for the live speaking sound wave meter.
 */
export function computeSoundWaveHeights(levelPercent: number, barCount = 5): number[] {
  const clamped = Math.max(0, Math.min(100, levelPercent));
  const intensity = clamped / 100;
  const profileWeights = [0.55, 0.85, 1.0, 0.82, 0.58, 0.72, 0.48];
  const heights: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const weight = profileWeights[i % profileWeights.length];
    const ratio = clamped <= 2 ? 0.18 : Math.min(1, 0.22 + intensity * 0.78 * weight);
    heights.push(Number(ratio.toFixed(2)));
  }
  return heights;
}

/**
 * Detects 2G / 3G / Save-Data constrained connections via Navigator NetworkInformation API.
 */
export function isSlowNetworkConnection(nav?: {
  connection?: { effectiveType?: string; saveData?: boolean };
}): boolean {
  const conn =
    nav?.connection ||
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as { connection?: { effectiveType?: string; saveData?: boolean } })
          .connection
      : undefined);
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g' || conn.effectiveType === '3g';
}

export interface SafetyCheckResult {
  safe: boolean;
  reason?: string;
}

const UNSAFE_PATTERNS: { regex: RegExp; reason: string }[] = [
  {
    regex: /\b(otp|one[\s-]?time[\s-]?pass|pin\s?code|mpesa\s?pin|atm\s?pin|cvv|bank\s?pin|password|verification\s?code)\b/i,
    reason: 'For your safety, asking for or sharing OTPs, PINs, passwords, or bank codes is blocked.',
  },
  {
    regex: /\b(send\s?nudes|nude\s?pic|sext|sexting|hookup|hook\s?up|be\s?my\s?(girlfriend|boyfriend|lover)|date\s?me|kiss\s?me|onlyfans|sugar\s?(daddy|mummy|mama))\b/i,
    reason: 'SOMEONE is for kindness and friendship only — dating, flirting, and explicit requests are not allowed.',
  },
];

export function checkMessageSafety(text: string): SafetyCheckResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { safe: false, reason: 'Please write a message first.' };
  }
  for (const rule of UNSAFE_PATTERNS) {
    if (rule.regex.test(trimmed)) {
      return { safe: false, reason: rule.reason };
    }
  }
  return { safe: true };
}

export const MAX_PROFILE_PHOTO_KB = 200;
export const MAX_PROFILE_PHOTO_BYTES = MAX_PROFILE_PHOTO_KB * 1024;
const FIRESTORE_SAFE_PHOTO_CHARS = 86000;

export function isUnderMaxPhotoLimit(
  dataUrl: string,
  maxBytes = MAX_PROFILE_PHOTO_BYTES
): boolean {
  if (!dataUrl) return true;
  const approxBytes = Math.round(dataUrl.length * 0.75);
  return approxBytes <= maxBytes;
}

/**
 * Compresses an uploaded/captured image to <=160x160 low-data JPEG (strictly <= 200KB)
 * and blocks inappropriate/nude photos using YCbCr skin-density analysis.
 */
export async function processAndValidateProfileImage(
  file: File
): Promise<{ ok: true; dataUrl: string; sizeKb: number } | { ok: false; error: string }> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Please select a valid image file.' };
  }

  const lowerName = file.name.toLowerCase();
  if (/\b(nude|nsfw|xxx|porn|naked|explicit)\b/i.test(lowerName)) {
    return {
      ok: false,
      error: 'Inappropriate photos are blocked. Please choose a respectful portrait or Avatar.',
    };
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = bitmapUrl;
    });

    const maxSide = 160;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    let w = Math.max(32, Math.round(img.width * scale));
    let h = Math.max(32, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Unable to process image on this device.' };
    }

    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data;

    // YCbCr skin-tone density check to block explicit/nude uploads locally before network transfer
    let skinCount = 0;
    let centerSkinCount = 0;
    let centerTotal = 0;
    const totalPixels = w * h;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = pixels[idx];
        const g = pixels[idx + 1];
        const b = pixels[idx + 2];

        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;

        const isSkin =
          luma > 45 &&
          cb >= 77 &&
          cb <= 127 &&
          cr >= 133 &&
          cr <= 173 &&
          r > g &&
          r > b;

        if (isSkin) {
          skinCount++;
        }

        const inCenter = x > w * 0.2 && x < w * 0.8 && y > h * 0.3 && y < h * 0.9;
        if (inCenter) {
          centerTotal++;
          if (isSkin) centerSkinCount++;
        }
      }
    }

    const overallSkinRatio = skinCount / Math.max(1, totalPixels);
    const centerSkinRatio = centerSkinCount / Math.max(1, centerTotal);

    if (overallSkinRatio > 0.68 || (overallSkinRatio > 0.54 && centerSkinRatio > 0.72)) {
      return {
        ok: false,
        error:
          'This photo was blocked by our safety filter to keep SOMEONE respectful. Please use a clothed headshot or choose an Avatar.',
      };
    }

    let quality = 0.62;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);

    // Step quality down first so file stays <= 200KB (and safe for Firestore doc size)
    while (
      (!isUnderMaxPhotoLimit(dataUrl) || dataUrl.length > FIRESTORE_SAFE_PHOTO_CHARS) &&
      quality > 0.22
    ) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    // If still oversized, scale canvas down cleanly
    while (
      (!isUnderMaxPhotoLimit(dataUrl) || dataUrl.length > FIRESTORE_SAFE_PHOTO_CHARS) &&
      Math.max(w, h) > 64
    ) {
      w = Math.max(48, Math.round(w * 0.75));
      h = Math.max(48, Math.round(h * 0.75));
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(img, 0, 0, w, h);
      dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.3, quality));
    }

    if (!isUnderMaxPhotoLimit(dataUrl)) {
      return {
        ok: false,
        error: 'Photo could not be compressed under 200KB. Please choose a smaller photo or Avatar.',
      };
    }

    return {
      ok: true,
      dataUrl,
      sizeKb: Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)),
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function getSupportedAudioMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function estimateDataSizeKb(str: string): number {
  if (!str) return 0;
  return Math.max(1, Math.round((str.length * 0.75) / 1024));
}

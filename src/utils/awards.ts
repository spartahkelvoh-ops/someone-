import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { computeLevel } from './levels';

export async function awardStarsToUser(params: {
  fromUid: string;
  toUid: string;
  stars: number;
  reason: 'message_help' | 'chat_rating';
  refId: string;
}): Promise<{ awarded: boolean; alreadyGiven?: boolean }> {
  const { fromUid, toUid, stars, reason, refId } = params;
  if (!fromUid || !toUid || fromUid === toUid) return { awarded: false };

  const clampedStars = Math.max(1, Math.min(5, Math.round(stars)));
  const cleanRef = refId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const prefix = reason === 'message_help' ? 'msg' : 'chat';
  const awardId = `${prefix}_${cleanRef}_${fromUid}`.slice(0, 180);

  const awardRef = doc(db, 'star_awards', awardId);
  const targetRef = doc(db, 'users', toUid);

  try {
    const existingAward = await getDoc(awardRef);
    if (existingAward.exists()) {
      return { awarded: false, alreadyGiven: true };
    }

    const targetSnap = await getDoc(targetRef);
    if (!targetSnap.exists()) return { awarded: false };

    const currentStars = Number(targetSnap.data().totalStars || 0);
    const nextStars = currentStars + clampedStars;
    const nextLevel = computeLevel(nextStars);

    const batch = writeBatch(db);
    batch.set(awardRef, {
      id: awardId,
      fromUid,
      toUid,
      stars: clampedStars,
      reason,
      refId: cleanRef,
      createdAt: serverTimestamp(),
    });
    batch.update(targetRef, {
      totalStars: nextStars,
      level: nextLevel,
      lastAwardId: awardId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { awarded: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('already-exists') || msg.includes('Missing or insufficient permissions')) {
      // Check if it was simply already awarded
      try {
        const check = await getDoc(awardRef);
        if (check.exists()) return { awarded: false, alreadyGiven: true };
      } catch {
        // fall through to error handler
      }
    }
    handleFirestoreError(err, OperationType.WRITE, `star_awards/${awardId}`);
  }
}

export async function sendHugToUser(toUid: string): Promise<void> {
  if (!toUid) return;
  const path = `users/${toUid}`;
  try {
    await updateDoc(doc(db, 'users', toUid), {
      totalHugs: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  if (!blockerId || !blockedId || blockerId === blockedId) return;
  const blockId = `${blockerId}_${blockedId}`;
  try {
    await setDoc(doc(db, 'blocks', blockId), {
      id: blockId,
      blockerId,
      blockedId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blocks/${blockId}`);
  }
}

export async function submitSafetyReport(params: {
  reporterId: string;
  reportedUid: string;
  reportedName: string;
  contextType: 'private_chat' | 'circle_message' | 'profile';
  contextId: string;
  messageExcerpt: string;
  reason: string;
}): Promise<void> {
  const reportId = `rep_${Date.now()}_${params.reporterId.slice(0, 8)}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterId: params.reporterId,
      reportedUid: params.reportedUid,
      reportedName: params.reportedName.slice(0, 60),
      contextType: params.contextType,
      contextId: params.contextId.slice(0, 128),
      messageExcerpt: params.messageExcerpt.slice(0, 300),
      reason: params.reason.trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function submitSilentSos(params: {
  senderId: string;
  senderName: string;
  contextType: 'private_chat' | 'circle';
  contextId: string;
  otherUid: string;
}): Promise<void> {
  const alertId = `sos_${Date.now()}_${params.senderId.slice(0, 8)}`;
  try {
    await setDoc(doc(db, 'sos_alerts', alertId), {
      id: alertId,
      senderId: params.senderId,
      senderName: params.senderName.slice(0, 60),
      contextType: params.contextType,
      contextId: params.contextId.slice(0, 128),
      otherUid: params.otherUid.slice(0, 128),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sos_alerts/${alertId}`);
  }
}

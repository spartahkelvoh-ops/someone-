import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Crown, HeartHandshake, Star } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { MatchQueueEntry, UserPublic } from '../types';
import { TEST_MARY_CHAT_ID } from '../utils/testMode';
import { AvatarView, LevelMarker } from './AvatarView';
import { TestMaryCard } from './TestMaryCard';

interface PeopleNeedYouViewProps {
  profile: UserPublic;
  testMode: boolean;
  onConnectChat: (chatId: string) => void;
}

export const PeopleNeedYouView: React.FC<PeopleNeedYouViewProps> = ({
  profile,
  testMode,
  onConnectChat,
}) => {
  const [waitingUsers, setWaitingUsers] = useState<MatchQueueEntry[]>([]);
  const [connectingUid, setConnectingUid] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.currentUser) {
      setWaitingUsers([]);
      return;
    }
    const q = query(
      collection(db, 'match_queue'),
      where('status', '==', 'waiting'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MatchQueueEntry)
          .filter((entry) => entry.uid !== profile.uid)
          // Match new lonely people (< 500 stars) first!
          .sort((a, b) => a.totalStars - b.totalStars);
        setWaitingUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'match_queue')
    );
    return unsub;
  }, [profile.uid]);

  const handleAnswerCall = async (peer: MatchQueueEntry) => {
    setConnectingUid(peer.uid);
    const chatId = `sup_${Date.now()}_${profile.uid.slice(0, 6)}_${peer.uid.slice(0, 6)}`;
    try {
      const peerSnap = await getDoc(doc(db, 'users', peer.uid));
      const peerPicture = peerSnap.exists() ? String(peerSnap.data().profilePicture || '') : '';

      let created = false;
      await runTransaction(db, async (tx) => {
        const qRef = doc(db, 'match_queue', peer.uid);
        const qSnap = await tx.get(qRef);
        if (!qSnap.exists() || qSnap.data().status !== 'waiting') return;

        tx.set(doc(db, 'private_chats', chatId), {
          id: chatId,
          participantIds: [profile.uid, peer.uid],
          userAId: profile.uid,
          userAName: profile.name,
          userAAvatar: profile.avatarId,
          userAPicture: profile.profilePicture || '',
          userALevel: profile.level,
          userALang: profile.language,
          userBId: peer.uid,
          userBName: peer.name,
          userBAvatar: peer.avatarId,
          userBPicture: peerPicture,
          userBLevel: peer.level,
          userBLang: peer.language,
          status: 'active',
          endedBy: '',
          source: 'super_inbox',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(qRef, {
          status: 'matched',
          matchedChatId: chatId,
          matchedWithUid: profile.uid,
          updatedAt: serverTimestamp(),
        });
        created = true;
      });

      if (created) {
        onConnectChat(chatId);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `private_chats/${chatId}`);
    } finally {
      setConnectingUid(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-gradient-to-br from-amber-50 via-white to-amber-50/40 border border-amber-300 rounded-2xl p-6 space-y-2">
        <h1 className="text-2xl font-bold text-[#18181B] flex items-center gap-2">
          <Crown className="w-6 h-6 text-amber-500" />
          <span>People Who Need You</span>
        </h1>
        <p className="text-sm text-[#52525B]">
          As a Super SOMEONE, new lonely people waiting for someone kind appear here first so you can comfort them right away.
        </p>
      </div>

      {waitingUsers.length === 0 ? (
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E0D8] rounded-2xl p-8 text-center space-y-2">
            <HeartHandshake className="w-8 h-8 text-[#0F5C5B] mx-auto" />
            <p className="text-base font-semibold text-[#18181B]">
              No one online now. Please wait or invite a friend.
            </p>
            <p className="text-xs text-[#52525B]">
              Anyone who presses Private Chat and needs a kind listener will appear here immediately.
            </p>
          </div>
          {testMode && (
            <TestMaryCard
              actionLabel="Talk & Comfort Test Mary"
              onStartChat={() => onConnectChat(TEST_MARY_CHAT_ID)}
            />
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {waitingUsers.map((person) => (
            <div
              key={person.uid}
              className="bg-white border border-[#E5E0D8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <AvatarView
                  name={person.name}
                  avatarId={person.avatarId}
                  level={person.level}
                  size="md"
                />
                <div>
                  <p className="text-base font-semibold text-[#18181B]">{person.name}</p>
                  <div className="flex items-center gap-2 text-xs text-[#52525B]">
                    <LevelMarker level={person.level} />
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      · <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                      {person.totalStars}
                    </span>
                    <span>· {person.language.toUpperCase()}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={connectingUid === person.uid}
                onClick={() => handleAnswerCall(person)}
                className="min-h-[44px] px-5 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors disabled:opacity-60"
              >
                {connectingUid === person.uid ? 'Connecting...' : 'Talk & Comfort Now'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

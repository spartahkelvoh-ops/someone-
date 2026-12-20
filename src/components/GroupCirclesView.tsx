import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Ban,
  Building2,
  Check,
  CheckCheck,
  Flag,
  Heart,
  Lock,
  MessageSquarePlus,
  Mic,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, db, handleFirestoreError, OperationType } from '../firebase';
import { formatStr, FROM_PREFIX, HUG_PHRASES, t } from '../i18n';
import {
  ChatMessage,
  CircleId,
  LanguageCode,
  PartnerSponsor,
  UserPublic,
} from '../types';
import {
  awardStarsToUser,
  blockUser,
  sendHugToUser,
  submitSilentSos,
} from '../utils/awards';
import { CIRCLES, getTodayDateKey } from '../utils/levels';
import {
  isSlowNetworkConnection,
  LOW_DATA_TEXT_MAX_CHARS,
  mergeMessagesWithPending,
  sanitizeSmallChatText,
  STANDARD_TEXT_MAX_CHARS,
  TrackedMessage,
} from '../utils/messaging';
import {
  estimateDataSizeKb,
  getSupportedAudioMimeType,
} from '../utils/safety';
import {
  buildInitialTestMaryMessages,
  buildTestMaryReply,
  getEmptyQueueNotice,
  TEST_MARY,
  TEST_MARY_CHAT_ID,
} from '../utils/testMode';
import { AvatarView, LevelMarker } from './AvatarView';
import { HugOverlay } from './HugOverlay';
import { MicTestWidget, SpeakerToggleButton } from './MediaPrepModal';
import { ReportModal } from './ReportModal';

interface GroupCirclesViewProps {
  profile: UserPublic;
  userEmail: string;
  dataSaver: boolean;
  testMode: boolean;
  speakerEnabled: boolean;
  partners: PartnerSponsor[];
  onToggleSpeaker: () => void;
  onOpenPrivateChat: (chatId: string) => void;
  onGoToPrivateMatch: () => void;
}

export const GroupCirclesView: React.FC<GroupCirclesViewProps> = ({
  profile,
  userEmail,
  dataSaver,
  testMode,
  speakerEnabled,
  partners,
  onToggleSpeaker,
  onOpenPrivateChat,
  onGoToPrivateMatch,
}) => {
  const copy = t(profile.language);
  const isLocalOnly = !auth.currentUser;
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL;
  const isGuardianOrAdmin = isAdmin || profile.totalStars >= 10000;
  const isUnlocked = isAdmin || profile.totalStars >= 1000 || (testMode && isLocalOnly);

  const [selectedCircle, setSelectedCircle] = useState<CircleId | null>(null);
  const [onlineCounts, setOnlineCounts] = useState<Record<CircleId, number>>({
    'cant-sleep': 0,
    'lonely-tonight': 0,
    mothers: 0,
    students: 0,
    'pray-with-me': 0,
    'just-want-to-chat': 0,
  });

  const lowDataActive = dataSaver || isSlowNetworkConnection();
  const [snapshotMessages, setSnapshotMessages] = useState<TrackedMessage[]>([]);
  const [optimisticMessages, setOptimisticMessages] = useState<TrackedMessage[]>([]);
  const messages = mergeMessagesWithPending(snapshotMessages, optimisticMessages);
  const [loadedVoiceIds, setLoadedVoiceIds] = useState<Record<string, boolean>>({});
  const [loadedPhotoUids, setLoadedPhotoUids] = useState<Record<string, boolean>>({});
  const [textInput, setTextInput] = useState('');
  const [safetyWarning, setSafetyWarning] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [showMicCheck, setShowMicCheck] = useState(false);

  // Voice note recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Member profile modal ("Ask to Talk Privately", Mute, Ban)
  const [inspectMember, setInspectMember] = useState<UserPublic | null>(null);
  const [requestStatusMsg, setRequestStatusMsg] = useState('');
  const [alreadyAskedToday, setAlreadyAskedToday] = useState(false);

  // Report modal
  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    name: string;
    excerpt: string;
  } | null>(null);

  // Hug & SOS gestures
  const [hugBanner, setHugBanner] = useState<{
    visible: boolean;
    senderName: string;
    targetLang: LanguageCode;
  }>({ visible: false, senderName: '', targetLang: profile.language });
  const seenHugIdsRef = useRef<Set<string>>(new Set());
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const lastMsgTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 3200);
  };

  // Subscribe to online presence counts for all 6 Circles when viewing directory
  useEffect(() => {
    if (!isUnlocked || selectedCircle) return;
    if (!auth.currentUser) {
      const fakeCount = testMode ? 1 : 0;
      setOnlineCounts({
        'cant-sleep': fakeCount,
        'lonely-tonight': fakeCount,
        mothers: fakeCount,
        students: fakeCount,
        'pray-with-me': fakeCount,
        'just-want-to-chat': fakeCount,
      });
      return;
    }

    const unsubs = CIRCLES.map((c) => {
      const q = query(
        collection(db, 'circles', c.id, 'presence'),
        where('isOnline', '==', true),
        limit(100)
      );
      return onSnapshot(
        q,
        (snap) => {
          setOnlineCounts((prev) => ({ ...prev, [c.id]: snap.size }));
        },
        () => {
          // ignore transient count error
        }
      );
    });
    return () => unsubs.forEach((u) => u());
  }, [isUnlocked, selectedCircle, testMode]);

  // Inside selected Circle: register presence + listen to messages & count
  useEffect(() => {
    if (!isUnlocked || !selectedCircle) return;
    seenHugIdsRef.current.clear();
    setOptimisticMessages([]);

    if (!auth.currentUser) {
      setOnlineCounts((prev) => ({ ...prev, [selectedCircle]: testMode ? 1 : 0 }));
      setSnapshotMessages(
        testMode
          ? buildInitialTestMaryMessages(selectedCircle).map((m) => ({
              ...m,
              deliveryStatus: 'delivered',
            }))
          : []
      );
      return;
    }

    const presenceRef = doc(db, 'circles', selectedCircle, 'presence', profile.uid);
    void setDoc(presenceRef, {
      uid: profile.uid,
      name: profile.name,
      level: profile.level,
      totalStars: profile.totalStars,
      avatarId: profile.avatarId,
      isOnline: true,
      lastSeenAt: serverTimestamp(),
    }).catch((err) => console.error('Firestore circle presence write issue:', err));

    const presenceQuery = query(
      collection(db, 'circles', selectedCircle, 'presence'),
      where('isOnline', '==', true),
      limit(100)
    );
    const unsubPresence = onSnapshot(
      presenceQuery,
      (snap) => {
        setOnlineCounts((prev) => ({ ...prev, [selectedCircle]: snap.size }));
      },
      (err) => console.error('Firestore circle presence list issue:', err)
    );

    const msgQuery = query(
      collection(db, 'circles', selectedCircle, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(lowDataActive ? 35 : 70)
    );
    const unsubMsgs = onSnapshot(
      msgQuery,
      { includeMetadataChanges: true },
      (snap) => {
        const list: TrackedMessage[] = snap.docs.map((d) => ({
          ...(d.data() as ChatMessage),
          deliveryStatus: d.metadata.hasPendingWrites ? 'sending' : 'delivered',
        }));
        setSnapshotMessages(list);

        const settledIds = new Set(
          list.filter((m) => m.deliveryStatus === 'delivered').map((m) => m.id)
        );
        if (settledIds.size > 0) {
          setOptimisticMessages((prev) => prev.filter((m) => !settledIds.has(m.id)));
        }

        const latest = list[list.length - 1];
        if (
          latest &&
          latest.type === 'hug' &&
          latest.senderId !== profile.uid &&
          !seenHugIdsRef.current.has(latest.id)
        ) {
          seenHugIdsRef.current.add(latest.id);
          setHugBanner({
            visible: true,
            senderName: latest.senderName,
            targetLang: profile.language,
          });
          window.setTimeout(() => {
            setHugBanner((prev) => ({ ...prev, visible: false }));
          }, 3000);
        }
      },
      (err) => console.error('Firestore circle messages list issue:', err)
    );

    return () => {
      unsubPresence();
      unsubMsgs();
      void deleteDoc(presenceRef).catch(() => {});
    };
  }, [isUnlocked, selectedCircle, profile.uid, testMode, lowDataActive]);

  useEffect(() => {
    const el = messageListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const getSponsorForCircle = (cid: CircleId): PartnerSponsor | undefined =>
    partners.find((p) => p.isActive && p.sponsorshipType === 'circle' && p.circleId === cid);

  // Locked Screen (< 1000 stars)
  if (!isUnlocked) {
    const pct = Math.min(100, Math.round((profile.totalStars / 1000) * 100));
    return (
      <div className="max-w-xl mx-auto bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F1EFEA] flex items-center justify-center">
          <Lock className="w-7 h-7 text-[#0F5C5B]" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-[#18181B]">{copy.groupChat}</h1>
          <p className="text-base font-semibold text-[#0F5C5B]">
            {formatStr(copy.lockedGroupText, { stars: profile.totalStars })}
          </p>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Earn stars through kind 1-to-1 conversations in Private Chat and helpful messages.
          </p>
        </div>

        <div className="w-full h-3 bg-[#E5E0D8] rounded-full overflow-hidden">
          <div className="h-full bg-[#0F5C5B] rounded-full" style={{ width: `${pct}%` }} />
        </div>

        <button
          type="button"
          onClick={onGoToPrivateMatch}
          className="w-full min-h-[48px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors"
        >
          {copy.privateChat}
        </button>
      </div>
    );
  }

  // Circles Directory
  if (!selectedCircle) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-[#18181B]">{copy.circlesTitle}</h1>
            <p className="text-sm text-[#52525B]">{copy.circlesSubtitle}</p>
          </div>
          <SpeakerToggleButton speakerEnabled={speakerEnabled} onToggle={onToggleSpeaker} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CIRCLES.map((c) => {
            const sponsor = getSponsorForCircle(c.id);
            const count = onlineCounts[c.id] || 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCircle(c.id)}
                className="text-left bg-white border border-[#E5E0D8] hover:border-[#0F5C5B] rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-[#18181B]">
                      {copy.circleNames[c.id]}
                    </h2>
                    <span className="text-xs font-semibold text-[#0F5C5B] tabular-nums inline-flex items-center gap-1 whitespace-nowrap">
                      <Users className="w-3.5 h-3.5" />
                      {formatStr(copy.onlineCount, { count })}
                    </span>
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {copy.circleDescs[c.id]}
                  </p>
                </div>

                {sponsor && (
                  <div className="pt-3 border-t border-[#F1EFEA] flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-[#0F5C5B]/10 text-[#0F5C5B] text-[11px] font-bold flex items-center justify-center shrink-0">
                      {sponsor.logoBadge}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#18181B] truncate">
                        {formatStr(copy.supportedBy, { partner: sponsor.name })}
                      </p>
                      <p className="text-[10px] text-[#71717A] truncate">
                        {sponsor.partnerType} Partner
                      </p>
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Inside Circle Chat Room
  const activeSponsor = getSponsorForCircle(selectedCircle);
  const currentOnlineCount = onlineCounts[selectedCircle] || 0;
  const realOthersCount = isLocalOnly ? 0 : Math.max(0, currentOnlineCount - 1);
  const emptyCircleNotice = getEmptyQueueNotice(realOthersCount);

  const postCircleMessage = (payload: {
    type: ChatMessage['type'];
    text: string;
    audioData?: string;
    audioDurationSec?: number;
    targetLang?: string;
  }) => {
    if (profile.isMuted) {
      setSafetyWarning('Your account is currently muted in Circles by a Guardian or Admin.');
      return;
    }
    const msgId = `cm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const optimisticMsg: TrackedMessage = {
      id: msgId,
      senderId: profile.uid,
      senderName: profile.name,
      senderAvatarId: profile.avatarId,
      senderPicture: '',
      senderLevel: profile.level,
      type: payload.type,
      text: payload.text,
      audioData: payload.audioData || '',
      audioDurationSec: payload.audioDurationSec || 0,
      targetLang: payload.targetLang || '',
      helpedCount: 0,
      createdAt: null,
      deliveryStatus: 'sending',
    };
    setOptimisticMessages((prev) => [...prev, optimisticMsg]);

    if (!auth.currentUser) {
      window.setTimeout(() => {
        setOptimisticMessages((prev) => prev.filter((m) => m.id !== msgId));
        setSnapshotMessages((prev) => [
          ...prev,
          { ...optimisticMsg, deliveryStatus: 'delivered' },
        ]);
      }, 140);

      if (testMode) {
        window.setTimeout(() => {
          const replyText = buildTestMaryReply(payload.text, payload.type);
          const replyMsg: TrackedMessage = {
            id: `cm_tm_${Date.now()}`,
            senderId: TEST_MARY.uid,
            senderName: TEST_MARY.name,
            senderAvatarId: TEST_MARY.avatarId,
            senderPicture: TEST_MARY.profilePicture,
            senderLevel: TEST_MARY.level,
            type: 'text',
            text: replyText,
            audioData: '',
            audioDurationSec: 0,
            targetLang: 'en',
            helpedCount: 0,
            createdAt: null,
            deliveryStatus: 'delivered',
          };
          setSnapshotMessages((prev) => [...prev, replyMsg]);
        }, 420);
      }
      return;
    }

    // Write immediately to Firestore persistent cache without blocking UI on server
    void setDoc(doc(db, 'circles', selectedCircle, 'messages', msgId), {
      id: msgId,
      senderId: profile.uid,
      senderName: profile.name,
      senderAvatarId: profile.avatarId,
      senderPicture: '',
      senderLevel: profile.level,
      type: payload.type,
      text: payload.text,
      audioData: payload.audioData || '',
      audioDurationSec: payload.audioDurationSec || 0,
      targetLang: payload.targetLang || '',
      helpedCount: 0,
      createdAt: serverTimestamp(),
    }).catch((err) => {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== msgId));
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `circles/${selectedCircle}/messages/${msgId}`
      );
    });
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    setSafetyWarning('');
    const check = sanitizeSmallChatText(textInput, lowDataActive);
    if (!check.ok) {
      setSafetyWarning(check.reason);
      return;
    }
    setTextInput('');
    postCircleMessage({ type: 'text', text: check.text });
  };

  const startVoiceRecording = async () => {
    setSafetyWarning('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 },
      });
      const mimeType = getSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 14000,
      });
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const blob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || '');
          if (dataUrl.length > 175000) {
            setSafetyWarning('Voice note too long for low-data mode. Keep under 20s.');
            return;
          }
          await postCircleMessage({
            type: 'voice',
            text: `Voice note (${recordingSec}s)`,
            audioData: dataUrl,
            audioDurationSec: Math.max(1, recordingSec),
          });
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSec(1);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => {
          if (s >= 22) {
            recorder.stop();
            setIsRecording(false);
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setSafetyWarning('Microphone permission is needed to record a low-data voice note.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleCanvasTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);

    tapTimerRef.current = window.setTimeout(async () => {
      const taps = tapCountRef.current;
      tapCountRef.current = 0;

      if (taps === 2) {
        setHugBanner({
          visible: true,
          senderName: profile.name,
          targetLang: profile.language,
        });
        window.setTimeout(() => {
          setHugBanner((prev) => ({ ...prev, visible: false }));
        }, 3000);

        await postCircleMessage({
          type: 'hug',
          text: `${HUG_PHRASES[profile.language]} — ${FROM_PREFIX[profile.language]} ${profile.name}`,
          targetLang: profile.language,
        });
      } else if (taps >= 3) {
        if (!auth.currentUser) {
          showToast(copy.silentSosSent);
          return;
        }
        await submitSilentSos({
          senderId: profile.uid,
          senderName: profile.name,
          contextType: 'circle',
          contextId: selectedCircle,
          otherUid: '',
        });
        showToast(copy.silentSosSent);
      }
    }, 320);
  };

  const handleMessageDoubleTap = async (msg: ChatMessage) => {
    if (msg.senderId === profile.uid) return;
    const now = Date.now();
    if (lastMsgTapRef.current.id === msg.id && now - lastMsgTapRef.current.time < 380) {
      lastMsgTapRef.current = { id: '', time: 0 };
      if (!auth.currentUser || msg.senderId === TEST_MARY.uid) {
        setSnapshotMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id ? { ...m, helpedCount: (m.helpedCount || 0) + 1 } : m
          )
        );
        showToast(`${copy.helpedMeBadge} (+1 Star to ${msg.senderName})`);
        return;
      }
      const res = await awardStarsToUser({
        fromUid: profile.uid,
        toUid: msg.senderId,
        stars: 1,
        reason: 'message_help',
        refId: msg.id,
      });
      if (res.awarded) {
        await sendHugToUser(msg.senderId).catch(() => {});
        await updateDoc(doc(db, 'circles', selectedCircle, 'messages', msg.id), {
          helpedCount: (msg.helpedCount || 0) + 1,
        }).catch(() => {});
        showToast(`${copy.helpedMeBadge} (+1 Star to ${msg.senderName})`);
      }
    } else {
      lastMsgTapRef.current = { id: msg.id, time: now };
    }
  };

  const openMemberProfile = async (uid: string) => {
    setRequestStatusMsg('');
    setAlreadyAskedToday(false);

    if (uid === TEST_MARY.uid) {
      setInspectMember(TEST_MARY);
      return;
    }

    if (!auth.currentUser) {
      setInspectMember(profile);
      return;
    }

    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return;
      const member = snap.data() as UserPublic;
      setInspectMember(member);

      if (uid !== profile.uid) {
        const dateKey = getTodayDateKey();
        const reqId = `${profile.uid}_${uid}_${dateKey}`;
        const existingReq = await getDoc(doc(db, 'private_requests', reqId));
        if (existingReq.exists()) {
          setAlreadyAskedToday(true);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  };

  const handleAskPrivateTalk = async () => {
    if (!inspectMember || inspectMember.uid === profile.uid) return;
    if (inspectMember.uid === TEST_MARY.uid) {
      setInspectMember(null);
      onOpenPrivateChat(TEST_MARY_CHAT_ID);
      return;
    }
    if (!auth.currentUser) return;

    const dateKey = getTodayDateKey();
    const reqId = `${profile.uid}_${inspectMember.uid}_${dateKey}`;

    try {
      await setDoc(doc(db, 'private_requests', reqId), {
        id: reqId,
        senderId: profile.uid,
        senderName: profile.name,
        senderLevel: profile.level,
        senderStars: profile.totalStars,
        recipientId: inspectMember.uid,
        recipientName: inspectMember.name,
        circleId: selectedCircle,
        dateKey,
        status: 'pending',
        chatId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAlreadyAskedToday(true);
      setRequestStatusMsg(copy.requestSentToday);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `private_requests/${reqId}`);
    }
  };

  const handleMuteOrBanMember = async (action: 'mute' | 'ban') => {
    if (!inspectMember || !isGuardianOrAdmin || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'users', inspectMember.uid), {
        ...(action === 'mute' ? { isMuted: !inspectMember.isMuted } : { isBanned: true }),
        updatedAt: serverTimestamp(),
      });
      setInspectMember((prev) =>
        prev
          ? {
              ...prev,
              isMuted: action === 'mute' ? !prev.isMuted : prev.isMuted,
              isBanned: action === 'ban' ? true : prev.isBanned,
            }
          : null
      );
      showToast(
        action === 'mute'
          ? `${inspectMember.name} mute status updated.`
          : `${inspectMember.name} removed from SOMEONE.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${inspectMember.uid}`);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100dvh-136px)] min-h-[460px] bg-white border border-[#E5E0D8] rounded-2xl overflow-hidden">
      <HugOverlay
        visible={hugBanner.visible}
        senderName={hugBanner.senderName}
        targetLang={hugBanner.targetLang}
      />

      {/* Circle Header */}
      <div className="px-4 py-3 border-b border-[#E5E0D8] bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSelectedCircle(null)}
            aria-label="Back to Circles"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#E5E0D8]"
          >
            <ArrowLeft className="w-5 h-5 text-[#18181B]" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-[#18181B] truncate">
              {copy.circleNames[selectedCircle]}
            </h1>
            <p className="text-xs text-[#0F5C5B] font-medium tabular-nums">
              {formatStr(copy.onlineCount, { count: Math.max(currentOnlineCount, testMode ? 1 : 0) })} · Unlimited members
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <SpeakerToggleButton
            speakerEnabled={speakerEnabled}
            onToggle={onToggleSpeaker}
            compact
          />
          <button
            type="button"
            onClick={() => setShowMicCheck((v) => !v)}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
              showMicCheck
                ? 'bg-[#0F5C5B] text-white border-[#0F5C5B]'
                : 'bg-white text-[#18181B] border-[#E5E0D8] hover:bg-[#F1EFEA]'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span className="hidden sm:inline">Test My Mic</span>
          </button>
        </div>
      </div>

      {showMicCheck && (
        <div className="px-4 py-3 border-b border-[#E5E0D8] bg-white">
          <MicTestWidget />
        </div>
      )}

      {/* Partner Sponsorship Banner */}
      {activeSponsor && (
        <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-[#E5E0D8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#0F5C5B] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {activeSponsor.logoBadge}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#18181B] truncate">
                {formatStr(copy.supportedBy, { partner: activeSponsor.name })}
              </p>
              <p className="text-[11px] text-[#52525B] truncate">
                {activeSponsor.thankYouMessage}
              </p>
            </div>
          </div>
          <Building2 className="w-4 h-4 text-[#0F5C5B] shrink-0" />
        </div>
      )}

      {emptyCircleNotice && (
        <div className="px-4 py-2 border-b border-[#E5E0D8] bg-[#FAF9F7] text-xs text-[#52525B] flex flex-wrap items-center justify-between gap-2">
          <span>{emptyCircleNotice}</span>
          {testMode && (
            <button
              type="button"
              onClick={() => onOpenPrivateChat(TEST_MARY_CHAT_ID)}
              className="text-xs font-semibold text-[#0F5C5B] underline underline-offset-2"
            >
              Chat privately with Test Mary
            </button>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div
        ref={messageListRef}
        onClick={handleCanvasTap}
        className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 bg-[#FAF9F7]"
      >
        {messages.map((msg) => {
          const isMe = msg.senderId === profile.uid;
          const voiceLoaded = !dataSaver || !!loadedVoiceIds[msg.id];
          const photoLoaded = msg.senderId === TEST_MARY.uid || !dataSaver || !!loadedPhotoUids[msg.senderId];

          if (msg.type === 'hug') {
            return (
              <div key={msg.id} className="flex justify-center">
                <div className="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 flex items-center gap-2">
                  <Heart className="w-3.5 h-3.5 text-rose-600 fill-rose-600" />
                  <span>{msg.text}</span>
                </div>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              onClick={(e) => {
                e.stopPropagation();
                void handleMessageDoubleTap(msg);
              }}
              className="bg-white border border-[#E5E0D8] rounded-2xl p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void openMemberProfile(msg.senderId);
                  }}
                  className="flex items-center gap-2.5 text-left hover:opacity-80 min-w-0"
                >
                  <AvatarView
                    name={msg.senderName}
                    avatarId={msg.senderAvatarId}
                    profilePicture={msg.senderPicture}
                    level={msg.senderLevel}
                    size="sm"
                    showPhoto={photoLoaded}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#18181B] truncate underline-offset-2 hover:underline">
                      {msg.senderName} {isMe ? '(You)' : ''}
                    </p>
                    <LevelMarker level={msg.senderLevel} />
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {dataSaver && msg.senderPicture && !photoLoaded && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLoadedPhotoUids((p) => ({ ...p, [msg.senderId]: true }));
                      }}
                      className="min-h-[36px] px-2 text-[11px] font-medium text-[#0F5C5B] underline"
                    >
                      Photo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setReportTarget({
                        uid: msg.senderId,
                        name: msg.senderName,
                        excerpt: msg.text,
                      });
                    }}
                    title={copy.report}
                    aria-label={`${copy.report} ${msg.senderName}`}
                    className="min-h-[36px] px-2 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 flex items-center gap-1"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{copy.report}</span>
                  </button>
                  {isGuardianOrAdmin && auth.currentUser && (
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await deleteDoc(
                          doc(db, 'circles', selectedCircle, 'messages', msg.id)
                        );
                      }}
                      aria-label="Remove message"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F1EFEA]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {msg.type === 'voice' ? (
                voiceLoaded && msg.audioData ? (
                  <div className="space-y-1">
                    <span className="text-xs text-[#52525B]">
                      {msg.text} · {estimateDataSizeKb(msg.audioData)} KB
                    </span>
                    <audio
                      controls
                      preload="none"
                      muted={!speakerEnabled}
                      src={msg.audioData}
                      className="w-full h-9"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLoadedVoiceIds((prev) => ({ ...prev, [msg.id]: true }));
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center gap-2"
                  >
                    <Volume2 className="w-4 h-4 text-[#0F5C5B]" />
                    <span>
                      {copy.tapToLoadVoice} · {estimateDataSizeKb(msg.audioData)} KB
                    </span>
                  </button>
                )
              ) : (
                <p className="text-sm text-[#18181B] leading-relaxed whitespace-pre-wrap break-words">
                  {msg.text}
                </p>
              )}

              <div className="flex items-center justify-between text-[11px] text-[#71717A]">
                <span>Tap name for profile · Double tap message for +1 Star</span>
                <div className="flex items-center gap-2">
                  {isMe && (
                    <span className="inline-flex items-center gap-1 font-medium text-[#52525B]">
                      {msg.deliveryStatus === 'sending' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#71717A]" />
                          <span>Sending</span>
                        </>
                      ) : (
                        <>
                          <CheckCheck className="w-3.5 h-3.5 text-[#0F5C5B]" />
                          <span>Delivered</span>
                        </>
                      )}
                    </span>
                  )}
                  {msg.helpedCount > 0 && (
                    <span className="text-rose-700 font-medium inline-flex items-center gap-1">
                      <Heart className="w-3 h-3 fill-current" />
                      {msg.helpedCount}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {(safetyWarning || toastMsg) && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center gap-2 ${
            safetyWarning ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{safetyWarning || toastMsg}</span>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSendText}
        className="p-3 border-t border-[#E5E0D8] bg-white flex items-center gap-2"
      >
        {!isRecording ? (
          <button
            type="button"
            onClick={startVoiceRecording}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center justify-center gap-1.5 shrink-0"
          >
            <Mic className="w-4 h-4 text-[#0F5C5B]" />
            <span className="hidden sm:inline">{copy.holdOrTapVoice}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopVoiceRecording}
            className="min-h-[44px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>
              {copy.stopVoice} ({recordingSec}s)
            </span>
          </button>
        )}

        <input
          type="text"
          value={textInput}
          maxLength={lowDataActive ? LOW_DATA_TEXT_MAX_CHARS : STANDARD_TEXT_MAX_CHARS}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={copy.sendMessagePlaceholder}
          className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
        />

        <button
          type="submit"
          disabled={!textInput.trim()}
          className="min-h-[44px] px-4 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] disabled:opacity-50 flex items-center gap-1.5 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{copy.send}</span>
        </button>
      </form>

      {/* Member Profile & Private Connect Modal */}
      {inspectMember && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E5E0D8] p-6 space-y-5">
            <div className="flex items-center gap-4">
              <AvatarView
                name={inspectMember.name}
                avatarId={inspectMember.avatarId}
                profilePicture={inspectMember.profilePicture}
                level={inspectMember.level}
                size="lg"
                showPhoto={inspectMember.uid === TEST_MARY.uid || !dataSaver}
              />
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-[#18181B] truncate">
                  {inspectMember.name}
                </h3>
                <LevelMarker level={inspectMember.level} stars={inspectMember.totalStars} />
                <p className="mt-1 text-xs text-[#52525B] tabular-nums">
                  {inspectMember.totalStars.toLocaleString()} stars · {inspectMember.totalHugs.toLocaleString()} hugs
                </p>
              </div>
            </div>

            {inspectMember.uid !== profile.uid && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={alreadyAskedToday}
                  onClick={handleAskPrivateTalk}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] disabled:bg-[#E5E0D8] disabled:text-[#52525B] flex items-center justify-center gap-2"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>
                    {inspectMember.uid === TEST_MARY.uid
                      ? 'Chat Privately with Test Mary'
                      : alreadyAskedToday
                      ? copy.alreadyRequestedToday
                      : copy.askPrivateTalk}
                  </span>
                </button>

                {requestStatusMsg && (
                  <p className="text-xs font-medium text-emerald-700 text-center">
                    {requestStatusMsg}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (auth.currentUser && inspectMember.uid !== TEST_MARY.uid) {
                        await blockUser(profile.uid, inspectMember.uid);
                      }
                      setInspectMember(null);
                      showToast(`${inspectMember.name} blocked.`);
                    }}
                    className="min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 flex items-center justify-center gap-1.5"
                  >
                    <Ban className="w-4 h-4" />
                    <span>{copy.block}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const m = inspectMember;
                      setInspectMember(null);
                      setReportTarget({ uid: m.uid, name: m.name, excerpt: '' });
                    }}
                    className="min-h-[44px] rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-xs font-semibold text-[#18181B] flex items-center justify-center gap-1.5"
                  >
                    <Flag className="w-4 h-4 text-rose-600" />
                    <span>{copy.report}</span>
                  </button>
                </div>

                {isGuardianOrAdmin && auth.currentUser && inspectMember.uid !== TEST_MARY.uid && (
                  <div className="pt-3 border-t border-[#E5E0D8] space-y-2">
                    <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Guardian / Admin Controls</span>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleMuteOrBanMember('mute')}
                        className="min-h-[44px] rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 flex items-center justify-center gap-1.5"
                      >
                        <VolumeX className="w-4 h-4" />
                        <span>{inspectMember.isMuted ? 'Unmute' : copy.muteUser}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMuteOrBanMember('ban')}
                        className="min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Ban className="w-4 h-4" />
                        <span>{copy.banUser}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setInspectMember(null)}
              className="w-full min-h-[44px] rounded-xl bg-[#F1EFEA] text-sm font-semibold text-[#18181B]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {reportTarget && (
        <ReportModal
          reporterId={profile.uid}
          reportedUid={reportTarget.uid}
          reportedName={reportTarget.name}
          contextType="circle_message"
          contextId={selectedCircle}
          messageExcerpt={reportTarget.excerpt}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => {
            setReportTarget(null);
            showToast('Report submitted to Admin & Guardians.');
          }}
        />
      )}
    </div>
  );
};

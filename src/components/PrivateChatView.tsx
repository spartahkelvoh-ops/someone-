import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Ban,
  Check,
  CheckCheck,
  Flag,
  Heart,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Share2,
  ShieldAlert,
  SkipForward,
  Square,
  Star,
  Video,
  Volume2,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { formatStr, FROM_PREFIX, HUG_PHRASES, t } from '../i18n';
import { ChatMessage, LanguageCode, PrivateChat, UserPublic, VideoSignal } from '../types';
import { awardStarsToUser, blockUser, sendHugToUser, submitSilentSos } from '../utils/awards';
import {
  buildJitsiConfigOverwrite,
  buildJitsiDirectUrl,
  buildJitsiInterfaceConfigOverwrite,
  buildJitsiRoomName,
  extractJitsiRoomName,
  getJitsiResolution,
  JITSI_DOMAIN,
  JitsiMeetApiInstance,
  loadJitsiExternalApiScript,
  shouldAutoSwitchToVoiceOnly,
  VIDEO_FAIL_TIMEOUT_MS,
  VIDEO_FAILED_VOICE_MESSAGE,
} from '../utils/jitsiRoom';
import {
  isSlowNetworkConnection,
  LOW_DATA_TEXT_MAX_CHARS,
  mergeMessagesWithPending,
  sanitizeSmallChatText,
  STANDARD_TEXT_MAX_CHARS,
  TrackedMessage,
} from '../utils/messaging';
import { estimateDataSizeKb, getSupportedAudioMimeType } from '../utils/safety';
import {
  buildInitialTestMaryMessages,
  buildTestMaryReply,
  computeMicLevelPercent,
  getEmptyQueueNotice,
  TEST_MARY,
  TEST_MARY_CHAT_ID,
} from '../utils/testMode';
import {
  CallConnectionStatus,
  CameraFacing,
  formatVideoQualityLabel,
  getNextVideoQuality,
  getRemoteCameraStatus,
  getVideoConstraints,
  INITIAL_CALL_QUALITY,
  isFrameLumaDark,
  markMediaPermissionsAllowed,
  parseVideoModeSignal,
  shouldShowWaitingForRemoteVideo,
  VideoQuality,
} from '../utils/videoCall';
import { AvatarView, LevelMarker } from './AvatarView';
import { HugOverlay } from './HugOverlay';
import { MicTestWidget, SoundWaveMeter, SpeakerToggleButton } from './MediaPrepModal';
import { ReportModal } from './ReportModal';
import { TestMaryCard } from './TestMaryCard';
import { VideoCallStage } from './VideoCallStage';

interface PrivateChatViewProps {
  profile: UserPublic;
  dataSaver: boolean;
  testMode: boolean;
  speakerEnabled: boolean;
  activeChatId: string | null;
  onChatAssigned: (chatId: string | null) => void;
  onToggleSpeaker: () => void;
  onEnsureSpeakerOn?: () => void;
  onToggleTestMode: (next: boolean) => void;
  onTestMaryStarsAwarded?: (stars: number) => void;
  onExitHome: () => void;
}

function playSoftChime(enabled: boolean) {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    window.setTimeout(() => void ctx.close().catch(() => {}), 350);
  } catch {
    // ignore audio chime failures
  }
}

export const PrivateChatView: React.FC<PrivateChatViewProps> = ({
  profile,
  dataSaver,
  testMode,
  speakerEnabled,
  activeChatId,
  onChatAssigned,
  onToggleSpeaker,
  onEnsureSpeakerOn,
  onToggleTestMode,
  onTestMaryStarsAwarded,
  onExitHome,
}) => {
  const isTestMaryChat = activeChatId === TEST_MARY_CHAT_ID;
  const lowDataActive = dataSaver || isSlowNetworkConnection();
  const copy = t(profile.language);
  const [searching, setSearching] = useState(!activeChatId);
  const [otherWaitingCount, setOtherWaitingCount] = useState(0);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [showMicTestDrawer, setShowMicTestDrawer] = useState(false);
  const [chatDoc, setChatDoc] = useState<PrivateChat | null>(null);
  const [snapshotMessages, setSnapshotMessages] = useState<TrackedMessage[]>([]);
  const [optimisticMessages, setOptimisticMessages] = useState<TrackedMessage[]>([]);
  const messages = mergeMessagesWithPending(snapshotMessages, optimisticMessages);
  const [loadedVoiceIds, setLoadedVoiceIds] = useState<Record<string, boolean>>({});
  const [loadedPhotoUids, setLoadedPhotoUids] = useState<Record<string, boolean>>({});

  // Live call mic/speaker controls + speaking sound wave
  const [micMuted, setMicMuted] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const [liveMicLevel, setLiveMicLevel] = useState(0);
  const [remoteMicLevel, setRemoteMicLevel] = useState(0);
  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const liveRafRef = useRef<number | null>(null);
  const remoteAudioCtxRef = useRef<AudioContext | null>(null);
  const remoteAudioRafRef = useRef<number | null>(null);

  const [textInput, setTextInput] = useState('');
  const [safetyWarning, setSafetyWarning] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Voice recording (low bitrate compressed)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Double-tap hug & Triple-tap silent SOS
  const [hugBanner, setHugBanner] = useState<{
    visible: boolean;
    senderName: string;
    targetLang: LanguageCode;
  }>({ visible: false, senderName: '', targetLang: profile.language });
  const seenHugIdsRef = useRef<Set<string>>(new Set());
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const lastMsgTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });

  // Report & Rating modals
  const [showReportModal, setShowReportModal] = useState(false);
  const [ratingModal, setRatingModal] = useState<{
    open: boolean;
    otherUid: string;
    otherName: string;
    chatId: string;
    findNextAfter: boolean;
  } | null>(null);
  const [selectedStars, setSelectedStars] = useState(5);
  const [submittingRating, setSubmittingRating] = useState(false);

  // FREE Jitsi Meet Full-Screen Video Stage (Defaults to Low 144p, auto-switches to Voice Only in 10s if video fails)
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoStageExpanded, setVideoStageExpanded] = useState(false);
  const [callStatus, setCallStatus] = useState<CallConnectionStatus>('connecting');
  const [voiceOnlyMode, setVoiceOnlyMode] = useState(false);
  const [videoFailedMessage, setVideoFailedMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [videoAttemptToken, setVideoAttemptToken] = useState(0);
  const [askedCameraSent, setAskedCameraSent] = useState(false);
  const [peerAskedCameraOn, setPeerAskedCameraOn] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [hasLocalVideoTrack, setHasLocalVideoTrack] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacing>('user');
  const [videoQuality, setVideoQuality] = useState<VideoQuality>(INITIAL_CALL_QUALITY);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [remoteStreamVersion, setRemoteStreamVersion] = useState(0);
  const [remoteHasLiveVideoTrack, setRemoteHasLiveVideoTrack] = useState(false);
  const [remoteVideoSize, setRemoteVideoSize] = useState({ width: 0, height: 0 });
  const [remoteVideoDark, setRemoteVideoDark] = useState(false);
  const [remoteCameraOff, setRemoteCameraOff] = useState(false);
  const [jitsiActive, setJitsiActive] = useState(false);
  const [jitsiEmbedUrl, setJitsiEmbedUrl] = useState('');
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const jitsiContainerRef = useRef<HTMLDivElement | null>(null);
  const jitsiApiRef = useRef<JitsiMeetApiInstance | null>(null);
  const jitsiRoomNameRef = useRef<string>('');
  const jitsiSharedRoomRef = useRef<string>('');
  const jitsiJoinPromiseRef = useRef<Promise<void> | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const mediaAcquirePromiseRef = useRef<Promise<MediaStream | null> | null>(null);
  const voiceOnlyRef = useRef(voiceOnlyMode);
  const cameraEnabledRef = useRef(cameraEnabled);
  const videoQualityRef = useRef(videoQuality);
  const speakerEnabledRef = useRef(speakerEnabled);
  const micMutedRef = useRef(micMuted);
  voiceOnlyRef.current = voiceOnlyMode;
  cameraEnabledRef.current = cameraEnabled;
  videoQualityRef.current = videoQuality;
  speakerEnabledRef.current = speakerEnabled;
  micMutedRef.current = micMuted;
  const remoteFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 3200);
  };

  // Matchmaking effect when no activeChatId
  useEffect(() => {
    if (activeChatId) {
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setOtherWaitingCount(0);

    if (!auth.currentUser) {
      return;
    }

    const startQueueAndMatch = async () => {
      try {
        // Load blocked user IDs first
        const blocksSnap = await getDocs(
          query(collection(db, 'blocks'), where('blockerId', '==', profile.uid), limit(100))
        );
        const blockedSet = new Set<string>();
        blocksSnap.forEach((d) => blockedSet.add(String(d.data().blockedId)));

        // Clear any stale queue entry so createdAt == request.time always holds on fresh create
        const myQueueRef = doc(db, 'match_queue', profile.uid);
        await deleteDoc(myQueueRef).catch(() => {});
        await setDoc(myQueueRef, {
          uid: profile.uid,
          name: profile.name,
          avatarId: profile.avatarId,
          totalStars: profile.totalStars,
          level: profile.level,
          language: profile.language,
          status: 'waiting',
          matchedChatId: '',
          matchedWithUid: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (cancelled) return;

        // Listen for someone else claiming me
        const unsubSelf = onSnapshot(
          myQueueRef,
          (snap) => {
            if (!snap.exists()) return;
            const d = snap.data();
            if (d.status === 'matched' && d.matchedChatId) {
              setSearching(false);
              onChatAssigned(String(d.matchedChatId));
            }
          },
          (err) => console.error('Firestore match_queue listener issue:', err)
        );

        // Listen for waiting candidates
        const qWaiting = query(
          collection(db, 'match_queue'),
          where('status', '==', 'waiting'),
          limit(25)
        );
        const unsubWaiting = onSnapshot(
          qWaiting,
          async (snap) => {
            if (cancelled) return;

            const candidates = snap.docs
              .map((d) => d.data() as {
                uid: string;
                name: string;
                avatarId: UserPublic['avatarId'];
                totalStars: number;
                level: UserPublic['level'];
                language: LanguageCode;
                status: string;
              })
              .filter((c) => c.uid !== profile.uid && c.status === 'waiting' && !blockedSet.has(c.uid));

            setOtherWaitingCount(candidates.length);
            if (candidates.length === 0) return;

            // Priority matching:
            // Super SOMEONE (3500+) matches first to New SOMEONE (<500)
            // New/Trusted users prefer Super SOMEONE or Trusted SOMEONE first
            candidates.sort((a, b) => {
              if (profile.totalStars >= 3500) {
                const aNew = a.totalStars < 500 ? 0 : 1;
                const bNew = b.totalStars < 500 ? 0 : 1;
                if (aNew !== bNew) return aNew - bNew;
              } else {
                const aHelper = a.totalStars >= 3500 ? 0 : a.totalStars >= 500 ? 1 : 2;
                const bHelper = b.totalStars >= 3500 ? 0 : b.totalStars >= 500 ? 1 : 2;
                if (aHelper !== bHelper) return aHelper - bHelper;
              }
              return 0;
            });

            const peer = candidates[0];
            // Deterministic tie-breaker so both users don't race to create two chats simultaneously
            if (profile.uid < peer.uid) return;

            const chatId = `pc_${Date.now()}_${profile.uid.slice(0, 6)}_${peer.uid.slice(0, 6)}`;
            const peerUserSnap = await getDoc(doc(db, 'users', peer.uid));
            const peerPicture = peerUserSnap.exists()
              ? String(peerUserSnap.data().profilePicture || '')
              : '';

            try {
              await runTransaction(db, async (tx) => {
                const peerQueueSnap = await tx.get(doc(db, 'match_queue', peer.uid));
                const selfQueueSnap = await tx.get(myQueueRef);
                if (!peerQueueSnap.exists() || !selfQueueSnap.exists()) return;
                if (peerQueueSnap.data().status !== 'waiting' || selfQueueSnap.data().status !== 'waiting') {
                  return;
                }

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
                  source: 'random',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });

                tx.update(doc(db, 'match_queue', peer.uid), {
                  status: 'matched',
                  matchedChatId: chatId,
                  matchedWithUid: profile.uid,
                  updatedAt: serverTimestamp(),
                });

                tx.update(myQueueRef, {
                  status: 'matched',
                  matchedChatId: chatId,
                  matchedWithUid: peer.uid,
                  updatedAt: serverTimestamp(),
                });
              });
            } catch {
              // Peer may have matched concurrently; snapshot will retry cleanly
            }
          },
          (err) => console.error('Firestore match_queue list issue:', err)
        );

        return () => {
          unsubSelf();
          unsubWaiting();
        };
      } catch (err) {
        console.error('Firestore match_queue write issue:', err);
      }
    };

    let cleanupFns: (() => void) | undefined;
    void startQueueAndMatch().then((fn) => {
      cleanupFns = fn;
    });

    return () => {
      cancelled = true;
      if (cleanupFns) cleanupFns();
      if (auth.currentUser) {
        void deleteDoc(doc(db, 'match_queue', profile.uid)).catch(() => {});
      }
    };
  }, [activeChatId, profile.uid]);

  const stopLocalAudioMonitor = () => {
    if (liveRafRef.current !== null) {
      window.cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    if (liveAudioCtxRef.current) {
      void liveAudioCtxRef.current.close().catch(() => {});
      liveAudioCtxRef.current = null;
    }
    setLiveMicLevel(0);
  };

  const stopRemoteAudioMonitor = () => {
    if (remoteAudioRafRef.current !== null) {
      window.cancelAnimationFrame(remoteAudioRafRef.current);
      remoteAudioRafRef.current = null;
    }
    if (remoteAudioCtxRef.current) {
      void remoteAudioCtxRef.current.close().catch(() => {});
      remoteAudioCtxRef.current = null;
    }
    setRemoteMicLevel(0);
  };

  const startLocalAudioMonitor = (stream: MediaStream) => {
    stopLocalAudioMonitor();
    if (stream.getAudioTracks().length === 0) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      liveAudioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const samples = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        setLiveMicLevel(computeMicLevelPercent(samples));
        liveRafRef.current = window.requestAnimationFrame(tick);
      };
      liveRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // ignore audio monitor failure
    }
  };

  const startRemoteAudioMonitor = (stream: MediaStream) => {
    stopRemoteAudioMonitor();
    if (stream.getAudioTracks().length === 0) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      remoteAudioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const samples = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        setRemoteMicLevel(computeMicLevelPercent(samples));
        remoteAudioRafRef.current = window.requestAnimationFrame(tick);
      };
      remoteAudioRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // ignore remote audio monitor failure
    }
  };

  const stopLiveMic = () => {
    stopLocalAudioMonitor();
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((tr) => tr.stop());
    }
  };

  const startLiveMic = async () => {
    if (jitsiApiRef.current) {
      try {
        const muted = await jitsiApiRef.current.isAudioMuted?.();
        if (muted) {
          jitsiApiRef.current.executeCommand('toggleAudio');
        }
        setMicBlocked(false);
        return;
      } catch {
        // fall through to getUserMedia fallback
      }
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicBlocked(true);
      return;
    }
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      markMediaPermissionsAllowed(true);
      const existingVideoTracks = localStreamRef.current?.getVideoTracks() || [];
      const merged = new MediaStream([...existingVideoTracks, ...audioStream.getAudioTracks()]);
      localStreamRef.current = merged;
      merged.getAudioTracks().forEach((tr) => {
        tr.enabled = !micMutedRef.current;
      });
      setMicBlocked(false);
      startLocalAudioMonitor(merged);
    } catch {
      stopLocalAudioMonitor();
      setMicBlocked(true);
    }
  };

  const handleToggleMicMute = () => {
    if (micMuted) {
      setMicMuted(false);
      if (jitsiApiRef.current) {
        try {
          void Promise.resolve(jitsiApiRef.current.isAudioMuted?.()).then((muted) => {
            if (muted !== false) {
              jitsiApiRef.current?.executeCommand('toggleAudio');
            }
          });
          setMicBlocked(false);
        } catch {
          void startLiveMic();
        }
      } else if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
        localStreamRef.current.getAudioTracks().forEach((tr) => {
          tr.enabled = true;
        });
      } else {
        void startLiveMic();
      }
    } else {
      setMicMuted(true);
      if (jitsiApiRef.current) {
        try {
          void Promise.resolve(jitsiApiRef.current.isAudioMuted?.()).then((muted) => {
            if (muted !== true) {
              jitsiApiRef.current?.executeCommand('toggleAudio');
            }
          });
        } catch {
          // ignore
        }
      }
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((tr) => {
          tr.enabled = false;
        });
      }
      setLiveMicLevel(0);
    }
  };

  const syncRemoteVideoMetrics = () => {
    const vid = remoteVideoRef.current;
    const stream = remoteStreamRef.current;
    const w = vid?.videoWidth || 0;
    const h = vid?.videoHeight || 0;
    setRemoteVideoSize((prev) =>
      prev.width === w && prev.height === h ? prev : { width: w, height: h }
    );
    if (stream) {
      const videoTracks = stream.getVideoTracks();
      const hasLive = videoTracks.some(
        (tr) => tr.readyState === 'live' && (!tr.muted || (w > 0 && h > 0 && (vid?.readyState || 0) >= 2))
      );
      setRemoteHasLiveVideoTrack(hasLive);
    }
  };

  const syncRemoteMediaElements = () => {
    const stream = remoteStreamRef.current;
    const audioEl = remoteAudioRef.current;
    if (audioEl && stream) {
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      audioEl.muted = !speakerEnabledRef.current;
      audioEl.volume = speakerEnabledRef.current ? 1 : 0;
      if (speakerEnabledRef.current) {
        void audioEl.play().catch(() => {});
      }
    }

    const vid = remoteVideoRef.current;
    if (vid && stream) {
      if (vid.srcObject !== stream) {
        vid.srcObject = stream;
      }
      // Visual video element stays muted because remoteAudioRef plays voice reliably even when minimized or Voice Only
      vid.muted = true;
      void vid.play().catch(() => {});
    }

    const localVid = localVideoRef.current;
    if (localVid && localStreamRef.current && localVid.srcObject !== localStreamRef.current) {
      localVid.srcObject = localStreamRef.current;
      void localVid.play().catch(() => {});
    }
  };

  // Sync speaker & media elements whenever stage expands, switches mode, or remote stream updates
  useEffect(() => {
    syncRemoteMediaElements();
    syncRemoteVideoMetrics();
  }, [speakerEnabled, hasRemoteStream, remoteStreamVersion, videoOpen, videoStageExpanded, voiceOnlyMode]);

  // Periodically inspect remote video frame luma so dark/black frames trigger Waiting fallback
  useEffect(() => {
    if (!videoOpen || voiceOnlyMode || !hasRemoteStream) {
      setRemoteVideoDark(false);
      return;
    }

    const inspectFrame = () => {
      syncRemoteMediaElements();
      syncRemoteVideoMetrics();
      const vid = remoteVideoRef.current;
      if (!vid) return;
      const w = vid.videoWidth || 0;
      const h = vid.videoHeight || 0;
      if (vid.readyState < 2 || w === 0 || h === 0) {
        setRemoteVideoDark(false);
        return;
      }
      try {
        if (!remoteFrameCanvasRef.current) {
          remoteFrameCanvasRef.current = document.createElement('canvas');
          remoteFrameCanvasRef.current.width = 8;
          remoteFrameCanvasRef.current.height = 8;
        }
        const canvas = remoteFrameCanvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(vid, 0, 0, 8, 8);
        const data = ctx.getImageData(0, 0, 8, 8).data;
        setRemoteVideoDark(isFrameLumaDark(data));
      } catch {
        setRemoteVideoDark(false);
      }
    };

    inspectFrame();
    const id = window.setInterval(inspectFrame, 1200);
    return () => window.clearInterval(id);
  }, [videoOpen, voiceOnlyMode, hasRemoteStream]);

  // Fast status transitions in Test Mary mode: Connecting -> Waiting for friend -> Connected (< 2s)
  useEffect(() => {
    if (!videoOpen || !isTestMaryChat) return;
    setCallStatus('connecting');
    const waitTimer = window.setTimeout(() => {
      setCallStatus('waiting');
    }, 350);
    const connTimer = window.setTimeout(() => {
      setCallStatus('connected');
    }, 1100);
    return () => {
      window.clearTimeout(waitTimer);
      window.clearTimeout(connTimer);
    };
  }, [videoOpen, isTestMaryChat, activeChatId, videoAttemptToken]);

  // Auto-turn ON camera, mic, and speaker when 2 users connect into an active chat (defaults to Low 144p)
  useEffect(() => {
    if (!activeChatId) {
      cleanupVideo(false);
      setMicBlocked(false);
      return;
    }
    jitsiRoomNameRef.current = '';
    jitsiSharedRoomRef.current = '';
    setVideoQuality(INITIAL_CALL_QUALITY);
    setCallStatus('connecting');
    setFacingMode('user');
    setVoiceOnlyMode(false);
    setVideoFailedMessage('');
    setCameraEnabled(true);
    setMicMuted(false);
    setRemoteCameraOff(false);
    setRetryCount(0);
    setAskedCameraSent(false);
    setPeerAskedCameraOn(false);
    onEnsureSpeakerOn?.();
    // Always launch FREE Jitsi Meet room derived from the chat ID (no API key or payment required)
    void startVideoCall(INITIAL_CALL_QUALITY, 'user', true);
    return () => {
      cleanupVideo(false);
    };
  }, [activeChatId]);

  // Listen to active PrivateChat doc + messages + signals (or initialize local Test Mary chat)
  useEffect(() => {
    if (!activeChatId) return;
    seenHugIdsRef.current.clear();
    processedSignalsRef.current.clear();
    setOptimisticMessages([]);

    if (activeChatId === TEST_MARY_CHAT_ID) {
      setChatDoc({
        id: TEST_MARY_CHAT_ID,
        participantIds: [profile.uid, TEST_MARY.uid],
        userAId: profile.uid,
        userAName: profile.name,
        userAAvatar: profile.avatarId,
        userAPicture: profile.profilePicture || '',
        userALevel: profile.level,
        userALang: profile.language,
        userBId: TEST_MARY.uid,
        userBName: TEST_MARY.name,
        userBAvatar: TEST_MARY.avatarId,
        userBPicture: TEST_MARY.profilePicture,
        userBLevel: TEST_MARY.level,
        userBLang: TEST_MARY.language,
        status: 'active',
        endedBy: '',
        source: 'random',
        createdAt: null,
        updatedAt: null,
      });
      setSnapshotMessages(
        buildInitialTestMaryMessages().map((m) => ({ ...m, deliveryStatus: 'delivered' }))
      );
      return () => {
        cleanupVideo(false);
      };
    }

    if (!auth.currentUser) return;

    const chatRef = doc(db, 'private_chats', activeChatId);
    const unsubChat = onSnapshot(
      chatRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as PrivateChat;
        setChatDoc(data);

        if (data.status === 'ended' && data.endedBy && data.endedBy !== profile.uid) {
          const otherUid = data.userAId === profile.uid ? data.userBId : data.userAId;
          const otherName = data.userAId === profile.uid ? data.userBName : data.userAName;
          setRatingModal({
            open: true,
            otherUid,
            otherName,
            chatId: data.id,
            findNextAfter: false,
          });
        }
      },
      (err) => console.error('Firestore private_chat doc issue:', err)
    );

    const msgQuery = query(
      collection(db, 'private_chats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(lowDataActive ? 35 : 70)
    );
    const unsubMessages = onSnapshot(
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

        // Trigger animated 3s hug overlay if peer sent a new hug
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
      (err) => console.error('Firestore private_chat messages issue:', err)
    );

    const sigQuery = query(
      collection(db, 'private_chats', activeChatId, 'signals'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubSignals = onSnapshot(
      sigQuery,
      async (snap) => {
        const docsChronological = [...snap.docs].reverse();
        for (const d of docsChronological) {
          const sig = d.data() as VideoSignal;
          if (sig.senderId === profile.uid || processedSignalsRef.current.has(sig.id)) continue;
          processedSignalsRef.current.add(sig.id);

          if (sig.kind === 'mode') {
            const sharedRoom = extractJitsiRoomName(sig.payload);
            if (sharedRoom && !jitsiApiRef.current && jitsiRoomNameRef.current !== sharedRoom) {
              jitsiRoomNameRef.current = sharedRoom;
              void joinJitsiRoom(sharedRoom, videoQualityRef.current);
              continue;
            }
            const modeAction = parseVideoModeSignal(sig.payload);
            if (modeAction === 'cam_off') {
              setRemoteCameraOff(true);
            } else if (modeAction === 'cam_on') {
              setRemoteCameraOff(false);
            } else if (modeAction === 'voice_only') {
              setRemoteCameraOff(true);
              showToast('Other user switched to Voice Only mode');
            } else if (modeAction === 'ask_cam_on') {
              setPeerAskedCameraOn(true);
              playSoftChime(speakerEnabledRef.current);
            } else if (modeAction === 'retry_video') {
              if (!voiceOnlyRef.current && jitsiApiRef.current) {
                try {
                  void Promise.resolve(jitsiApiRef.current.isVideoMuted?.()).then((muted) => {
                    if (muted) jitsiApiRef.current?.executeCommand('toggleVideo');
                  });
                } catch {
                  // ignore
                }
              }
            }
          } else if (sig.kind === 'hangup') {
            setCallStatus('left');
            setHasRemoteStream(false);
            setRemoteHasLiveVideoTrack(false);
            setRemoteVideoSize({ width: 0, height: 0 });
            stopRemoteAudioMonitor();
          }
        }
      },
      (err) => console.error('Firestore private_chat signals issue:', err)
    );

    return () => {
      unsubChat();
      unsubMessages();
      unsubSignals();
      cleanupVideo(false);
    };
  }, [activeChatId, profile.uid, lowDataActive]);

  useEffect(() => {
    if (activeChatId) {
      window.scrollTo({ top: 0 });
    }
  }, [activeChatId]);

  useEffect(() => {
    const el = messageListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const otherParticipant = isTestMaryChat
    ? {
        uid: TEST_MARY.uid,
        name: TEST_MARY.name,
        avatarId: TEST_MARY.avatarId,
        picture: TEST_MARY.profilePicture,
        level: TEST_MARY.level,
        lang: TEST_MARY.language,
        stars: TEST_MARY.totalStars,
      }
    : chatDoc
    ? chatDoc.userAId === profile.uid
      ? {
          uid: chatDoc.userBId,
          name: chatDoc.userBName,
          avatarId: chatDoc.userBAvatar,
          picture: chatDoc.userBPicture,
          level: chatDoc.userBLevel,
          lang: chatDoc.userBLang,
          stars: undefined as number | undefined,
        }
      : {
          uid: chatDoc.userAId,
          name: chatDoc.userAName,
          avatarId: chatDoc.userAAvatar,
          picture: chatDoc.userAPicture,
          level: chatDoc.userALevel,
          lang: chatDoc.userALang,
          stars: undefined as number | undefined,
        }
    : null;

  const sendMessageDoc = (payload: {
    id?: string;
    type: ChatMessage['type'];
    text: string;
    audioData?: string;
    audioDurationSec?: number;
    targetLang?: string;
  }) => {
    if (!activeChatId) return;
    const msgId = payload.id || `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // Instant optimistic message on screen (0ms, no big photo payload)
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

    if (isTestMaryChat) {
      // Save locally first -> show Sending -> Delivered tick promptly
      window.setTimeout(() => {
        setOptimisticMessages((prev) => prev.filter((m) => m.id !== msgId));
        setSnapshotMessages((prev) => [
          ...prev,
          { ...optimisticMsg, deliveryStatus: 'delivered' },
        ]);
      }, 140);

      window.setTimeout(() => {
        const replyText = buildTestMaryReply(payload.text, payload.type);
        const replyMsg: TrackedMessage = {
          id: `tm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: TEST_MARY.uid,
          senderName: TEST_MARY.name,
          senderAvatarId: TEST_MARY.avatarId,
          senderPicture: '',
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
        playSoftChime(speakerEnabled);
        // Pulse remote sound wave briefly when Test Mary responds
        setRemoteMicLevel(64);
        window.setTimeout(() => setRemoteMicLevel(42), 260);
        window.setTimeout(() => setRemoteMicLevel(74), 520);
        window.setTimeout(() => setRemoteMicLevel(28), 780);
        window.setTimeout(() => setRemoteMicLevel(0), 1050);
      }, 420);
      return;
    }

    // Write immediately to Firestore persistent local cache without blocking UI on server
    void setDoc(doc(db, 'private_chats', activeChatId, 'messages', msgId), {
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
        `private_chats/${activeChatId}/messages/${msgId}`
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
    sendMessageDoc({ type: 'text', text: check.text });
  };

  const startVoiceRecording = async () => {
    setSafetyWarning('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        },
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
        const blob = new Blob(audioChunksRef.current, {
          type: mimeType || 'audio/webm',
        });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || '');
          if (dataUrl.length > 175000) {
            setSafetyWarning('Voice note was too large for low-data mode. Keep under 20 seconds.');
            return;
          }
          await sendMessageDoc({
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

  // Screen Multi-Tap Handler (2 = Hug, 3 = Silent SOS)
  const handleCanvasTap = () => {
    if (!activeChatId || !otherParticipant) return;
    tapCountRef.current += 1;

    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }

    tapTimerRef.current = window.setTimeout(async () => {
      const taps = tapCountRef.current;
      tapCountRef.current = 0;

      if (taps === 2) {
        const targetLang = otherParticipant.lang || 'en';
        setHugBanner({
          visible: true,
          senderName: profile.name,
          targetLang,
        });
        window.setTimeout(() => {
          setHugBanner((prev) => ({ ...prev, visible: false }));
        }, 3000);

        if (!isTestMaryChat) {
          await sendHugToUser(otherParticipant.uid);
        }
        await sendMessageDoc({
          type: 'hug',
          text: `${HUG_PHRASES[targetLang]} — ${FROM_PREFIX[targetLang]} ${profile.name}`,
          targetLang,
        });
      } else if (taps >= 3) {
        if (!isTestMaryChat && auth.currentUser) {
          await submitSilentSos({
            senderId: profile.uid,
            senderName: profile.name,
            contextType: 'private_chat',
            contextId: activeChatId,
            otherUid: otherParticipant.uid,
          });
        }
        showToast(copy.silentSosSent);
      }
    }, 320);
  };

  const handleMessageDoubleTap = async (msg: ChatMessage) => {
    if (!activeChatId || msg.senderId === profile.uid) return;
    const now = Date.now();
    if (lastMsgTapRef.current.id === msg.id && now - lastMsgTapRef.current.time < 380) {
      lastMsgTapRef.current = { id: '', time: 0 };
      if (isTestMaryChat) {
        setSnapshotMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, helpedCount: (m.helpedCount || 0) + 1 } : m))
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
        try {
          await updateDoc(doc(db, 'private_chats', activeChatId, 'messages', msg.id), {
            helpedCount: (msg.helpedCount || 0) + 1,
          });
        } catch {
          // ignore non-critical UI counter sync
        }
        showToast(`${copy.helpedMeBadge} (+1 Star to ${msg.senderName})`);
      }
    } else {
      lastMsgTapRef.current = { id: msg.id, time: now };
    }
  };

  const sendSignal = async (
    kind: VideoSignal['kind'],
    payload: string,
    quality: VideoQuality | 'audio'
  ) => {
    if (!activeChatId || isTestMaryChat || !auth.currentUser) return;
    const sigId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(db, 'private_chats', activeChatId, 'signals', sigId), {
      id: sigId,
      senderId: profile.uid,
      kind,
      payload,
      quality,
      createdAt: serverTimestamp(),
    });
  };

  const acquireFallbackLocalMedia = async (
    wantVideo: boolean,
    quality: VideoQuality,
    facing: CameraFacing
  ): Promise<MediaStream | null> => {
    if (mediaAcquirePromiseRef.current) {
      return mediaAcquirePromiseRef.current;
    }

    const run = async (): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setHasLocalVideoTrack(false);
        setCameraEnabled(false);
        setMicBlocked(true);
        return null;
      }

      let stream: MediaStream | null = null;
      if (wantVideo) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: getVideoConstraints(quality, facing),
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          markMediaPermissionsAllowed(true);
          const hasVid = stream.getVideoTracks().length > 0;
          setHasLocalVideoTrack(hasVid);
          setCameraEnabled(hasVid);
          setMicBlocked(false);
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
            markMediaPermissionsAllowed(true);
            setHasLocalVideoTrack(false);
            setCameraEnabled(false);
            setMicBlocked(false);
          } catch {
            setHasLocalVideoTrack(false);
            setCameraEnabled(false);
            setMicBlocked(true);
          }
        }
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          markMediaPermissionsAllowed(true);
          setHasLocalVideoTrack(false);
          setCameraEnabled(false);
          setMicBlocked(false);
        } catch {
          setHasLocalVideoTrack(false);
          setCameraEnabled(false);
          setMicBlocked(true);
        }
      }

      if (stream) {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((tr) => tr.stop());
        }
        localStreamRef.current = stream;
        stream.getAudioTracks().forEach((tr) => {
          tr.enabled = !micMutedRef.current;
        });
        startLocalAudioMonitor(stream);
        syncRemoteMediaElements();
      }

      return stream;
    };

    mediaAcquirePromiseRef.current = run().finally(() => {
      mediaAcquirePromiseRef.current = null;
    });
    return mediaAcquirePromiseRef.current;
  };

  const destroyJitsiCall = () => {
    const api = jitsiApiRef.current;
    jitsiApiRef.current = null;
    if (api) {
      try {
        api.dispose();
      } catch {
        // ignore dispose errors
      }
    }
    if (jitsiContainerRef.current) {
      jitsiContainerRef.current.innerHTML = '';
    }
    setJitsiEmbedUrl('');
    setJitsiActive(false);
  };

  const cleanupVideo = (notifyPeer: boolean) => {
    if (notifyPeer && activeChatId) {
      void sendSignal('hangup', '', videoQuality).catch(() => {});
    }
    stopLocalAudioMonitor();
    stopRemoteAudioMonitor();
    destroyJitsiCall();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    mediaAcquirePromiseRef.current = null;
    jitsiJoinPromiseRef.current = null;
    setHasLocalVideoTrack(false);
    setHasRemoteStream(false);
    setRemoteStreamVersion(0);
    setRemoteHasLiveVideoTrack(false);
    setRemoteVideoSize({ width: 0, height: 0 });
    setRemoteVideoDark(false);
    setRemoteCameraOff(false);
    setVoiceOnlyMode(false);
    setVideoFailedMessage('');
    setRetryCount(0);
    setAskedCameraSent(false);
    setPeerAskedCameraOn(false);
    setVideoOpen(false);
    setVideoStageExpanded(false);
  };

  const joinJitsiRoom = async (roomName: string, quality: VideoQuality): Promise<void> => {
    if (!roomName) return;
    if (jitsiJoinPromiseRef.current) {
      return jitsiJoinPromiseRef.current;
    }

    const run = async () => {
      destroyJitsiCall();
      jitsiRoomNameRef.current = roomName;
      setJitsiActive(true);
      setCallStatus('connecting');

      if (jitsiSharedRoomRef.current !== roomName) {
        jitsiSharedRoomRef.current = roomName;
        void sendSignal('mode', `jitsi_room:${roomName}`, quality).catch(() => {});
      }

      const apiLoaded = await loadJitsiExternalApiScript(4500);

      // Give React one tick to attach jitsiContainerRef after setJitsiActive(true)
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

      const parentNode = jitsiContainerRef.current;
      if (apiLoaded && window.JitsiMeetExternalAPI && parentNode) {
        try {
          parentNode.innerHTML = '';
          const api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, {
            roomName,
            parentNode,
            width: '100%',
            height: '100%',
            userInfo: { displayName: profile.name },
            configOverwrite: buildJitsiConfigOverwrite({
              quality,
              voiceOnly: voiceOnlyRef.current,
              micMuted: micMutedRef.current,
            }),
            interfaceConfigOverwrite: buildJitsiInterfaceConfigOverwrite(),
          });
          jitsiApiRef.current = api;
          setJitsiEmbedUrl('');

          api.addListener('videoConferenceJoined', () => {
            if (jitsiApiRef.current !== api) return;
            markMediaPermissionsAllowed(true);
            setMicBlocked(false);
            const count = api.getNumberOfParticipants?.() || 1;
            setCallStatus(count > 1 ? 'connected' : 'waiting');
            if (count > 1) {
              setHasRemoteStream(true);
              setRemoteHasLiveVideoTrack(!voiceOnlyRef.current);
              setVideoFailedMessage('');
            }
          });

          api.addListener('participantJoined', () => {
            if (jitsiApiRef.current !== api) return;
            setCallStatus('connected');
            setHasRemoteStream(true);
            setRemoteHasLiveVideoTrack(!voiceOnlyRef.current);
            setRemoteCameraOff(false);
            setVideoFailedMessage('');
          });

          api.addListener('participantLeft', () => {
            if (jitsiApiRef.current !== api) return;
            const count = api.getNumberOfParticipants?.() || 1;
            if (count <= 1) {
              setCallStatus('left');
              setHasRemoteStream(false);
              setRemoteHasLiveVideoTrack(false);
            }
          });

          api.addListener('audioMuteStatusChanged', (event: unknown) => {
            const muted = Boolean((event as { muted?: unknown })?.muted);
            setMicMuted(muted);
          });

          api.addListener('videoMuteStatusChanged', (event: unknown) => {
            const muted = Boolean((event as { muted?: unknown })?.muted);
            setCameraEnabled(!muted);
            setHasLocalVideoTrack(!muted);
          });

          api.addListener('readyToClose', () => {
            if (jitsiApiRef.current === api) {
              cleanupVideo(false);
            }
          });
          return;
        } catch {
          // Fall through to direct Jitsi iframe embed
        }
      }

      // Direct free Jitsi iframe fallback if external_api.js is blocked/slow on 2G/3G
      setJitsiEmbedUrl(
        buildJitsiDirectUrl(roomName, {
          quality,
          voiceOnly: voiceOnlyRef.current,
          micMuted: micMutedRef.current,
        })
      );
      setCallStatus('waiting');
    };

    jitsiJoinPromiseRef.current = run().finally(() => {
      jitsiJoinPromiseRef.current = null;
    });
    return jitsiJoinPromiseRef.current;
  };

  const startVideoCall = async (
    quality: VideoQuality,
    facing: CameraFacing = facingMode,
    expandStage = true
  ) => {
    if (!activeChatId) return;
    setVideoQuality(quality);
    setVoiceOnlyMode(false);
    setVideoFailedMessage('');
    setCallStatus('connecting');
    setVideoOpen(true);
    setVideoAttemptToken((tkn) => tkn + 1);
    if (expandStage) setVideoStageExpanded(true);
    onEnsureSpeakerOn?.();

    if (isTestMaryChat) {
      destroyJitsiCall();
      const stream = await acquireFallbackLocalMedia(true, quality, facing);
      const hasCam = Boolean(stream && stream.getVideoTracks().length > 0);
      setCameraEnabled(hasCam);
      return;
    }

    const roomName = jitsiRoomNameRef.current || buildJitsiRoomName(activeChatId);
    try {
      await joinJitsiRoom(roomName, quality);
    } catch {
      await acquireFallbackLocalMedia(false, quality, facing);
      setVoiceOnlyMode(true);
      setCameraEnabled(false);
      setCallStatus('waiting');
      setVideoFailedMessage(VIDEO_FAILED_VOICE_MESSAGE);
    }
  };

  const handleSwitchToVoiceOnly = async (reasonMessage?: string) => {
    setVoiceOnlyMode(true);
    setCameraEnabled(false);
    setHasLocalVideoTrack(false);
    if (reasonMessage) {
      setVideoFailedMessage(reasonMessage);
    }

    if (jitsiApiRef.current) {
      try {
        const vidMuted = await jitsiApiRef.current.isVideoMuted?.();
        if (!vidMuted) jitsiApiRef.current.executeCommand('toggleVideo');
        const audMuted = await jitsiApiRef.current.isAudioMuted?.();
        if (audMuted && !micMutedRef.current) jitsiApiRef.current.executeCommand('toggleAudio');
      } catch {
        // ignore Jitsi toggle errors
      }
    } else if (jitsiEmbedUrl && jitsiRoomNameRef.current) {
      setJitsiEmbedUrl(
        buildJitsiDirectUrl(jitsiRoomNameRef.current, {
          quality: '144p',
          voiceOnly: true,
          micMuted: micMutedRef.current,
        })
      );
    }

    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((tr) => tr.stop());
      const audioOnly = new MediaStream(localStreamRef.current.getAudioTracks());
      localStreamRef.current = audioOnly;
    }

    if (!jitsiApiRef.current && !jitsiEmbedUrl && (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0)) {
      await acquireFallbackLocalMedia(false, videoQualityRef.current, facingMode);
    }

    onEnsureSpeakerOn?.();
    if (!isTestMaryChat && chatDoc) {
      void sendSignal('mode', 'voice_only', 'audio').catch(() => {});
    }
    showToast(reasonMessage || 'Switched to Voice Only. Voice stays connected.');
  };

  const showWaitingForRemoteNow = shouldShowWaitingForRemoteVideo({
    hasRemoteStream,
    hasLiveVideoTrack: remoteHasLiveVideoTrack,
    videoWidth: remoteVideoSize.width,
    videoHeight: remoteVideoSize.height,
    isDark: remoteVideoDark,
    remoteCameraOff,
  });

  // If video fails to connect within 10 seconds, auto switch to Voice Only and display "Video failed, switched to Voice"
  useEffect(() => {
    const waitingNow = jitsiActive ? callStatus !== 'connected' : showWaitingForRemoteNow;
    if (!videoOpen || voiceOnlyMode || !waitingNow) {
      return;
    }

    const startedAt = Date.now();
    const timer = window.setTimeout(() => {
      if (
        shouldAutoSwitchToVoiceOnly({
          videoOpen: true,
          voiceOnlyMode: voiceOnlyRef.current,
          hasRemoteVideo: !waitingNow,
          elapsedMs: Date.now() - startedAt,
          timeoutMs: VIDEO_FAIL_TIMEOUT_MS,
        })
      ) {
        void handleSwitchToVoiceOnly(VIDEO_FAILED_VOICE_MESSAGE);
      }
    }, VIDEO_FAIL_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, [videoOpen, voiceOnlyMode, jitsiActive, callStatus, showWaitingForRemoteNow, videoAttemptToken, activeChatId]);

  const handleToggleCamera = async () => {
    if (cameraEnabled) {
      setCameraEnabled(false);
      if (jitsiApiRef.current) {
        try {
          const muted = await jitsiApiRef.current.isVideoMuted?.();
          if (!muted) jitsiApiRef.current.executeCommand('toggleVideo');
        } catch {
          // ignore
        }
      }
      localStreamRef.current?.getVideoTracks().forEach((tr) => {
        tr.enabled = false;
      });
      void sendSignal('mode', 'cam_off', videoQuality).catch(() => {});
      return;
    }

    setVoiceOnlyMode(false);
    setVideoFailedMessage('');
    setCameraEnabled(true);
    setVideoAttemptToken((tkn) => tkn + 1);

    if (jitsiApiRef.current) {
      try {
        const muted = await jitsiApiRef.current.isVideoMuted?.();
        if (muted !== false) jitsiApiRef.current.executeCommand('toggleVideo');
        void sendSignal('mode', 'cam_on', videoQuality).catch(() => {});
        return;
      } catch {
        // fall through to fallback
      }
    }

    const existingTracks = localStreamRef.current?.getVideoTracks() || [];
    if (existingTracks.length > 0) {
      existingTracks.forEach((tr) => {
        tr.enabled = true;
      });
      void sendSignal('mode', 'cam_on', videoQuality).catch(() => {});
      return;
    }

    const stream = await acquireFallbackLocalMedia(true, videoQuality, facingMode);
    if (!stream || stream.getVideoTracks().length === 0) {
      setCameraEnabled(false);
      void sendSignal('mode', 'cam_off', videoQuality).catch(() => {});
      showToast('Camera permission blocked or unavailable.');
      return;
    }
    void sendSignal('mode', 'cam_on', videoQuality).catch(() => {});
  };

  const handleSwitchCamera = async () => {
    const nextFacing: CameraFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);

    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.executeCommand('toggleCameraFacingMode');
        showToast(nextFacing === 'environment' ? 'Back camera active' : 'Front camera active');
        return;
      } catch {
        // fall through
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Only one camera is available on this browser.');
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: getVideoConstraints(videoQuality, nextFacing),
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;

      localStreamRef.current?.getVideoTracks().forEach((tr) => tr.stop());
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const merged = new MediaStream([...audioTracks, newTrack]);
      localStreamRef.current = merged;
      setHasLocalVideoTrack(true);
      setCameraEnabled(true);
      syncRemoteMediaElements();
      showToast(nextFacing === 'environment' ? 'Back camera active' : 'Front camera active');
    } catch {
      showToast('Could not switch camera on this device.');
    }
  };

  const handleToggleQuality = async () => {
    const nextQuality = getNextVideoQuality(videoQuality);
    setVideoQuality(nextQuality);

    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.executeCommand('setVideoQuality', getJitsiResolution(nextQuality));
      } catch {
        // ignore if unsupported by client
      }
    } else if (jitsiEmbedUrl && jitsiRoomNameRef.current) {
      setJitsiEmbedUrl(
        buildJitsiDirectUrl(jitsiRoomNameRef.current, {
          quality: nextQuality,
          voiceOnly: voiceOnlyRef.current,
          micMuted: micMutedRef.current,
        })
      );
    } else {
      const videoTrack = localStreamRef.current?.getVideoTracks()[0];
      if (videoTrack) {
        try {
          await videoTrack.applyConstraints(getVideoConstraints(nextQuality, facingMode));
        } catch {
          // ignore
        }
      }
    }
    showToast(`Video quality: ${formatVideoQualityLabel(nextQuality)}`);
  };

  const handleAskOtherCameraOn = async () => {
    setAskedCameraSent(true);
    window.setTimeout(() => setAskedCameraSent(false), 6000);
    if (isTestMaryChat) {
      showToast('Asked Test Mary to turn ON camera');
      return;
    }
    await sendSignal('mode', 'ask_cam_on', videoQuality).catch(() => {});
    showToast(`Asked ${otherParticipant?.name || 'partner'} to turn ON camera`);
  };

  const handleRetryVideo = async () => {
    setRetryCount((c) => c + 1);
    setVideoFailedMessage('');
    setVoiceOnlyMode(false);
    setCameraEnabled(true);
    setCallStatus('reconnecting');
    setVideoAttemptToken((tkn) => tkn + 1);
    onEnsureSpeakerOn?.();

    if (jitsiApiRef.current) {
      try {
        const muted = await jitsiApiRef.current.isVideoMuted?.();
        if (muted) jitsiApiRef.current.executeCommand('toggleVideo');
        if (!isTestMaryChat && chatDoc) {
          void sendSignal('mode', 'retry_video', videoQualityRef.current).catch(() => {});
        }
        showToast('Retrying Jitsi video...');
        return;
      } catch {
        // fall through to clean rejoin
      }
    }

    await startVideoCall(videoQualityRef.current, facingMode, true);
    if (!isTestMaryChat && chatDoc) {
      void sendSignal('mode', 'retry_video', videoQualityRef.current).catch(() => {});
    }
  };

  const endCurrentChat = async (findNextAfter: boolean) => {
    cleanupVideo(true);
    if (!isTestMaryChat && chatDoc && chatDoc.status !== 'ended' && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'private_chats', chatDoc.id), {
          status: 'ended',
          endedBy: profile.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore if peer ended at same moment
      }
    }

    if (otherParticipant && chatDoc) {
      setRatingModal({
        open: true,
        otherUid: otherParticipant.uid,
        otherName: otherParticipant.name,
        chatId: chatDoc.id,
        findNextAfter,
      });
    } else if (findNextAfter) {
      onChatAssigned(null);
    } else {
      onExitHome();
    }
  };

  const handleBlockPeer = async () => {
    if (!otherParticipant) return;
    if (!isTestMaryChat && auth.currentUser) {
      await blockUser(profile.uid, otherParticipant.uid);
    }
    cleanupVideo(true);
    if (!isTestMaryChat && chatDoc && chatDoc.status !== 'ended' && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'private_chats', chatDoc.id), {
          status: 'ended',
          endedBy: profile.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    }
    showToast(`${otherParticipant.name} blocked.`);
    onChatAssigned(null);
  };

  const handleSubmitRating = async () => {
    if (!ratingModal) return;
    setSubmittingRating(true);
    try {
      if (isTestMaryChat || !auth.currentUser) {
        onTestMaryStarsAwarded?.(selectedStars);
      } else {
        await awardStarsToUser({
          fromUid: profile.uid,
          toUid: ratingModal.otherUid,
          stars: selectedStars,
          reason: 'chat_rating',
          refId: ratingModal.chatId,
        });
      }
      const goNext = ratingModal.findNextAfter;
      setRatingModal(null);
      if (goNext) {
        onChatAssigned(null);
      } else {
        onExitHome();
      }
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleInviteFriend = async () => {
    const shareUrl = window.location.origin;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 3000);
    } catch {
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 3000);
    }
  };

  const emptyNotice = getEmptyQueueNotice(otherWaitingCount);

  // Waiting / Matchmaking Screen
  if (searching || !activeChatId) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0F5C5B]/10 flex items-center justify-center">
            <Heart className="w-7 h-7 text-[#0F5C5B]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-[#18181B]">
              {emptyNotice ? emptyNotice : copy.findingSomeone}
            </h2>
            <p className="text-sm text-[#52525B] leading-relaxed">{copy.waitingSubtext}</p>
            <p className="text-xs font-medium text-[#0F5C5B] tabular-nums">
              {otherWaitingCount} {otherWaitingCount === 1 ? 'person online' : 'people online'} · Low Data Mode {lowDataActive ? 'ON (2G/3G)' : 'OFF'}
            </p>
          </div>

          {/* Sound & Mic Check inside Queue */}
          <div className="text-left space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#18181B]">Sound & Microphone Check</span>
              <SpeakerToggleButton speakerEnabled={speakerEnabled} onToggle={onToggleSpeaker} />
            </div>
            <MicTestWidget />
          </div>

          <div className="p-4 rounded-xl bg-[#FAF9F7] border border-[#E5E0D8] text-left text-xs text-[#52525B] space-y-1.5">
            <p className="font-semibold text-[#18181B]">Kindness Reminders</p>
            <p>· Listen gently without judgment. Never flirt or ask for dating.</p>
            <p>· Double tap anywhere during chat to send a translated Hug heart.</p>
            <p>· Triple tap anywhere to send a silent SOS to Admin & Guardians.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleInviteFriend}
              className="min-h-[48px] px-4 rounded-xl border border-[#0F5C5B] bg-white text-[#0F5C5B] text-sm font-semibold hover:bg-[#0F5C5B]/5 transition-colors flex items-center justify-center gap-2"
            >
              {inviteCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{inviteCopied ? 'Invite link copied!' : 'Invite a Friend'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                if (auth.currentUser) {
                  await deleteDoc(doc(db, 'match_queue', profile.uid)).catch(() => {});
                }
                onExitHome();
              }}
              className="min-h-[48px] rounded-xl bg-[#F1EFEA] text-[#18181B] text-sm font-semibold hover:bg-[#E5E0D8] transition-colors"
            >
              {copy.cancelSearch}
            </button>
          </div>
        </div>

        {/* Test Mary Card when no real users are online */}
        {emptyNotice && (
          testMode ? (
            <TestMaryCard onStartChat={() => onChatAssigned(TEST_MARY_CHAT_ID)} />
          ) : (
            <div className="bg-white border border-[#E5E0D8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#52525B]">
                Want to test chat, voice, and sound right now while waiting?
              </p>
              <button
                type="button"
                onClick={() => onToggleTestMode(true)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold hover:bg-[#0C4A49] whitespace-nowrap shrink-0"
              >
                Turn ON Test Mode (Test Mary)
              </button>
            </div>
          )
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100dvh-136px)] min-h-[460px] bg-white border border-[#E5E0D8] rounded-2xl overflow-hidden">
      <HugOverlay
        visible={hugBanner.visible}
        senderName={hugBanner.senderName}
        targetLang={hugBanner.targetLang}
      />

      {/* Chat Header */}
      <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-[#E5E0D8] bg-[#FAF9F7] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          {otherParticipant ? (
            <>
              <AvatarView
                name={otherParticipant.name}
                avatarId={otherParticipant.avatarId}
                profilePicture={otherParticipant.picture}
                level={otherParticipant.level}
                size="sm"
                showPhoto={isTestMaryChat || !dataSaver || !!loadedPhotoUids[otherParticipant.uid]}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[#18181B] truncate">
                    {otherParticipant.name}
                  </p>
                  {typeof otherParticipant.stars === 'number' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      {otherParticipant.stars.toLocaleString()}
                    </span>
                  )}
                  {!isTestMaryChat && dataSaver && otherParticipant.picture && !loadedPhotoUids[otherParticipant.uid] && (
                    <button
                      type="button"
                      onClick={() =>
                        setLoadedPhotoUids((p) => ({ ...p, [otherParticipant.uid]: true }))
                      }
                      className="text-[11px] font-medium text-[#0F5C5B] underline"
                    >
                      {copy.tapToLoadPhoto}
                    </button>
                  )}
                </div>
                <LevelMarker level={otherParticipant.level} />
              </div>
            </>
          ) : (
            <p className="text-sm font-medium text-[#52525B]">Connecting to your kindness room...</p>
          )}
        </div>

        {/* Action Buttons: Mic Mute/Unmute + Sound Wave, Speaker ON/OFF, Test My Mic, Video 144p, Report, Next, Block */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleToggleMicMute}
            aria-pressed={micMuted}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              micMuted
                ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                : 'bg-[#0F5C5B] border-[#0F5C5B] text-white hover:bg-[#0C4A49]'
            }`}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{micMuted ? 'Unmute' : 'Mute'}</span>
          </button>

          <SoundWaveMeter level={liveMicLevel} active={!micMuted && !micBlocked} compact />

          <SpeakerToggleButton
            speakerEnabled={speakerEnabled}
            onToggle={onToggleSpeaker}
            compact={true}
          />

          <button
            type="button"
            onClick={() => setShowMicTestDrawer((prev) => !prev)}
            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl border border-[#E5E0D8] bg-white hover:bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center gap-1.5"
          >
            <Mic className="w-4 h-4 text-[#0F5C5B]" />
            <span>Test My Mic</span>
          </button>

          {!videoOpen ? (
            <button
              type="button"
              data-testid="btn-open-video"
              onClick={() => void startVideoCall(INITIAL_CALL_QUALITY, facingMode, true)}
              className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl border border-[#E5E0D8] bg-white hover:bg-[#F1EFEA] text-xs font-semibold text-[#18181B] flex items-center gap-1.5"
            >
              <Video className="w-4 h-4 text-[#0F5C5B]" />
              <span>Video</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-open-video"
              onClick={() => setVideoStageExpanded(true)}
              className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Video className="w-4 h-4" />
              <span>Full Video</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl border border-[#E5E0D8] bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 flex items-center gap-1"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{copy.report}</span>
          </button>

          <button
            type="button"
            onClick={() => endCurrentChat(true)}
            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold hover:bg-[#0C4A49] flex items-center gap-1"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>{copy.next}</span>
          </button>

          <button
            type="button"
            onClick={handleBlockPeer}
            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 flex items-center gap-1"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{copy.block}</span>
          </button>

          <button
            type="button"
            onClick={() => endCurrentChat(false)}
            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl border border-[#E5E0D8] bg-white text-xs font-medium text-[#52525B]"
            aria-label={copy.endChat}
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Red Mic Blocked Alert Banner */}
      {micBlocked && (
        <button
          type="button"
          data-testid="mic-blocked-banner"
          onClick={() => void startLiveMic()}
          className="w-full px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center justify-center gap-2 text-center"
        >
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Mic Blocked Tap to Allow</span>
        </button>
      )}

      {/* Expandable Test My Mic Drawer */}
      {showMicTestDrawer && (
        <div className="p-3 bg-white border-b border-[#E5E0D8]">
          <MicTestWidget
            onPermissionGranted={() => {
              setMicBlocked(false);
              void startLiveMic();
            }}
            onPermissionBlocked={() => setMicBlocked(true)}
          />
        </div>
      )}

      {/* Safety & Gesture Notice Strip */}
      <div className="px-4 py-2 bg-[#F1EFEA] border-b border-[#E5E0D8] text-[11px] text-[#52525B] flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-[#18181B]">{copy.notDatingRule}</span>
        <span>
          {lowDataActive ? 'Low Data Mode ON · 2G/3G · ' : ''}
          {copy.doubleTapHint}
        </span>
      </div>

      {/* Persistent Remote Voice Audio (stays active even when video fails, is minimized, or in Voice Only) */}
      <audio
        ref={remoteAudioRef}
        data-testid="remote-audio-el"
        autoPlay
        playsInline
        muted={!speakerEnabled}
        className="hidden"
      />

      {/* Compact Voice/Video Bar when stage is minimized to Text Chat */}
      {otherParticipant && videoOpen && !videoStageExpanded && (
        <div
          data-testid="active-voice-bar"
          className="px-4 py-2 bg-[#0F5C5B]/10 border-b border-[#0F5C5B]/20 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <SoundWaveMeter level={remoteMicLevel} active={speakerEnabled && remoteMicLevel > 2} compact />
            <span className="font-semibold text-[#0F5C5B]">
              {videoFailedMessage
                ? videoFailedMessage
                : voiceOnlyMode
                ? 'Voice Only Active'
                : 'Video Call Minimized'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {voiceOnlyMode && (
              <button
                type="button"
                onClick={() => void handleRetryVideo()}
                className="min-h-[34px] px-2.5 rounded-lg border border-[#0F5C5B] text-[#0F5C5B] font-semibold"
              >
                Retry Video
              </button>
            )}
            <button
              type="button"
              onClick={() => setVideoStageExpanded(true)}
              className="min-h-[34px] px-3 rounded-lg bg-[#0F5C5B] text-white font-semibold"
            >
              {voiceOnlyMode ? 'Open Voice Stage' : 'Full Video'}
            </button>
            <button
              type="button"
              onClick={() => cleanupVideo(true)}
              className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-white font-semibold"
            >
              End Call
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen FREE Jitsi Meet Video Stage */}
      {otherParticipant && (
        <VideoCallStage
          open={videoOpen && videoStageExpanded}
          selfUid={profile.uid}
          selfName={profile.name}
          selfAvatarId={profile.avatarId}
          selfPicture={profile.profilePicture || ''}
          selfLevel={profile.level}
          partnerName={otherParticipant.name}
          partnerAvatarId={otherParticipant.avatarId}
          partnerPicture={otherParticipant.picture}
          partnerLevel={otherParticipant.level}
          partnerStars={otherParticipant.stars}
          remoteVideoRef={remoteVideoRef}
          localVideoRef={localVideoRef}
          jitsiActive={jitsiActive}
          jitsiContainerRef={jitsiContainerRef}
          jitsiEmbedUrl={jitsiEmbedUrl}
          showWaitingForRemote={showWaitingForRemoteNow}
          callStatus={callStatus}
          remoteCameraStatus={getRemoteCameraStatus({
            voiceOnlyMode,
            remoteCameraOff,
            hasRemoteStream,
            hasLiveVideoTrack: remoteHasLiveVideoTrack,
            videoWidth: remoteVideoSize.width,
            videoHeight: remoteVideoSize.height,
            isDark: remoteVideoDark,
          })}
          voiceOnlyMode={voiceOnlyMode}
          videoFailedMessage={videoFailedMessage}
          retryCount={retryCount}
          askedCameraSent={askedCameraSent}
          peerAskedCameraOn={peerAskedCameraOn}
          cameraEnabled={cameraEnabled}
          hasLocalVideoTrack={hasLocalVideoTrack}
          facingMode={facingMode}
          micMuted={micMuted}
          micBlocked={micBlocked}
          speakerEnabled={speakerEnabled}
          remoteMicLevel={remoteMicLevel}
          localMicLevel={liveMicLevel}
          videoQuality={videoQuality}
          messages={messages}
          textInput={textInput}
          safetyWarning={safetyWarning}
          onRemoteVideoMetricsUpdate={syncRemoteVideoMetrics}
          onTextInputChange={setTextInput}
          onSendText={handleSendText}
          onToggleCamera={() => void handleToggleCamera()}
          onToggleMic={handleToggleMicMute}
          onToggleSpeaker={onToggleSpeaker}
          onSwitchCamera={() => void handleSwitchCamera()}
          onToggleQuality={() => void handleToggleQuality()}
          onRetryVideo={() => void handleRetryVideo()}
          onAskOtherCameraOn={() => void handleAskOtherCameraOn()}
          onDismissPeerCameraAsk={() => setPeerAskedCameraOn(false)}
          onSwitchToVoiceOnly={() => void handleSwitchToVoiceOnly()}
          onRetryMicPermission={() => void startLiveMic()}
          onMinimizeStage={() => setVideoStageExpanded(false)}
          onEndCall={() => cleanupVideo(true)}
        />
      )}

      {/* Messages Canvas (Double tap screen = Hug, Triple tap = Silent SOS) */}
      <div
        ref={messageListRef}
        onClick={handleCanvasTap}
        className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 bg-[#FAF9F7] select-none"
      >
        {messages.length === 0 && (
          <div className="py-12 text-center text-sm text-[#71717A] space-y-1">
            <p className="font-medium text-[#52525B]">Say hello gently.</p>
            <p className="text-xs">Double tap anywhere to send a comforting Hug.</p>
          </div>
        )}

        {messages.map((msg) => {
          const isMe = msg.senderId === profile.uid;
          const voiceLoaded = !dataSaver || !!loadedVoiceIds[msg.id];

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
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  isMe
                    ? 'bg-[#0F5C5B] text-white'
                    : 'bg-white border border-[#E5E0D8] text-[#18181B]'
                }`}
              >
                {msg.type === 'voice' ? (
                  voiceLoaded && msg.audioData ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-medium">
                        <Volume2 className="w-4 h-4" />
                        <span>
                          {msg.text} ({estimateDataSizeKb(msg.audioData)} KB)
                          {!speakerEnabled ? ' · Speaker OFF' : ''}
                        </span>
                      </div>
                      <audio
                        controls
                        muted={!speakerEnabled}
                        preload="none"
                        src={msg.audioData}
                        className="max-w-full h-9"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLoadedVoiceIds((prev) => ({ ...prev, [msg.id]: true }));
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                        isMe ? 'bg-white/15 text-white' : 'bg-[#F1EFEA] text-[#18181B]'
                      }`}
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>
                        {copy.tapToLoadVoice} · {estimateDataSizeKb(msg.audioData)} KB
                      </span>
                    </button>
                  )
                ) : (
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                )}

                {msg.helpedCount > 0 && (
                  <div
                    className={`mt-1.5 flex items-center gap-1 text-[11px] font-medium ${
                      isMe ? 'text-amber-200' : 'text-rose-700'
                    }`}
                  >
                    <Heart className="w-3 h-3 fill-current" />
                    <span>
                      {copy.helpedMeBadge} · {msg.helpedCount}
                    </span>
                  </div>
                )}
              </div>
              {isMe ? (
                <span
                  data-testid="msg-delivery-tick"
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B]"
                >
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
              ) : (
                <span className="mt-0.5 text-[10px] text-[#71717A]">
                  Double tap message: +1 Star
                </span>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Inline Safety Warning or Toast */}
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
            title={copy.holdOrTapVoice}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#F1EFEA] hover:bg-[#E5E0D8] text-[#18181B] flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0"
          >
            <Mic className="w-4 h-4 text-[#0F5C5B]" />
            <span className="hidden sm:inline">{copy.holdOrTapVoice}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopVoiceRecording}
            className="min-h-[44px] px-3 rounded-xl bg-rose-600 text-white flex items-center gap-1.5 text-xs font-semibold shrink-0"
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
          className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm text-[#18181B]"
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

      {/* Report Modal */}
      {showReportModal && otherParticipant && (
        <ReportModal
          reporterId={profile.uid}
          reportedUid={otherParticipant.uid}
          reportedName={otherParticipant.name}
          contextType="private_chat"
          contextId={activeChatId}
          onClose={() => setShowReportModal(false)}
          onSubmitted={() => {
            setShowReportModal(false);
            showToast('Report sent safely to Admin & Guardians.');
          }}
        />
      )}

      {/* Post-Chat 1-to-5 Star Rating Modal */}
      {ratingModal?.open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-2xl border border-[#E5E0D8] p-6 text-center space-y-4">
            <h3 className="text-lg font-semibold text-[#18181B]">
              {formatStr(copy.rateTitle, { name: ratingModal.otherName })}
            </h3>
            <p className="text-xs text-[#52525B] leading-relaxed">{copy.rateSubtitle}</p>

            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((starVal) => (
                <button
                  key={starVal}
                  type="button"
                  onClick={() => setSelectedStars(starVal)}
                  aria-label={`${starVal} stars`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-amber-50"
                >
                  <Star
                    className={`w-8 h-8 ${
                      starVal <= selectedStars
                        ? 'text-amber-500 fill-amber-500'
                        : 'text-[#D4D4D8]'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const goNext = ratingModal.findNextAfter;
                  setRatingModal(null);
                  if (goNext) onChatAssigned(null);
                  else onExitHome();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F1EFEA] text-sm font-semibold text-[#18181B]"
              >
                {copy.skipRating}
              </button>
              <button
                type="button"
                disabled={submittingRating}
                onClick={handleSubmitRating}
                className="flex-1 min-h-[44px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] disabled:opacity-60"
              >
                {submittingRating ? 'Saving...' : `${copy.submitRating} (${selectedStars})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

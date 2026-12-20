import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Crown,
  FlaskConical,
  HeartHandshake,
  Home,
  Lock,
  MessageCircle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, db, handleFirestoreError, OperationType } from './firebase';
import { formatStr, t } from './i18n';
import {
  AppScreen,
  LanguageCode,
  PartnerSponsor,
  PrivateRequest,
  UserPrivate,
  UserPublic,
} from './types';
import { DEFAULT_PARTNERS } from './utils/levels';
import { createLocalTestUser, TEST_MARY_CHAT_ID } from './utils/testMode';
import { hasMediaPermissionsAlreadyAllowed } from './utils/videoCall';
import { AvatarView } from './components/AvatarView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroupCirclesView } from './components/GroupCirclesView';
import { GuardianDeskView } from './components/GuardianDeskView';
import { LoginView } from './components/LoginView';
import { MediaPrepModal } from './components/MediaPrepModal';
import { PeopleNeedYouView } from './components/PeopleNeedYouView';
import { PrivateChatView } from './components/PrivateChatView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { SupportSomeoneView } from './components/SupportSomeoneView';
import { TestMaryCard } from './components/TestMaryCard';

const PROFILE_CACHE_KEY = 'someone_cached_profile_v1';
const LANG_CACHE_KEY = 'someone_lang_v1';
const DATASAVER_CACHE_KEY = 'someone_datasaver_v1';
const TEST_MODE_CACHE_KEY = 'someone_test_mode_v1';
const LOCAL_TEST_SESSION_KEY = 'someone_local_test_session_v1';
const SPEAKER_CACHE_KEY = 'someone_speaker_v1';

function readCachedLang(): LanguageCode {
  try {
    const val = localStorage.getItem(LANG_CACHE_KEY) as LanguageCode | null;
    if (val && ['en', 'sw', 'pt', 'hi', 'es', 'fr'].includes(val)) return val;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

function readCachedDataSaver(): boolean {
  try {
    const val = localStorage.getItem(DATASAVER_CACHE_KEY);
    if (val === 'false') return false;
  } catch {
    // ignore
  }
  return true; // Low Data Mode ON by default
}

function hasAutoTestUrlParam(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('testmode') === '1' || params.get('autostart') === '1';
  } catch {
    return false;
  }
}

function readCachedTestMode(): boolean {
  if (hasAutoTestUrlParam()) return true;
  try {
    const val = localStorage.getItem(TEST_MODE_CACHE_KEY);
    if (val === 'false') return false;
  } catch {
    // ignore
  }
  return true; // Test Mode ON by default so Test Mary is ready when no real users are online
}

function readCachedSpeaker(): boolean {
  try {
    const val = localStorage.getItem(SPEAKER_CACHE_KEY);
    if (val === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

function readCachedLocalTestSession(): boolean {
  if (hasAutoTestUrlParam()) return true;
  try {
    return localStorage.getItem(LOCAL_TEST_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

function SomeoneApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserPublic | null>(() => {
    try {
      const raw = localStorage.getItem(PROFILE_CACHE_KEY);
      return raw ? (JSON.parse(raw) as UserPublic) : null;
    } catch {
      return null;
    }
  });
  const [privateInfo, setPrivateInfo] = useState<UserPrivate | null>(null);
  const [profileError, setProfileError] = useState('');

  const [language, setLanguage] = useState<LanguageCode>(readCachedLang);
  const [dataSaver, setDataSaver] = useState<boolean>(readCachedDataSaver);
  const [testMode, setTestMode] = useState<boolean>(readCachedTestMode);
  const [speakerEnabled, setSpeakerEnabled] = useState<boolean>(readCachedSpeaker);
  const [localTestSession, setLocalTestSession] = useState<boolean>(readCachedLocalTestSession);
  const [localTestProfile, setLocalTestProfile] = useState<UserPublic>(() =>
    createLocalTestUser(readCachedLang())
  );

  const [screen, setScreen] = useState<AppScreen>('home');
  const [activePrivateChatId, setActivePrivateChatId] = useState<string | null>(null);
  const [showMediaPrep, setShowMediaPrep] = useState(false);
  const [pendingChatId, setPendingChatId] = useState<string | null>(null);

  const [partners, setPartners] = useState<PartnerSponsor[]>(DEFAULT_PARTNERS);
  const [incomingRequest, setIncomingRequest] = useState<PrivateRequest | null>(null);
  const [lockedGroupNotice, setLockedGroupNotice] = useState(false);

  const activeProfile = profile || (localTestSession ? localTestProfile : null);
  const copy = t(activeProfile?.language || language);

  const updateTestMode = (next: boolean) => {
    setTestMode(next);
    try {
      localStorage.setItem(TEST_MODE_CACHE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const toggleSpeaker = () => {
    setSpeakerEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SPEAKER_CACHE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const enterLocalTestMode = () => {
    updateTestMode(true);
    try {
      localStorage.setItem(LOCAL_TEST_SESSION_KEY, 'true');
    } catch {
      // ignore
    }
    setLocalTestProfile((prev) => ({ ...prev, language }));
    setLocalTestSession(true);
    setProfileError('');
    setScreen('home');
  };

  const openChatWithMediaPrep = async (targetChatId: string | null) => {
    const alreadyAllowed = await hasMediaPermissionsAlreadyAllowed();
    if (alreadyAllowed) {
      setShowMediaPrep(false);
      setPendingChatId(null);
      setActivePrivateChatId(targetChatId);
      setScreen('private_chat');
      return;
    }
    setPendingChatId(targetChatId);
    setShowMediaPrep(true);
  };

  // Auth Readiness Gate (with 3.5s safety fallback so viewers never hang on loading screen)
  useEffect(() => {
    let resolved = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!resolved) {
        setAuthReady(true);
      }
    }, 3500);

    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        resolved = true;
        window.clearTimeout(fallbackTimer);
        setFirebaseUser(user);
        setAuthReady(true);
        if (user) {
          setLocalTestSession(false);
          try {
            localStorage.removeItem(LOCAL_TEST_SESSION_KEY);
          } catch {
            // ignore
          }
        } else {
          setProfile(null);
          setPrivateInfo(null);
          setActivePrivateChatId(null);
          setProfileError('');
          setScreen('home');
          try {
            localStorage.removeItem(PROFILE_CACHE_KEY);
          } catch {
            // ignore
          }
        }
      },
      () => {
        resolved = true;
        window.clearTimeout(fallbackTimer);
        setAuthReady(true);
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  // Load or bootstrap UserPublic + UserPrivate documents
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const uid = firebaseUser.uid;
    const userRef = doc(db, 'users', uid);
    const privRef = doc(db, 'users_private', uid);
    let cancelled = false;

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        setProfileError('Taking longer than expected to load your profile. You can retry or continue in Test Mode.');
      }
    }, 9000);

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const fallbackName =
            firebaseUser.displayName?.trim() ||
            (firebaseUser.phoneNumber ? `Member ${firebaseUser.phoneNumber.slice(-4)}` : 'Kind Friend');

          const newUser: UserPublic = {
            uid,
            name: fallbackName.slice(0, 60),
            profilePicture: '',
            avatarId: 'sun',
            totalStars: 0,
            totalHugs: 0,
            level: 'New SOMEONE',
            language: readCachedLang(),
            isOnline: true,
            role: 'user',
            isMuted: false,
            isBanned: false,
            hasRewardAccount: false,
            lastAwardId: '',
            lastActiveAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newUser);
        } else {
          await updateDoc(userRef, {
            isOnline: true,
            lastActiveAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const privSnap = await getDoc(privRef);
        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid,
            email: (firebaseUser.email || '').slice(0, 160),
            phone: (firebaseUser.phoneNumber || '').slice(0, 32),
            rewardType: '',
            rewardDestination: '',
            rewardNetwork: '',
            dataSaver: readCachedDataSaver(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const pData = privSnap.data() as UserPrivate;
          setPrivateInfo(pData);
          setDataSaver(pData.dataSaver);
        }
      } catch (err) {
        if (!cancelled) {
          setProfileError('Unable to reach server profile right now. Retry or continue in Test Mode.');
        }
        console.error('Firestore profile setup issue:', err);
      }
    };

    void ensureProfile();

    const unsubUser = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          window.clearTimeout(timeoutId);
          setProfileError('');
          const data = snap.data() as UserPublic;
          setProfile(data);
          setLanguage(data.language);
          try {
            localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(data));
            localStorage.setItem(LANG_CACHE_KEY, data.language);
          } catch {
            // ignore
          }
        }
      },
      (err) => {
        setProfileError('Unable to load your profile. Retry or continue in Test Mode.');
        console.error('Firestore user listener issue:', err);
      }
    );

    const unsubPriv = onSnapshot(
      privRef,
      (snap) => {
        if (snap.exists()) {
          const pData = snap.data() as UserPrivate;
          setPrivateInfo(pData);
          setDataSaver(pData.dataSaver);
          try {
            localStorage.setItem(DATASAVER_CACHE_KEY, String(pData.dataSaver));
          } catch {
            // ignore
          }
        }
      },
      (err) => {
        console.error('Firestore private profile listener issue:', err);
      }
    );

    // Pause background online status when tab/app is hidden or closed
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void updateDoc(userRef, {
          isOnline: false,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } else if (document.visibilityState === 'visible') {
        void updateDoc(userRef, {
          isOnline: true,
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      unsubUser();
      unsubPriv();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authReady, firebaseUser?.uid]);

  // Listen to active Partner sponsorships from Firestore (merge with default St Mary Church)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const q = query(
      collection(db, 'partners'),
      where('isActive', '==', true),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setPartners(DEFAULT_PARTNERS);
          return;
        }
        const live = snap.docs.map((d) => d.data() as PartnerSponsor);
        const liveIds = new Set(live.map((l) => l.id));
        const merged = [
          ...live,
          ...DEFAULT_PARTNERS.filter((d) => !liveIds.has(d.id)),
        ];
        setPartners(merged);
      },
      () => {
        setPartners(DEFAULT_PARTNERS);
      }
    );
    return unsub;
  }, [authReady, firebaseUser?.uid]);

  // Listen for incoming Private Talk Requests (from Group Circles) & accepted outgoing requests
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const qIncoming = query(
      collection(db, 'private_requests'),
      where('recipientId', '==', uid),
      where('status', '==', 'pending'),
      limit(5)
    );
    const unsubIn = onSnapshot(
      qIncoming,
      (snap) => {
        if (!snap.empty) {
          setIncomingRequest(snap.docs[0].data() as PrivateRequest);
        } else {
          setIncomingRequest(null);
        }
      },
      (err) => {
        console.error('Firestore incoming requests listener issue:', err);
      }
    );

    const qAccepted = query(
      collection(db, 'private_requests'),
      where('senderId', '==', uid),
      where('status', '==', 'accepted'),
      limit(3)
    );
    const unsubAcc = onSnapshot(
      qAccepted,
      (snap) => {
        const docWithChat = snap.docs
          .map((d) => d.data() as PrivateRequest)
          .find((r) => r.chatId && r.chatId !== activePrivateChatId);
        if (docWithChat && screen === 'group_circles') {
          setActivePrivateChatId(docWithChat.chatId);
          setScreen('private_chat');
        }
      },
      () => {
        // ignore
      }
    );

    return () => {
      unsubIn();
      unsubAcc();
    };
  }, [authReady, firebaseUser?.uid, screen, activePrivateChatId]);

  const handleRespondPrivateRequest = async (accept: boolean) => {
    if (!incomingRequest || !activeProfile || !firebaseUser) return;
    const reqRef = doc(db, 'private_requests', incomingRequest.id);

    if (!accept) {
      await updateDoc(reqRef, {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
      setIncomingRequest(null);
      return;
    }

    const chatId = `gr_${Date.now()}_${incomingRequest.senderId.slice(0, 6)}_${activeProfile.uid.slice(0, 6)}`;
    try {
      const senderSnap = await getDoc(doc(db, 'users', incomingRequest.senderId));
      const senderData = senderSnap.exists() ? (senderSnap.data() as UserPublic) : null;

      const batch = writeBatch(db);
      batch.set(doc(db, 'private_chats', chatId), {
        id: chatId,
        participantIds: [incomingRequest.senderId, activeProfile.uid],
        userAId: incomingRequest.senderId,
        userAName: incomingRequest.senderName,
        userAAvatar: senderData?.avatarId || 'sun',
        userAPicture: senderData?.profilePicture || '',
        userALevel: senderData?.level || incomingRequest.senderLevel,
        userALang: senderData?.language || 'en',
        userBId: activeProfile.uid,
        userBName: activeProfile.name,
        userBAvatar: activeProfile.avatarId,
        userBPicture: activeProfile.profilePicture || '',
        userBLevel: activeProfile.level,
        userBLang: activeProfile.language,
        status: 'active',
        endedBy: '',
        source: 'group_request',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(reqRef, {
        status: 'accepted',
        chatId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setIncomingRequest(null);
      setActivePrivateChatId(chatId);
      setScreen('private_chat');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `private_requests/${incomingRequest.id}`);
    }
  };

  if (!authReady && !localTestSession) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex flex-col items-center justify-center p-6 gap-4 text-center">
        <p className="text-sm font-medium text-[#52525B]">Opening SOMEONE...</p>
        <button
          type="button"
          onClick={enterLocalTestMode}
          className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E5E0D8] text-xs font-semibold text-[#0F5C5B] hover:bg-[#F1EFEA]"
        >
          Open Test Mode Now
        </button>
      </div>
    );
  }

  if (!firebaseUser && !localTestSession) {
    return (
      <LoginView
        language={language}
        onChangeLanguage={(lang) => {
          setLanguage(lang);
          try {
            localStorage.setItem(LANG_CACHE_KEY, lang);
          } catch {
            // ignore
          }
        }}
        onEnterTestMode={enterLocalTestMode}
      />
    );
  }

  if (!activeProfile) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-[#E5E0D8] rounded-2xl p-6 text-center space-y-4">
          {profileError ? (
            <>
              <ShieldAlert className="w-7 h-7 text-amber-600 mx-auto" />
              <p className="text-sm font-medium text-[#18181B]">{profileError}</p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold"
                >
                  Retry Connection
                </button>
                <button
                  type="button"
                  onClick={enterLocalTestMode}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F1EFEA] text-[#18181B] text-xs font-semibold"
                >
                  Continue in Test Mode
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-[#52525B]">Preparing your sanctuary...</p>
              <button
                type="button"
                onClick={enterLocalTestMode}
                className="min-h-[44px] px-4 rounded-xl bg-[#F1EFEA] text-[#0F5C5B] text-xs font-semibold"
              >
                Continue in Test Mode
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (activeProfile.isBanned) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-rose-700">Account Suspended</h1>
          <p className="text-sm text-[#52525B]">
            This account was removed by Guardians or Admin to protect community kindness and safety.
          </p>
        </div>
      </div>
    );
  }

  const userEmail = firebaseUser?.email || '';
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL;
  const isSuper = activeProfile.totalStars >= 3500 || isAdmin;
  const isGuardian = activeProfile.totalStars >= 10000 || isAdmin;
  const groupUnlocked = activeProfile.totalStars >= 1000 || isAdmin || (testMode && localTestSession);

  // Never render an empty main content area if a gated route becomes inaccessible
  const effectiveScreen: AppScreen =
    screen === 'guardian_desk' && !isGuardian
      ? 'home'
      : screen === 'people_need_you' && !isSuper && !testMode
      ? 'home'
      : screen === 'group_circles' && !groupUnlocked
      ? 'home'
      : screen;

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#18181B] flex flex-col pb-20 md:pb-6">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E5E0D8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => {
              setLockedGroupNotice(false);
              setScreen('home');
            }}
            className="text-lg font-bold tracking-tight text-[#0F5C5B] whitespace-nowrap shrink-0"
          >
            SOMEONE
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#52525B]">
            <button
              type="button"
              onClick={() => setScreen('home')}
              className={`whitespace-nowrap shrink-0 hover:text-[#18181B] ${
                effectiveScreen === 'home' ? 'text-[#0F5C5B] font-semibold' : ''
              }`}
            >
              {copy.navHome}
            </button>
            <button
              type="button"
              onClick={() => setScreen('support_someone')}
              className={`whitespace-nowrap shrink-0 hover:text-[#18181B] ${
                effectiveScreen === 'support_someone' ? 'text-[#0F5C5B] font-semibold' : ''
              }`}
            >
              {copy.supportSomeoneTitle}
            </button>
            {(isSuper || testMode) && (
              <button
                type="button"
                onClick={() => setScreen('people_need_you')}
                className={`whitespace-nowrap shrink-0 hover:text-[#18181B] flex items-center gap-1 ${
                  effectiveScreen === 'people_need_you' ? 'text-amber-700 font-semibold' : ''
                }`}
              >
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>{copy.navNeedYou}</span>
              </button>
            )}
            {isGuardian && (
              <button
                type="button"
                onClick={() => setScreen('guardian_desk')}
                className={`whitespace-nowrap shrink-0 hover:text-[#18181B] flex items-center gap-1 ${
                  effectiveScreen === 'guardian_desk' ? 'text-amber-700 font-semibold' : ''
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                <span>{copy.navGuardian}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setScreen('settings')}
              className={`whitespace-nowrap shrink-0 hover:text-[#18181B] ${
                effectiveScreen === 'settings' ? 'text-[#0F5C5B] font-semibold' : ''
              }`}
            >
              {copy.navSettings}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            {(isSuper || testMode) && (
              <button
                type="button"
                onClick={() => setScreen('people_need_you')}
                aria-label={copy.navNeedYou}
                className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-amber-50 text-amber-600"
              >
                <Crown className="w-4 h-4" />
              </button>
            )}
            {isGuardian && (
              <button
                type="button"
                onClick={() => setScreen('guardian_desk')}
                aria-label={copy.navGuardian}
                className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-amber-50 text-amber-700"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setScreen('profile')}
              className="flex items-center gap-2.5 shrink-0 min-h-[40px] rounded-xl px-2 hover:bg-[#F1EFEA]"
            >
              <AvatarView
                name={activeProfile.name}
                avatarId={activeProfile.avatarId}
                profilePicture={activeProfile.profilePicture}
                level={activeProfile.level}
                size="sm"
              />
              <span className="hidden sm:inline text-xs font-semibold text-[#18181B] max-w-[110px] truncate">
                {activeProfile.name}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Incoming Private Talk Request Banner */}
      {incomingRequest && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 py-3">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#18181B]">
              {formatStr(copy.incomingRequestTitle, { name: incomingRequest.senderName })}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleRespondPrivateRequest(false)}
                className="min-h-[40px] px-4 rounded-xl bg-white border border-[#E5E0D8] text-xs font-semibold text-[#18181B]"
              >
                {copy.no}
              </button>
              <button
                type="button"
                onClick={() => handleRespondPrivateRequest(true)}
                className="min-h-[40px] px-4 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold"
              >
                {copy.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-6">
        {effectiveScreen === 'home' && (
          <div className="min-h-[65vh] flex flex-col justify-center max-w-4xl mx-auto space-y-6">
            <div className="space-y-1.5 text-center sm:text-left">
              <h1 className="font-serif-warm text-2xl sm:text-4xl font-semibold text-[#18181B] text-balance">
                {copy.tagline}
              </h1>
              <p className="text-xs text-[#52525B]">{copy.notDatingRule}</p>
            </div>

            {/* 2 Big Primary Chat Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Button 1: Private Chat */}
              <button
                type="button"
                onClick={() => openChatWithMediaPrep(null)}
                className="min-h-[190px] sm:min-h-[220px] text-left rounded-3xl bg-[#0F5C5B] hover:bg-[#0C4A49] text-white p-7 sm:p-8 flex flex-col justify-between gap-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C5B]"
              >
                <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
                  <MessageCircle className="w-6 h-6 text-white" />
                </div>
                <div className="space-y-1.5">
                  <span className="block text-2xl sm:text-3xl font-bold tracking-tight">
                    {copy.privateChat}
                  </span>
                  <span className="block text-sm text-white/85 leading-relaxed">
                    {copy.privateChatSub}
                  </span>
                </div>
              </button>

              {/* Button 2: Group Chat */}
              <button
                type="button"
                onClick={() => {
                  if (!groupUnlocked) {
                    setLockedGroupNotice(true);
                  } else {
                    setScreen('group_circles');
                  }
                }}
                className={`min-h-[190px] sm:min-h-[220px] text-left rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-4 border transition-colors ${
                  groupUnlocked
                    ? 'bg-white border-[#E5E0D8] hover:border-[#0F5C5B] text-[#18181B]'
                    : 'bg-[#F1EFEA] border-[#E5E0D8] text-[#18181B]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-12 h-12 rounded-2xl bg-[#0F5C5B]/10 flex items-center justify-center">
                    {groupUnlocked ? (
                      <Users className="w-6 h-6 text-[#0F5C5B]" />
                    ) : (
                      <Lock className="w-6 h-6 text-[#52525B]" />
                    )}
                  </div>
                  {!groupUnlocked && (
                    <span className="text-xs font-semibold tabular-nums text-[#52525B]">
                      {activeProfile.totalStars} / 1000 stars
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="block text-2xl sm:text-3xl font-bold tracking-tight">
                    {copy.groupChat}
                  </span>
                  <span className="block text-sm text-[#52525B] leading-relaxed">
                    {groupUnlocked
                      ? copy.groupChatSub
                      : formatStr(copy.lockedGroupText, { stars: activeProfile.totalStars })}
                  </span>
                </div>
              </button>
            </div>

            {lockedGroupNotice && !groupUnlocked && (
              <div className="p-4 rounded-2xl bg-white border border-[#E5E0D8] text-sm text-[#18181B] flex flex-wrap items-center justify-between gap-3">
                <span>{formatStr(copy.lockedGroupText, { stars: activeProfile.totalStars })}</span>
                <button
                  type="button"
                  onClick={() => openChatWithMediaPrep(null)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold"
                >
                  Start Private Chat to Earn Stars
                </button>
              </div>
            )}

            {/* Test Mode Status Bar & Test Mary Companion */}
            <section className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2 text-xs text-[#52525B]">
                  <FlaskConical className="w-4 h-4 text-[#0F5C5B]" />
                  <span>
                    <strong className="text-[#18181B]">Test Mode</strong>
                    {' · '}
                    {testMode
                      ? 'Showing Test Mary when no real users are online'
                      : 'Turn ON to test with simulated online user Test Mary'}
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={testMode}
                  onClick={() => updateTestMode(!testMode)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors ${
                    testMode
                      ? 'bg-[#0F5C5B] border-[#0F5C5B] text-white hover:bg-[#0C4A49]'
                      : 'bg-white border-[#E5E0D8] text-[#18181B] hover:bg-[#F1EFEA]'
                  }`}
                >
                  Test Mode: {testMode ? 'ON' : 'OFF'}
                </button>
              </div>

              {testMode && (
                <TestMaryCard onStartChat={() => openChatWithMediaPrep(TEST_MARY_CHAT_ID)} />
              )}
            </section>
          </div>
        )}

        {effectiveScreen === 'private_chat' && (
          <PrivateChatView
            profile={activeProfile}
            dataSaver={dataSaver}
            testMode={testMode}
            speakerEnabled={speakerEnabled}
            activeChatId={activePrivateChatId}
            onChatAssigned={(cid) => setActivePrivateChatId(cid)}
            onToggleSpeaker={toggleSpeaker}
            onEnsureSpeakerOn={() => {
              setSpeakerEnabled(true);
              try {
                localStorage.setItem(SPEAKER_CACHE_KEY, 'true');
              } catch {
                // ignore
              }
            }}
            onToggleTestMode={updateTestMode}
            onTestMaryStarsAwarded={(stars) => {
              if (!firebaseUser) {
                setLocalTestProfile((prev) => ({
                  ...prev,
                  totalStars: prev.totalStars + stars,
                }));
              }
            }}
            onExitHome={() => {
              setActivePrivateChatId(null);
              setScreen('home');
            }}
          />
        )}

        {effectiveScreen === 'group_circles' && (
          <GroupCirclesView
            profile={activeProfile}
            userEmail={userEmail}
            dataSaver={dataSaver}
            testMode={testMode}
            speakerEnabled={speakerEnabled}
            partners={partners}
            onToggleSpeaker={toggleSpeaker}
            onOpenPrivateChat={(cid) => {
              setActivePrivateChatId(cid);
              setScreen('private_chat');
            }}
            onGoToPrivateMatch={() => openChatWithMediaPrep(null)}
          />
        )}

        {effectiveScreen === 'profile' && (
          <ProfileView
            profile={activeProfile}
            privateInfo={privateInfo}
            onUpdated={() => {}}
            onLocalUpdate={(updates) => {
              setLocalTestProfile((prev) => ({ ...prev, ...updates }));
            }}
          />
        )}

        {effectiveScreen === 'people_need_you' && (isSuper || testMode) && (
          <PeopleNeedYouView
            profile={activeProfile}
            testMode={testMode}
            onConnectChat={(cid) => openChatWithMediaPrep(cid)}
          />
        )}

        {effectiveScreen === 'guardian_desk' && isGuardian && <GuardianDeskView />}

        {effectiveScreen === 'support_someone' && (
          <SupportSomeoneView
            profile={activeProfile}
            userEmail={userEmail}
            partners={partners}
          />
        )}

        {effectiveScreen === 'settings' && (
          <SettingsView
            profile={activeProfile}
            dataSaver={dataSaver}
            testMode={testMode}
            speakerEnabled={speakerEnabled}
            onToggleDataSaver={(next) => {
              setDataSaver(next);
              try {
                localStorage.setItem(DATASAVER_CACHE_KEY, String(next));
              } catch {
                // ignore
              }
            }}
            onToggleTestMode={updateTestMode}
            onToggleSpeaker={toggleSpeaker}
            onChangeLanguage={(lang) => {
              setLanguage(lang);
              if (!firebaseUser) {
                setLocalTestProfile((prev) => ({ ...prev, language: lang }));
              }
              try {
                localStorage.setItem(LANG_CACHE_KEY, lang);
              } catch {
                // ignore
              }
            }}
            onExitTestModeSession={() => {
              try {
                localStorage.removeItem(LOCAL_TEST_SESSION_KEY);
              } catch {
                // ignore
              }
              setLocalTestSession(false);
              setActivePrivateChatId(null);
              setScreen('home');
            }}
          />
        )}
      </main>

      {/* Microphone & Camera Permission + Sound Test Popup Before Chat Starts */}
      <MediaPrepModal
        open={showMediaPrep}
        speakerEnabled={speakerEnabled}
        onToggleSpeaker={toggleSpeaker}
        onProceedToChat={() => {
          setShowMediaPrep(false);
          setActivePrivateChatId(pendingChatId);
          setPendingChatId(null);
          setScreen('private_chat');
        }}
        onCancel={() => {
          setShowMediaPrep(false);
          setPendingChatId(null);
        }}
      />

      {/* Mobile Thumb-Zone Bottom Bar (Slim 56px, fits well within 15% cap) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#E5E0D8] grid grid-cols-4 h-14">
        <button
          type="button"
          onClick={() => setScreen('home')}
          className={`flex flex-col items-center justify-center text-[10px] font-medium ${
            effectiveScreen === 'home' ? 'text-[#0F5C5B] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span>{copy.navHome}</span>
        </button>

        <button
          type="button"
          onClick={() => setScreen('support_someone')}
          className={`flex flex-col items-center justify-center text-[10px] font-medium ${
            effectiveScreen === 'support_someone' ? 'text-[#0F5C5B] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <HeartHandshake className="w-5 h-5 mb-0.5" />
          <span>{copy.navSupport}</span>
        </button>

        <button
          type="button"
          onClick={() => setScreen('profile')}
          className={`flex flex-col items-center justify-center text-[10px] font-medium ${
            effectiveScreen === 'profile' ? 'text-[#0F5C5B] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <UserIcon className="w-5 h-5 mb-0.5" />
          <span>{copy.navProfile}</span>
        </button>

        <button
          type="button"
          onClick={() => setScreen('settings')}
          className={`flex flex-col items-center justify-center text-[10px] font-medium ${
            effectiveScreen === 'settings' ? 'text-[#0F5C5B] font-semibold' : 'text-[#52525B]'
          }`}
        >
          <Settings className="w-5 h-5 mb-0.5" />
          <span>{copy.navSettings}</span>
        </button>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SomeoneApp />
    </ErrorBoundary>
  );
}

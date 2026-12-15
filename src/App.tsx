import React, { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  doc,
  getDoc,
  updateDoc,
  setDoc,
  collection,
  onSnapshot,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { auth, db, testConnection } from './firebase';
import { UserProfile, resolveTheme, isThemeLight } from './types';
import Auth from './components/Auth';
import ChatsHub from './components/ChatsHub';
import ChatWindow from './components/ChatWindow';
import Settings from './components/Settings';
import Stories from './components/Stories';
import { motion, AnimatePresence } from 'motion/react';
import { AppLogo, KonnectText } from './components/AppLogo';
import {
  MessageSquare,
  Film,
  X,
  Contact,
  Sun,
  Moon,
  Settings as SettingsIcon,
  UserPlus,
} from 'lucide-react';
import { setGoogleAccessToken } from './googleTokenStore';
import { subscribeUserToPush, sendPushToUser } from './lib/webPush';
import { WinterOverlay, WinterSnowBackdrop } from './components/WinterOverlay';
import { syncOxaWinterAnnouncement } from './lib/winterAnnouncement';

// @ts-ignore
import neuroxAvatar from './assets/images/neurox_ai_avatar_1795956801544.jpg';
// @ts-ignore
import oxaStudiosLogo from './assets/images/oxa_studios_logo_1795956801452.jpg';
// @ts-ignore
import avatarPresetOne from './assets/images/avatar_preset_one_1795956801740.jpg';

const getBotPhotoURL = (uid: string, url: string | undefined): string => {
  if (uid === 'orion-ai') return neuroxAvatar;
  if (uid === 'oxa-studios' || uid === 'oxa-llc') return oxaStudiosLogo;
  return url || avatarPresetOne;
};

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  declare props: { children: React.ReactNode };
  state: { hasError: boolean; message: string } = { hasError: false, message: '' };

  constructor(props: { children: React.ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-sky-900/70 bg-[#050C18] p-6 text-center space-y-4">
            <AppLogo variant="wordmark" className="h-9 w-auto mx-auto" />
            <h2 className="font-display text-lg font-bold">
              <KonnectText text="Konnect encountered a display issue" />
            </h2>
            <p className="text-xs text-slate-400">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function KonnectWorkspace() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profilesMap, setProfilesMap] = useState<Record<string, UserProfile>>({});
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activePartner, setActivePartner] = useState<UserProfile | null>(null);
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [callChatSession, setCallChatSession] = useState<{
    chatId: string;
    partner: UserProfile;
  } | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showStories, setShowStories] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    'profile' | 'theme' | 'privacy' | 'sounds' | 'contacts'
  >('profile');
  const [addFriendSignal, setAddFriendSignal] = useState(0);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasRoutedOnMount, setHasRoutedOnMount] = useState(false);

  const [activeNotification, setActiveNotification] = useState<{
    type: 'message' | 'call';
    title: string;
    body: string;
    icon: string;
    onClick: () => void;
  } | null>(null);

  // Sync Tailwind dark class & cached winter flag
  useEffect(() => {
    const light = isThemeLight(profile?.theme);
    document.documentElement.classList.toggle('dark', !light);
    if (profile) {
      localStorage.setItem('konnect_winter_effects', String(profile.winterEffects !== false));
    }
  }, [profile?.theme, profile?.winterEffects]);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    if (!window.visualViewport) return;
    const handleResize = () => setViewportHeight(window.visualViewport?.height || null);
    window.visualViewport.addEventListener('resize', handleResize);
    window.visualViewport.addEventListener('scroll', handleResize);
    handleResize();
    return () => {
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
    };
  }, []);

  // Fast 500ms cap on splash loader
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 500);
    return () => clearTimeout(timer);
  }, []);

  const syncProfile = async (uid: string) => {
    try {
      const docRef = doc(db, 'profiles', uid);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const pData = snap.data() as UserProfile;
        await updateDoc(docRef, { status: 'online', lastSeen: new Date() });
        setProfile({ ...pData, status: 'online', lastSeen: new Date() });
      } else {
        setProfile(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        await syncProfile(firebaseUser.uid);
      } else {
        setUser(null);
        setProfile(null);
        setActiveChatId(null);
        setActivePartner(null);
        setFriendIds([]);
        setTotalUnread(0);
        setGoogleAccessToken(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync profiles map in real-time
  useEffect(() => {
    if (!user) {
      setProfilesMap({});
      return;
    }
    const unsubscribe = onSnapshot(
      collection(db, 'profiles'),
      (snapshot) => {
        const map: Record<string, UserProfile> = {};
        snapshot.forEach((docSnap) => {
          map[docSnap.id] = docSnap.data() as UserProfile;
        });
        setProfilesMap(map);
      },
      (err) => {
        console.warn('Profiles sync warning:', err);
      }
    );
    return () => unsubscribe();
  }, [user]);

  // Presence heartbeat
  useEffect(() => {
    if (!profile || !user) return;
    const interval = setInterval(async () => {
      try {
        await updateDoc(doc(db, 'profiles', user.uid), { lastSeen: new Date(), status: 'online' });
      } catch {}
    }, 60000);
    return () => clearInterval(interval);
  }, [profile, user]);

  // Seed local Neurox AI & Oxa Studios channels
  useEffect(() => {
    if (!profile) return;

    const bots = [
      {
        uid: 'orion-ai',
        welcomeMessage:
          'Hello! I am Neurox AI by Oxa Studios. Ask me anything or switch to Wikipedia mode for quick summaries.',
      },
      {
        uid: 'oxa-studios',
        welcomeMessage:
          'Welcome to Konnect by Oxa Studios! Explore White & Blue and Black & Blue themes, Stories, voice notes, and HD calling.',
      },
    ];

    for (const bot of bots) {
      const localChatKey = `konnect_local_chat_${bot.uid}_${profile.uid}`;
      const localMsgsKey = `konnect_local_messages_${bot.uid}_${profile.uid}`;

      if (!localStorage.getItem(localChatKey)) {
        localStorage.setItem(
          localChatKey,
          JSON.stringify({
            id: `${bot.uid}-chat-${profile.uid}`,
            participants: [profile.uid, bot.uid],
            lastMessage: {
              text: bot.welcomeMessage,
              timestamp: new Date().toISOString(),
              senderId: bot.uid,
            },
            unreadCount: { [profile.uid]: 0, [bot.uid]: 0 },
          })
        );
      }

      if (!localStorage.getItem(localMsgsKey)) {
        localStorage.setItem(
          localMsgsKey,
          JSON.stringify([
            {
              id: `welcome-${Date.now()}-${bot.uid}`,
              senderId: bot.uid,
              receiverId: profile.uid,
              text: bot.welcomeMessage,
              timestamp: new Date().toISOString(),
              type: 'text',
              read: true,
            },
          ])
        );
      }
    }

    syncOxaWinterAnnouncement(profile.uid);
    window.dispatchEvent(new Event('storage'));
  }, [profile?.uid]);

  // Offline status on close
  useEffect(() => {
    if (!profile) return;
    const handleOffline = async () => {
      try {
        await updateDoc(doc(db, 'profiles', profile.uid), { status: 'offline' });
      } catch {}
    };
    window.addEventListener('beforeunload', handleOffline);
    return () => window.removeEventListener('beforeunload', handleOffline);
  }, [profile]);

  // Register background Web Push notifications
  useEffect(() => {
    if (!profile) return;
    const initPush = async () => {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'default') {
          await Notification.requestPermission().catch(() => {});
        }
        await subscribeUserToPush(profile.uid).catch(() => {});
      }
    };
    initPush();
  }, [profile?.uid]);

  const triggerNotification = (notif: {
    type: 'message' | 'call';
    title: string;
    body: string;
    icon: string;
    onClick: () => void;
  }) => {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      document.hidden
    ) {
      try {
        const nativeNotif = new Notification(notif.title, {
          body: notif.body,
          icon: notif.icon,
        });
        nativeNotif.onclick = () => {
          window.focus();
          notif.onClick();
          nativeNotif.close();
        };
      } catch {}
    }

    setActiveNotification(notif);
    setTimeout(() => {
      setActiveNotification((current) => (current === notif ? null : current));
    }, 5000);
  };

  // Global listener for incoming messages, calls, and true friend list
  useEffect(() => {
    if (!profile) return;

    const q = query(collection(db, 'chats'), where('participants', 'array-contains', profile.uid));
    let isInitialLoad = true;
    const lastNotifiedTimestamps: Record<string, any> = {};

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const derivedFriends = new Set<string>();

      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.isGroup && Array.isArray(data.participants)) {
          const partnerUid = data.participants.find((uid: string) => uid !== profile.uid);
          if (
            partnerUid &&
            partnerUid !== 'orion-ai' &&
            partnerUid !== 'oxa-studios' &&
            partnerUid !== 'oxa-llc'
          ) {
            derivedFriends.add(partnerUid);
          }
        }
      });
      setFriendIds(Array.from(derivedFriends));

      let unreadSum = 0;
      snapshot.docs.forEach((docSnap) => {
        const uCount = docSnap.data()?.unreadCount?.[profile.uid];
        if (typeof uCount === 'number' && uCount > 0) unreadSum += uCount;
      });
      setTotalUnread(unreadSum);
      document.title = unreadSum > 0 ? `(${unreadSum}) Konnect by Oxa Studios` : 'Konnect by Oxa Studios';

      if (isInitialLoad) {
        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.lastMessage?.timestamp) {
            lastNotifiedTimestamps[docSnap.id] = data.lastMessage.timestamp;
          }
        });
        isInitialLoad = false;
        return;
      }

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const chatId = docSnap.id;
        const lastMsg = data.lastMessage;
        const activeCall = data.activeCall;

        if (
          lastMsg &&
          lastMsg.senderId !== profile.uid &&
          lastMsg.senderId !== 'orion-ai' &&
          lastMsg.senderId !== 'oxa-studios' &&
          lastMsg.senderId !== 'oxa-llc'
        ) {
          const storedTs = lastNotifiedTimestamps[chatId];
          const newTs = lastMsg.timestamp;
          if (newTs) {
            const storedTime = storedTs
              ? storedTs.toDate
                ? storedTs.toDate().getTime()
                : new Date(storedTs).getTime()
              : 0;
            const newTime = newTs.toDate ? newTs.toDate().getTime() : new Date(newTs).getTime();

            if (newTime > storedTime) {
              lastNotifiedTimestamps[chatId] = newTs;
              if (activeChatId !== chatId) {
                const senderProfile = profilesMap[lastMsg.senderId];
                if (senderProfile) {
                  triggerNotification({
                    type: 'message',
                    title: senderProfile.displayName,
                    body: lastMsg.text || 'New message',
                    icon: getBotPhotoURL(senderProfile.uid, senderProfile.photoURL),
                    onClick: () => handleSelectChat(chatId, senderProfile),
                  });
                }
              }
            }
          }
        }

        if (activeCall && activeCall.status === 'ringing' && activeCall.receiverId === profile.uid) {
          const callSessionKey = `call_notified_${activeCall.id}`;
          if (!sessionStorage.getItem(callSessionKey)) {
            sessionStorage.setItem(callSessionKey, 'true');
            const callerProfile = profilesMap[activeCall.callerId];
            if (callerProfile) {
              triggerNotification({
                type: 'call',
                title: callerProfile.displayName,
                body: `Incoming ${activeCall.type} call`,
                icon: getBotPhotoURL(callerProfile.uid, callerProfile.photoURL),
                onClick: () => handleSelectChat(chatId, callerProfile),
              });
            }
          }
        }
      }
    });

    return () => unsubscribe();
  }, [profile?.uid, activeChatId, profilesMap]);

  const handleAuthSuccess = (newProfile: UserProfile) => {
    setProfile(newProfile);
    setUser(auth.currentUser);
  };

  const handleUpdateProfileState = (updated: UserProfile) => {
    setProfile(updated);
  };

  const handleToggleLightDark = async () => {
    if (!profile) return;
    const currentlyLight = isThemeLight(profile.theme);
    const nextTheme = currentlyLight ? 'black-blue' : 'white-blue';
    const updated = { ...profile, theme: nextTheme };
    setProfile(updated);
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { theme: nextTheme });
    } catch (err) {
      console.error('Failed to update theme preference:', err);
    }
  };

  const navigateToDashboard = () => {
    setShowStories(false);
    setShowSettings(false);
    if (callChatSession) {
      setIsCallMinimized(true);
    }
    setActiveChatId(null);
    setActivePartner(null);
    if (window.location.pathname !== '/konnectmain') {
      window.history.pushState(null, '', '/konnectmain');
    }
  };

  const navigateToStories = () => {
    setShowStories(true);
    setShowSettings(false);
    if (window.location.pathname !== '/stories') {
      window.history.pushState(null, '', '/stories');
    }
  };

  const navigateToSettings = (
    tab: 'profile' | 'theme' | 'privacy' | 'sounds' | 'contacts' = 'profile'
  ) => {
    setSettingsTab(tab);
    setShowSettings(true);
    setShowStories(false);
    if (window.location.pathname !== '/settings') {
      window.history.pushState(null, '', '/settings');
    }
  };

  const handleSelectChat = (chatId: string, partner: UserProfile) => {
    let sanitizedPartner = partner;
    if (partner.uid === 'orion-ai') {
      sanitizedPartner = {
        ...partner,
        displayName: 'Neurox AI',
        username: 'neurox_ai',
        photoURL: neuroxAvatar,
        bio: 'Intelligent assistant inside Konnect by Oxa Studios.',
      };
    } else if (partner.uid === 'oxa-studios' || partner.uid === 'oxa-llc') {
      sanitizedPartner = {
        ...partner,
        uid: 'oxa-studios',
        displayName: 'Oxa Studios',
        username: 'oxa_studios',
        photoURL: oxaStudiosLogo,
        bio: 'Official product updates and announcements from Oxa Studios.',
      };
    }
    setActiveChatId(chatId);
    setActivePartner(sanitizedPartner);
    setShowStories(false);
    setShowSettings(false);
    const targetPath =
      sanitizedPartner.uid === 'orion-ai'
        ? '/chat/friends/neuroxai'
        : sanitizedPartner.uid === 'oxa-studios'
          ? '/chat/friends/oxastudios'
          : `/chat/friends/${sanitizedPartner.uid}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  };

  const openChatWithFriend = async (friendUid: string) => {
    if (!profile) return;
    if (friendUid === 'orion-ai' || friendUid === 'neuroxai') {
      handleSelectChat(`orion-ai-chat-${profile.uid}`, {
        uid: 'orion-ai',
        displayName: 'Neurox AI',
        username: 'neurox_ai',
        photoURL: neuroxAvatar,
        bio: 'Intelligent assistant inside Konnect by Oxa Studios.',
        status: 'online',
        theme: profile.theme,
      } as UserProfile);
      return;
    }

    if (friendUid === 'oxa-studios' || friendUid === 'oxastudios' || friendUid === 'oxa-llc') {
      handleSelectChat(`oxa-studios-chat-${profile.uid}`, {
        uid: 'oxa-studios',
        displayName: 'Oxa Studios',
        username: 'oxa_studios',
        photoURL: oxaStudiosLogo,
        bio: 'Official product updates and announcements from Oxa Studios.',
        status: 'online',
        theme: profile.theme,
      } as UserProfile);
      return;
    }

    try {
      const friendSnap = await getDoc(doc(db, 'profiles', friendUid));
      if (!friendSnap.exists()) return;
      const friendProfile = friendSnap.data() as UserProfile;

      const q = query(collection(db, 'chats'), where('participants', 'array-contains', profile.uid));
      const qSnap = await getDocs(q);
      let foundChatId: string | null = null;
      qSnap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.participants?.includes(friendUid) && !data.isGroup) {
          foundChatId = docSnap.id;
        }
      });

      if (foundChatId) {
        handleSelectChat(foundChatId, friendProfile);
      } else {
        const newChatRef = doc(collection(db, 'chats'));
        await setDoc(newChatRef, {
          participants: [profile.uid, friendUid],
          lastMessage: {
            text: 'Connected on Konnect',
            timestamp: new Date(),
            senderId: profile.uid,
          },
          unreadCount: { [profile.uid]: 0, [friendUid]: 0 },
        });
        handleSelectChat(newChatRef.id, friendProfile);
      }
    } catch (e) {
      console.error('Error opening chat with friend:', e);
    }
  };

  const handleReplyToStory = async (targetUserId: string, replyText: string) => {
    if (!profile || !replyText.trim()) return;
    try {
      const targetSnap = await getDoc(doc(db, 'profiles', targetUserId));
      if (!targetSnap.exists()) return;
      const targetProfile = targetSnap.data() as UserProfile;

      const q = query(collection(db, 'chats'), where('participants', 'array-contains', profile.uid));
      const qSnap = await getDocs(q);
      let foundChatId: string | null = null;
      qSnap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.participants?.includes(targetUserId) && !data.isGroup) {
          foundChatId = docSnap.id;
        }
      });

      let targetChatId = foundChatId;
      if (!targetChatId) {
        const newChatRef = doc(collection(db, 'chats'));
        await setDoc(newChatRef, {
          participants: [profile.uid, targetUserId],
          lastMessage: {
            text: `Replied to story: ${replyText}`,
            timestamp: new Date(),
            senderId: profile.uid,
          },
          unreadCount: { [profile.uid]: 0, [targetUserId]: 0 },
        });
        targetChatId = newChatRef.id;
      }

      const textPayload = `Replied to your story: ${replyText.trim()}`;
      await addDoc(collection(db, 'chats', targetChatId, 'messages'), {
        senderId: profile.uid,
        receiverId: targetUserId,
        senderName: profile.displayName,
        text: textPayload,
        timestamp: serverTimestamp() || new Date(),
        type: 'text',
        read: false,
      });

      await updateDoc(doc(db, 'chats', targetChatId), {
        lastMessage: {
          text: textPayload,
          timestamp: new Date(),
          senderId: profile.uid,
        },
        [`unreadCount.${targetUserId}`]: increment(1),
      });

      sendPushToUser(
        targetUserId,
        profile.displayName,
        textPayload,
        profile.email,
        'message',
        targetChatId
      ).catch(() => {});

      handleSelectChat(targetChatId, targetProfile);
    } catch (err) {
      console.error('Failed to send story reply:', err);
    }
  };

  // Initial URL route handling
  useEffect(() => {
    if (!profile || hasRoutedOnMount) return;
    const handleInitialRouting = async () => {
      const path = window.location.pathname;
      if (path.startsWith('/chat/friends/')) {
        const friendUid = path.split('/chat/friends/')[1];
        if (friendUid) await openChatWithFriend(friendUid);
      } else if (path === '/stories') {
        setShowStories(true);
      } else if (path === '/settings') {
        setShowSettings(true);
      } else if (path === '/signinsignup') {
        window.history.replaceState(null, '', '/konnectmain');
      }
      setHasRoutedOnMount(true);
    };
    handleInitialRouting();
  }, [profile, hasRoutedOnMount]);

  // Browser back/forward routing sync
  useEffect(() => {
    if (!profile) return;
    const handlePopstateRouting = async () => {
      const path = window.location.pathname;
      if (path === '/konnectmain' || path === '/' || path === '/signinsignup') {
        setShowStories(false);
        setShowSettings(false);
        setActiveChatId(null);
        setActivePartner(null);
      } else if (path === '/stories') {
        setShowStories(true);
        setShowSettings(false);
        setActiveChatId(null);
        setActivePartner(null);
      } else if (path === '/settings') {
        setShowStories(false);
        setShowSettings(true);
        setActiveChatId(null);
        setActivePartner(null);
      } else if (path.startsWith('/chat/friends/')) {
        const friendUid = path.split('/chat/friends/')[1];
        if (friendUid) await openChatWithFriend(friendUid);
      }
    };
    window.addEventListener('popstate', handlePopstateRouting);
    return () => window.removeEventListener('popstate', handlePopstateRouting);
  }, [profile]);

  // Global keyboard shortcuts (Ctrl+1/2/3)
  useEffect(() => {
    if (!profile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === '1') {
          e.preventDefault();
          navigateToDashboard();
        } else if (e.key === '2') {
          e.preventDefault();
          navigateToStories();
        } else if (e.key === '3') {
          e.preventDefault();
          navigateToSettings('profile');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profile]);

  useEffect(() => {
    if (loading) return;
    if (!profile && window.location.pathname !== '/signinsignup') {
      window.history.replaceState(null, '', '/signinsignup');
    } else if (profile && window.location.pathname === '/signinsignup') {
      window.history.replaceState(null, '', '/konnectmain');
    }
  }, [profile, loading]);

  const activeThemeObj = resolveTheme(profile?.theme);
  const isLight = isThemeLight(profile?.theme);
  const winterEnabled = profile?.winterEffects !== false;
  const persistentChatId = callChatSession?.chatId || activeChatId;
  const persistentPartner = callChatSession?.partner || activePartner;
  const isViewingPersistentChat = !!persistentChatId && activeChatId === persistentChatId;

  if (loading) {
    return (
      <div className="min-h-screen h-[100dvh] bg-black flex flex-col items-center justify-center text-slate-300 select-none px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center"
        >
          <div className="animate-floatGentle">
            <AppLogo variant="wordmark" className="h-11 sm:h-12 w-auto" />
          </div>
          <p className="text-xs font-medium text-sky-400 mt-2.5 tracking-wide text-center">
            Powered by & made in SPARK™ ENGINE By Oxa Studios
          </p>
          <div className="w-36 h-1 rounded-full bg-[#0A192F] overflow-hidden mt-5">
            <div className="w-16 h-full rounded-full bg-gradient-to-r from-sky-300 to-sky-400 animate-loadingSlide" />
          </div>
        </motion.div>
      </div>
    );
  }

  if (!user || !profile) {
    return <Auth onAuthSuccess={handleAuthSuccess} />;
  }

  const isChatsActive = !activeChatId && !showStories && !showSettings;
  const isStoriesActive = showStories;
  const isContactsActive = showSettings && settingsTab === 'contacts';
  const isSettingsActive = showSettings && settingsTab !== 'contacts';

  const desktopNavItems = [
    {
      id: 'chats',
      label: 'Chats',
      active: isChatsActive,
      badge: totalUnread,
      icon: <MessageSquare className="w-3.5 h-3.5" />,
      onClick: navigateToDashboard,
    },
    {
      id: 'stories',
      label: 'Stories',
      active: isStoriesActive,
      badge: 0,
      icon: <Film className="w-3.5 h-3.5" />,
      onClick: navigateToStories,
    },
    {
      id: 'contacts',
      label: 'Kontacts',
      active: isContactsActive,
      badge: 0,
      icon: <Contact className="w-3.5 h-3.5" />,
      onClick: () => navigateToSettings('contacts'),
    },
    {
      id: 'settings',
      label: 'Settings',
      active: isSettingsActive,
      badge: 0,
      icon: <SettingsIcon className="w-3.5 h-3.5" />,
      onClick: () => navigateToSettings('profile'),
    },
  ];

  const mobileNavItems = [
    {
      id: 'chats',
      label: 'Chats',
      active: isChatsActive,
      badge: totalUnread,
      icon: <MessageSquare className="w-5 h-5" />,
      onClick: navigateToDashboard,
    },
    {
      id: 'stories',
      label: 'Stories',
      active: isStoriesActive,
      badge: 0,
      icon: <Film className="w-5 h-5" />,
      onClick: navigateToStories,
    },
    {
      id: 'contacts',
      label: 'Kontacts',
      active: isContactsActive,
      badge: 0,
      icon: <Contact className="w-5 h-5" />,
      onClick: () => navigateToSettings('contacts'),
    },
    {
      id: 'settings',
      label: 'Settings',
      active: isSettingsActive,
      badge: 0,
      icon: <SettingsIcon className="w-5 h-5" />,
      onClick: () => navigateToSettings('profile'),
    },
  ];

  const showMainMenuWinter =
    winterEnabled &&
    !activeChatId &&
    !showStories &&
    !showSettings &&
    !callChatSession;

  return (
    <div
      className={`h-screen h-[100dvh] w-full max-w-full overflow-hidden ${
        showMainMenuWinter && isLight ? 'bg-white' : activeThemeObj.bg
      } ${activeThemeObj.text} flex flex-col relative transition-colors duration-200`}
      style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
    >
      <WinterSnowBackdrop enabled={showMainMenuWinter} isLight={isLight} />

      {/* ========================================================= */}
      {/* MOBILE COMPACT TOP BAR (< md)                             */}
      {/* ========================================================= */}
      {!activeChatId && (
        <header
          className={`md:hidden h-14 flex-shrink-0 border-b backdrop-blur-md z-30 px-4 flex items-center justify-between ${
            isLight ? 'bg-white/90 border-sky-200' : 'bg-black/90 border-sky-900/70'
          }`}
        >
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={navigateToDashboard}
            className="flex items-center cursor-pointer whitespace-nowrap shrink-0 pt-2 overflow-visible"
            title="Konnect"
          >
            <AppLogo variant="wordmark" festiveHat={winterEnabled} className="h-6 w-auto" />
          </motion.button>

          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={handleToggleLightDark}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition cursor-pointer ${
                isLight
                  ? 'border-sky-200 bg-sky-50 text-sky-600'
                  : 'border-sky-900/70 bg-[#050C18] text-sky-400'
              }`}
              title={isLight ? 'Switch to Black & Light Blue' : 'Switch to White & Light Blue'}
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.93 }}
              type="button"
              onClick={() => navigateToSettings('profile')}
              className="w-9 h-9 rounded-full border-2 border-sky-400 overflow-hidden cursor-pointer flex-shrink-0 shadow-sm"
              title="Account"
            >
              <img
                src={profile.photoURL || avatarPresetOne}
                alt={profile.displayName}
                className="w-full h-full object-cover"
              />
            </motion.button>
          </div>
        </header>
      )}

      {/* ========================================================= */}
      {/* PC / DESKTOP FULL TOP BAR (md+)                           */}
      {/* ========================================================= */}
      {!activeChatId && (
        <header
          className={`hidden md:block h-16 flex-shrink-0 border-b backdrop-blur-md z-30 ${
            isLight ? 'bg-white/90 border-sky-200' : 'bg-black/90 border-sky-900/70'
          }`}
        >
          <div className="max-w-7xl mx-auto h-full px-8 flex items-center justify-between gap-8">
            {/* Zone 1: Transparent Konnect Wordmark */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={navigateToDashboard}
              className="flex items-center cursor-pointer whitespace-nowrap shrink-0 pt-2 overflow-visible"
              title="Konnect by Oxa Studios"
            >
              <AppLogo variant="wordmark" festiveHat={winterEnabled} className="h-7 w-auto" />
            </motion.button>

            {/* Zone 2: Animated Desktop Navigation Tabs */}
            <nav
              className={`flex items-center gap-1 p-1 rounded-2xl border ${
                isLight ? 'bg-sky-100/70 border-sky-200' : 'bg-[#050C18] border-sky-900/70'
              }`}
            >
              {desktopNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`relative px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                    item.active
                      ? 'text-slate-950 font-bold'
                      : isLight
                        ? 'text-slate-600 hover:text-sky-700'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-sky-400 shadow-sm shadow-sky-400/25"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2">
                    {item.icon}
                    <span>{item.label}</span>
                    {item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums leading-none ${
                          item.active
                            ? 'bg-slate-950 text-sky-400'
                            : 'bg-sky-400 text-slate-950 font-bold'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </nav>

            {/* Zone 3: Desktop Primary Actions */}
            <div className="flex items-center gap-2.5 shrink-0">
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => {
                  navigateToDashboard();
                  setAddFriendSignal((s) => s + 1);
                }}
                className="px-3.5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-sm shadow-sky-400/25"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Konnection</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={handleToggleLightDark}
                className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition cursor-pointer ${
                  isLight
                    ? 'border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100'
                    : 'border-sky-900/70 bg-[#050C18] text-sky-400 hover:bg-[#0A192F]'
                }`}
                title={isLight ? 'Switch to Black & Light Blue' : 'Switch to White & Light Blue'}
              >
                {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateToSettings('profile')}
                className={`flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border transition cursor-pointer ${
                  isLight
                    ? 'border-sky-200 bg-white hover:bg-sky-50'
                    : 'border-sky-900/70 bg-[#050C18] hover:bg-[#0A192F]'
                }`}
                title="Account & Settings"
              >
                <img
                  src={profile.photoURL || avatarPresetOne}
                  alt={profile.displayName}
                  className="w-7 h-7 rounded-full object-cover border border-sky-400"
                />
                <span className="text-xs font-semibold max-w-[100px] truncate">
                  <KonnectText text={profile.displayName.split(' ')[0]} />
                </span>
              </motion.button>
            </div>
          </div>
        </header>
      )}

      <WinterOverlay enabled={showMainMenuWinter} isLight={isLight} />

      {/* Primary Workspace Stage */}
      <main className="relative z-10 flex-1 flex flex-col min-h-0 overflow-hidden">
        {!activeChatId && (
          <div className="flex-1 flex flex-col min-h-0">
            <ChatsHub
              profile={profile}
              winterEnabled={showMainMenuWinter}
              onSelectChat={handleSelectChat}
              onOpenChatWithFriend={openChatWithFriend}
              onOpenContacts={() => navigateToSettings('contacts')}
              onOpenStories={navigateToStories}
              onToggleTheme={handleToggleLightDark}
              onUpdateProfile={handleUpdateProfileState}
              openAddFriendSignal={addFriendSignal}
            />
          </div>
        )}

        {activeChatId && activePartner && persistentChatId && activeChatId !== persistentChatId && (
          <div
            key={`secondary-${activeChatId}`}
            className="flex-1 flex flex-col min-h-0 w-full md:max-w-6xl md:mx-auto md:py-4 md:px-6"
          >
            <div
              className={`flex-1 flex flex-col min-h-0 overflow-hidden md:rounded-2xl md:border shadow-xl ${
                isLight ? 'md:border-sky-200 shadow-sky-950/5' : 'md:border-sky-900/70 shadow-black/50'
              }`}
            >
              <ChatWindow
                chatId={activeChatId}
                myProfile={profile}
                partnerProfile={activePartner}
                onCloseChat={navigateToDashboard}
                profilesMap={profilesMap}
              />
            </div>
          </div>
        )}

        {persistentChatId && persistentPartner && (
          <div
            key={persistentChatId}
            className={
              isViewingPersistentChat
                ? 'flex-1 flex flex-col min-h-0 w-full md:max-w-6xl md:mx-auto md:py-4 md:px-6'
                : 'contents'
            }
          >
            <div
              className={
                isViewingPersistentChat
                  ? `flex-1 flex flex-col min-h-0 overflow-hidden md:rounded-2xl md:border shadow-xl ${
                      isLight ? 'md:border-sky-200 shadow-sky-950/5' : 'md:border-sky-900/70 shadow-black/50'
                    }`
                  : 'contents'
              }
            >
              <ChatWindow
                chatId={persistentChatId}
                myProfile={profile}
                partnerProfile={persistentPartner}
                onCloseChat={navigateToDashboard}
                profilesMap={profilesMap}
                isCallMinimized={isCallMinimized}
                detachedMiniMode={!isViewingPersistentChat}
                onToggleMinimizeCall={setIsCallMinimized}
                onExpandCall={() => {
                  setIsCallMinimized(false);
                  handleSelectChat(persistentChatId, persistentPartner);
                }}
                onCallActiveChange={(active) => {
                  if (active) {
                    setCallChatSession((prev) =>
                      prev?.chatId === persistentChatId
                        ? prev
                        : { chatId: persistentChatId, partner: persistentPartner }
                    );
                  } else {
                    setCallChatSession(null);
                    setIsCallMinimized(false);
                  }
                }}
              />
            </div>
          </div>
        )}
      </main>

      {/* ========================================================= */}
      {/* MOBILE THUMB NAVIGATION DOCK (< md)                       */}
      {/* ========================================================= */}
      {!activeChatId && !showStories && !showSettings && (
        <nav
          className={`md:hidden grid grid-cols-4 h-[calc(4rem+env(safe-area-inset-bottom,0px))] pb-safe border-t flex-shrink-0 backdrop-blur-md ${
            isLight ? 'bg-white/95 border-sky-200' : 'bg-black/95 border-sky-900/70'
          }`}
        >
          {mobileNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                item.active
                  ? 'text-sky-600 dark:text-sky-400'
                  : isLight
                    ? 'text-slate-500'
                    : 'text-slate-400'
              }`}
            >
              {item.active && (
                <motion.span
                  layoutId="mobile-dock-bar"
                  transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  className="absolute top-0 inset-x-5 h-0.5 rounded-b-full bg-sky-400"
                />
              )}
              <motion.div
                animate={{ scale: item.active ? 1.06 : 1 }}
                transition={{ duration: 0.15 }}
                className="relative"
              >
                {item.icon}
                {item.badge > 0 && (
                  <span className="absolute -top-1 -right-2 px-1 bg-sky-400 text-slate-950 font-bold rounded-full text-[9px] font-mono tabular-nums">
                    {item.badge}
                  </span>
                )}
              </motion.div>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Stories Overlay */}
      <AnimatePresence>
        {showStories && (
          <Stories
            profile={profile}
            friendIds={friendIds}
            profilesMap={profilesMap}
            onClose={navigateToDashboard}
            onReplyToStory={handleReplyToStory}
          />
        )}
      </AnimatePresence>

      {/* Settings Overlay */}
      <AnimatePresence>
        {showSettings && (
          <Settings
            profile={profile}
            onUpdateProfile={handleUpdateProfileState}
            onClose={navigateToDashboard}
            initialTab={settingsTab}
          />
        )}
      </AnimatePresence>

      {/* In-App Notification Toast */}
      <AnimatePresence>
        {activeNotification && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            onClick={() => {
              activeNotification.onClick();
              setActiveNotification(null);
            }}
            className={`fixed top-4 right-4 z-[9999] w-full max-w-[320px] rounded-2xl border p-3.5 shadow-2xl cursor-pointer transition flex gap-3 items-center select-none ${
              isLight
                ? 'bg-white border-sky-200 hover:border-sky-400'
                : 'bg-[#050C18] border-sky-400/40 hover:border-sky-400'
            }`}
          >
            <img
              src={activeNotification.icon}
              alt=""
              className="w-10 h-10 rounded-full object-cover flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">
                <KonnectText text={activeNotification.title} />
              </p>
              <p className="text-[11px] text-sky-400 truncate mt-0.5">
                <KonnectText
                  text={
                    activeNotification.type === 'call'
                      ? 'Incoming call — Tap to answer'
                      : activeNotification.body
                  }
                />
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveNotification(null);
              }}
              className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KonnectWorkspace />
    </ErrorBoundary>
  );
}

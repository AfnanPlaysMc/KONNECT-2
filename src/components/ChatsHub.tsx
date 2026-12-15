import React, { useState, useEffect } from 'react';
import {
  Search,
  UserPlus,
  Users,
  Check,
  X,
  Bell,
  LogOut,
  ArrowUpRight,
  MessageSquare,
  Sparkles,
  Contact,
  Film,
  Sun,
  Moon,
  Pin,
  PinOff,
  Bookmark,
  CheckCheck,
} from 'lucide-react';
import { VerifiedBadge } from './VerifiedBadge';
import { KonnectText } from './AppLogo';
import { WinterFrostStrip } from './WinterOverlay';
import { motion, AnimatePresence } from 'motion/react';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  onSnapshot,
  getDoc,
  addDoc,
  updateDoc,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { UserProfile, resolveTheme, isThemeLight } from '../types';

// @ts-ignore
import neuroxAvatar from '../assets/images/neurox_ai_avatar_1795956801544.jpg';
// @ts-ignore
import oxaStudiosLogo from '../assets/images/oxa_studios_logo_1795956801452.jpg';
// @ts-ignore
import avatarFallback from '../assets/images/avatar_preset_one_1795956801740.jpg';
// @ts-ignore
import avatarPresetTwo from '../assets/images/avatar_preset_two_1795956801203.jpg';

const getBotPhotoURL = (uid: string, url: string | undefined): string => {
  if (uid === 'orion-ai') return neuroxAvatar;
  if (uid === 'oxa-studios' || uid === 'oxa-llc') return oxaStudiosLogo;
  return url || avatarFallback;
};

interface ChatsHubProps {
  profile: UserProfile;
  winterEnabled?: boolean;
  onSelectChat: (chatId: string, partnerProfile: UserProfile) => void;
  onOpenChatWithFriend: (friendUid: string) => void;
  onOpenContacts: () => void;
  onOpenStories: () => void;
  onToggleTheme: () => void;
  onUpdateProfile?: (updated: UserProfile) => void;
  openAddFriendSignal?: number;
  openCreateGroupSignal?: number;
}

export default function ChatsHub({
  profile,
  winterEnabled = profile.winterEffects !== false,
  onSelectChat,
  onOpenChatWithFriend,
  onOpenContacts,
  onOpenStories,
  onToggleTheme,
  onUpdateProfile,
  openAddFriendSignal = 0,
  openCreateGroupSignal = 0,
}: ChatsHubProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'direct' | 'groups'>('all');
  const [statusInputOpen, setStatusInputOpen] = useState(false);
  const [statusDraft, setStatusDraft] = useState(profile.customStatus || '');
  const [localSyncTick, setLocalSyncTick] = useState(0);
  const [chats, setChats] = useState<
    {
      id: string;
      isGroup?: boolean;
      partner: UserProfile;
      lastMessage?: any;
      unread?: number;
      typing?: Record<string, boolean>;
    }[]
  >([]);
  const [realtimeProfiles, setRealtimeProfiles] = useState<Record<string, UserProfile>>({});
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [bannerHidden, setBannerHidden] = useState(
    () => localStorage.getItem('konnect_invite_banner_hidden') === 'true'
  );

  // Add Friend Modal
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [friendUsername, setFriendUsername] = useState('');
  const [addMessage, setAddMessage] = useState('');
  const [addError, setAddError] = useState('');
  const [loadingAdd, setLoadingAdd] = useState(false);
  const [searchedUser, setSearchedUser] = useState<UserProfile | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<any[]>([]);

  // Group creation states
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [selectedFriendsForGroup, setSelectedFriendsForGroup] = useState<string[]>([]);
  const [loadingCreateGroup, setLoadingCreateGroup] = useState(false);

  const activeThemeObj = resolveTheme(profile.theme);
  const isLight = isThemeLight(profile.theme);

  useEffect(() => {
    setStatusDraft(profile.customStatus || '');
  }, [profile.customStatus]);

  useEffect(() => {
    const onStorageSync = () => setLocalSyncTick((t) => t + 1);
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  const handleSaveQuickStatus = async (nextStatus: string) => {
    const cleaned = nextStatus.trim().slice(0, 48);
    setStatusDraft(cleaned);
    setStatusInputOpen(false);
    const updated = { ...profile, customStatus: cleaned };
    onUpdateProfile?.(updated);
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { customStatus: cleaned });
    } catch (e) {
      console.warn('Could not update status mood:', e);
    }
  };

  const handleTogglePinChat = async (e: React.MouseEvent, targetChatId: string) => {
    e.stopPropagation();
    const current = profile.pinnedChats || [];
    const exists = current.includes(targetChatId);
    const nextPinned = exists ? current.filter((id) => id !== targetChatId) : [targetChatId, ...current];
    const updated = { ...profile, pinnedChats: nextPinned };
    onUpdateProfile?.(updated);
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { pinnedChats: nextPinned });
    } catch (err) {
      console.warn('Could not update pinned chats:', err);
    }
  };

  const handleOpenSavedVault = async () => {
    const vaultChatId = `saved_${profile.uid}`;
    const vaultPartner: UserProfile = {
      uid: profile.uid,
      displayName: 'Saved Messages',
      username: 'vault',
      photoURL: profile.photoURL || avatarFallback,
      bio: 'Personal Cloud Vault · Private notes, links & photos synced across your devices.',
      blockedUsers: [],
      closeFriends: [],
      customList: [],
      theme: profile.theme || 'black-blue',
      stealthMode: false,
      readReceipts: true,
      notificationSounds: {},
      status: 'online',
    };
    try {
      const ref = doc(db, 'chats', vaultChatId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          isSavedVault: true,
          participants: [profile.uid],
          createdAt: new Date(),
          lastMessage: {
            text: 'Your private cloud vault is ready.',
            senderId: profile.uid,
            timestamp: new Date(),
          },
          unreadCount: {
            [profile.uid]: 0,
          },
        });
      }
    } catch (e) {
      console.warn('Could not initialize Saved Messages vault:', e);
    }
    onSelectChat(vaultChatId, vaultPartner);
  };

  const handleMarkAllRead = async () => {
    const unreadFirestore = chats.filter(
      (c) => (c.unread || 0) > 0 && c.partner.uid !== 'orion-ai' && c.partner.uid !== 'oxa-studios'
    );
    await Promise.all(
      unreadFirestore.map((c) =>
        updateDoc(doc(db, 'chats', c.id), {
          [`unreadCount.${profile.uid}`]: 0,
        }).catch(() => {})
      )
    );
    ['orion-ai', 'oxa-studios'].forEach((botId) => {
      const key = `konnect_local_chat_${botId}_${profile.uid}`;
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          parsed.unreadCount = { ...(parsed.unreadCount || {}), [profile.uid]: 0 };
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      } catch {}
    });
    window.dispatchEvent(new Event('storage'));
  };

  useEffect(() => {
    if (openAddFriendSignal > 0) {
      setShowAddFriend(true);
    }
  }, [openAddFriendSignal]);

  useEffect(() => {
    if (openCreateGroupSignal > 0) {
      setShowCreateGroup(true);
    }
  }, [openCreateGroupSignal]);

  useEffect(() => {
    const q = query(collection(db, 'profiles'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const profilesMap: Record<string, UserProfile> = {};
        snapshot.forEach((docSnap) => {
          profilesMap[docSnap.id] = docSnap.data() as UserProfile;
        });
        setRealtimeProfiles(profilesMap);
      },
      (error) => {
        console.warn('Profiles listener error:', error);
      }
    );
    return () => unsubscribe();
  }, []);

  const requestNotificationPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const res = await Notification.requestPermission();
      setPermissionStatus(res);
    }
  };

  useEffect(() => {
    const q = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', profile.uid),
      where('status', '==', 'pending')
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: any[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ ...docSnap.data(), id: docSnap.id });
        });
        setIncomingRequests(list);
      },
      (error) => {
        console.warn('Friend requests listener error:', error);
      }
    );
    return () => unsubscribe();
  }, [profile.uid]);

  const handleAcceptRequest = async (req: any) => {
    try {
      await updateDoc(doc(db, 'friendRequests', req.id), { status: 'accepted' });

      const chatRef = doc(collection(db, 'chats'));
      await setDoc(chatRef, {
        participants: [req.fromUid, profile.uid],
        lastMessage: {
          text: `Connected with @${req.fromUsername}`,
          timestamp: new Date(),
          senderId: profile.uid,
        },
        unreadCount: {
          [req.fromUid]: 0,
          [profile.uid]: 0,
        },
      });

      await addDoc(collection(db, 'chats', chatRef.id, 'messages'), {
        senderId: profile.uid,
        receiverId: req.fromUid,
        text: 'You are now connected on Konnect!',
        timestamp: new Date(),
        type: 'text',
        read: false,
      });
    } catch (e) {
      console.error('Error accepting friend request:', e);
    }
  };

  const handleDenyRequest = async (req: any) => {
    try {
      await updateDoc(doc(db, 'friendRequests', req.id), { status: 'denied' });
    } catch (e) {
      console.error('Error denying friend request:', e);
    }
  };

  useEffect(() => {
    const q = query(collection(db, 'chats'), where('participants', 'array-contains', profile.uid));

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const chatsList: any[] = [];

        for (const chatDoc of snapshot.docs) {
          const chatData = chatDoc.data();

          if (chatData.isSavedVault || chatDoc.id === `saved_${profile.uid}`) {
            chatsList.push({
              id: chatDoc.id,
              isSavedVault: true,
              isGroup: false,
              partner: {
                uid: profile.uid,
                displayName: 'Saved Messages',
                username: 'vault',
                photoURL: profile.photoURL || avatarFallback,
                bio: 'Personal Cloud Vault · Private notes, links & photos synced across your devices.',
                blockedUsers: [],
                closeFriends: [],
                customList: [],
                theme: profile.theme || 'black-blue',
                stealthMode: false,
                readReceipts: true,
                notificationSounds: {},
                status: 'online',
              },
              lastMessage: chatData.lastMessage || null,
              unread: 0,
            });
            continue;
          }

          if (chatData.isGroup) {
            chatsList.push({
              id: chatDoc.id,
              isGroup: true,
              partner: {
                uid: chatDoc.id,
                isGroup: true,
                displayName: chatData.groupName || 'Group Space',
                username: `group_${chatDoc.id.slice(0, 6)}`,
                photoURL: chatData.groupPhotoURL || avatarPresetTwo,
                bio: chatData.groupDescription || 'Group conversation',
                blockedUsers: [],
                closeFriends: [],
                customList: [],
                theme: profile.theme || 'black-blue',
                stealthMode: false,
                readReceipts: true,
                notificationSounds: {},
                status: 'offline',
              },
              lastMessage: chatData.lastMessage || null,
              unread: chatData.unreadCount?.[profile.uid] || 0,
            });
            continue;
          }

          const partnerId = chatData.participants.find((p: string) => p !== profile.uid);
          if (!partnerId) continue;

          try {
            const partnerSnap = await getDoc(doc(db, 'profiles', partnerId));
            if (partnerSnap.exists()) {
              const partnerProfile = partnerSnap.data() as UserProfile;
              const isBlockedByPartner = partnerProfile.blockedUsers?.includes(profile.uid);
              const iHaveBlockedPartner = profile.blockedUsers?.includes(partnerId);

              const sanitizedPartner =
                isBlockedByPartner || iHaveBlockedPartner
                  ? {
                      ...partnerProfile,
                      displayName: 'Blocked Account',
                      username: 'blocked',
                      photoURL: avatarFallback,
                      bannerURL: '',
                      bio: 'Profile unavailable',
                      status: 'offline' as const,
                    }
                  : partnerProfile;

              chatsList.push({
                id: chatDoc.id,
                isGroup: false,
                partner: sanitizedPartner,
                lastMessage: chatData.lastMessage || null,
                unread: chatData.unreadCount?.[profile.uid] || 0,
                typing: chatData.typing || {},
              });
            }
          } catch (e) {
            console.warn('Error loading partner profile:', e);
          }
        }

        // Local Neurox AI chat
        const localChatKey = `konnect_local_chat_orion-ai_${profile.uid}`;
        const storedLocalOrion = localStorage.getItem(localChatKey);
        let localOrionChat: any = null;
        if (storedLocalOrion) {
          try {
            const parsed = JSON.parse(storedLocalOrion);
            localOrionChat = {
              id: parsed.id || `orion-ai-chat-${profile.uid}`,
              partner: {
                uid: 'orion-ai',
                displayName: 'Neurox AI',
                username: 'neurox_ai',
                photoURL: neuroxAvatar,
                bio: 'Your intelligent assistant inside Konnect by Oxa Studios.',
                status: 'online',
                theme: 'black-blue',
              },
              lastMessage: parsed.lastMessage
                ? {
                    ...parsed.lastMessage,
                    timestamp: parsed.lastMessage.timestamp ? new Date(parsed.lastMessage.timestamp) : new Date(),
                  }
                : null,
              unread: parsed.unreadCount?.[profile.uid] || 0,
            };
          } catch {}
        }

        if (!localOrionChat) {
          localOrionChat = {
            id: `orion-ai-chat-${profile.uid}`,
            partner: {
              uid: 'orion-ai',
              displayName: 'Neurox AI',
              username: 'neurox_ai',
              photoURL: neuroxAvatar,
              bio: 'Your intelligent assistant inside Konnect by Oxa Studios.',
              status: 'online',
              theme: 'black-blue',
            },
            lastMessage: {
              text: 'Ask anything, summarize notes, check weather, or switch to Wiki mode.',
              timestamp: new Date(),
              senderId: 'orion-ai',
            },
            unread: 0,
          };
        }

        // Local Oxa Studios official channel
        const localOxaKey = `konnect_local_chat_oxa-studios_${profile.uid}`;
        const storedLocalOxa = localStorage.getItem(localOxaKey);
        let localOxaChat: any = null;
        if (storedLocalOxa) {
          try {
            const parsed = JSON.parse(storedLocalOxa);
            localOxaChat = {
              id: parsed.id || `oxa-studios-chat-${profile.uid}`,
              partner: {
                uid: 'oxa-studios',
                displayName: 'Oxa Studios',
                username: 'oxa_studios',
                photoURL: oxaStudiosLogo,
                bio: 'Official announcement and updates channel from Oxa Studios.',
                status: 'online',
                theme: 'black-blue',
              },
              lastMessage: parsed.lastMessage
                ? {
                    ...parsed.lastMessage,
                    timestamp: parsed.lastMessage.timestamp ? new Date(parsed.lastMessage.timestamp) : new Date(),
                  }
                : null,
              unread: parsed.unreadCount?.[profile.uid] || 0,
            };
          } catch {}
        }

        if (!localOxaChat) {
          localOxaChat = {
            id: `oxa-studios-chat-${profile.uid}`,
            partner: {
              uid: 'oxa-studios',
              displayName: 'Oxa Studios',
              username: 'oxa_studios',
              photoURL: oxaStudiosLogo,
              bio: 'Official announcement and updates channel from Oxa Studios.',
              status: 'online',
              theme: 'black-blue',
            },
            lastMessage: {
              text: 'Welcome to Konnect by Oxa Studios! Enjoy voice & video calls, 24h Stories, and Neurox AI.',
              timestamp: new Date(),
              senderId: 'oxa-studios',
            },
            unread: 0,
          };
        }

        const getTimestampValue = (chat: any) => {
          const ts = chat.lastMessage?.timestamp;
          if (!ts) return 0;
          if (typeof ts.toDate === 'function') return ts.toDate().getTime();
          if (ts instanceof Date) return ts.getTime();
          if (typeof ts === 'string') return new Date(ts).getTime();
          if (typeof ts === 'number') return ts;
          if (ts?.seconds) return ts.seconds * 1000;
          return 0;
        };

        const filteredChats = chatsList.filter(
          (c) => c.partner.uid !== 'orion-ai' && c.partner.uid !== 'oxa-studios' && c.partner.uid !== 'oxa-llc'
        );
        const allChats = [localOrionChat, localOxaChat, ...filteredChats];
        allChats.sort((a, b) => getTimestampValue(b) - getTimestampValue(a));
        setChats(allChats);
      },
      (error) => {
        console.warn('Chats listener error:', error);
      }
    );

    return () => unsubscribe();
  }, [profile, localSyncTick]);

  const handleSearchUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    setAddMessage('');
    setSearchedUser(null);
    setLoadingAdd(true);

    const targetUsername = friendUsername.trim().toLowerCase().replace('@', '');
    if (!targetUsername) {
      setAddError('Enter a username handle.');
      setLoadingAdd(false);
      return;
    }
    if (targetUsername === profile.username) {
      setAddError('You cannot add yourself.');
      setLoadingAdd(false);
      return;
    }

    try {
      const q = query(collection(db, 'profiles'), where('username', '==', targetUsername));
      const qSnap = await getDocs(q);

      if (qSnap.empty) {
        throw new Error('User not found. Check the spelling.');
      }

      let targetUser: UserProfile | null = null;
      qSnap.forEach((d) => {
        targetUser = d.data() as UserProfile;
      });

      if (!targetUser) throw new Error('User not found.');
      if (
        (targetUser as UserProfile).blockedUsers?.includes(profile.uid) ||
        profile.blockedUsers?.includes((targetUser as UserProfile).uid)
      ) {
        throw new Error('This user cannot be added.');
      }

      setSearchedUser(targetUser);
    } catch (err: any) {
      setAddError(err?.message || 'Failed to search user.');
    } finally {
      setLoadingAdd(false);
    }
  };

  const sendFriendRequestToUser = async (targetUser: UserProfile) => {
    setLoadingAdd(true);
    setAddError('');
    setAddMessage('');

    try {
      const existingChatQuery = query(collection(db, 'chats'), where('participants', 'array-contains', profile.uid));
      const chatsSnap = await getDocs(existingChatQuery);
      let chatExists = false;
      chatsSnap.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.isGroup && data.participants.includes(targetUser.uid)) {
          chatExists = true;
        }
      });

      if (chatExists) {
        throw new Error('You are already connected with this user.');
      }

      const requestRef = doc(db, 'friendRequests', `${profile.uid}_${targetUser.uid}`);
      await setDoc(requestRef, {
        id: `${profile.uid}_${targetUser.uid}`,
        fromUid: profile.uid,
        fromUsername: profile.username,
        fromDisplayName: profile.displayName,
        fromPhotoURL: profile.photoURL || avatarFallback,
        toUid: targetUser.uid,
        status: 'pending',
        timestamp: new Date(),
      });

      setAddMessage(`Konnection request sent to @${targetUser.username}.`);
      setSearchedUser(null);
      setFriendUsername('');
      setTimeout(() => setShowAddFriend(false), 1400);
    } catch (err: any) {
      setAddError(err?.message || 'Failed to send Konnection request.');
    } finally {
      setLoadingAdd(false);
    }
  };

  const sendFriendRequest = async () => {
    if (!searchedUser) return;
    await sendFriendRequestToUser(searchedUser);
  };

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const gName = newGroupName.trim();
    if (!gName) return;

    setLoadingCreateGroup(true);
    try {
      const newChatRef = doc(collection(db, 'chats'));
      const groupData: any = {
        isGroup: true,
        groupName: gName,
        groupDescription: newGroupDesc.trim() || 'Konnect Group Space',
        groupPhotoURL: avatarPresetTwo,
        createdBy: profile.uid,
        admins: [profile.uid],
        participants: [profile.uid, ...selectedFriendsForGroup],
        noAdminMode: false,
        createdAt: new Date(),
        lastMessage: {
          text: `Group "${gName}" created`,
          senderId: profile.uid,
          timestamp: new Date(),
        },
        unreadCount: {
          [profile.uid]: 0,
        },
      };

      selectedFriendsForGroup.forEach((uid) => {
        groupData.unreadCount[uid] = 1;
      });

      await setDoc(newChatRef, groupData);

      const messageRef = doc(collection(db, `chats/${newChatRef.id}/messages`));
      await setDoc(messageRef, {
        id: messageRef.id,
        senderId: profile.uid,
        receiverId: newChatRef.id,
        text: `Group "${gName}" created. Welcome everyone!`,
        timestamp: new Date(),
        type: 'text',
        read: false,
      });

      setNewGroupName('');
      setNewGroupDesc('');
      setSelectedFriendsForGroup([]);
      setShowCreateGroup(false);

      onSelectChat(newChatRef.id, {
        uid: newChatRef.id,
        isGroup: true,
        displayName: gName,
        username: `group_${newChatRef.id.slice(0, 6)}`,
        photoURL: groupData.groupPhotoURL,
        bio: groupData.groupDescription,
        blockedUsers: [],
        closeFriends: [],
        customList: [],
        theme: profile.theme || 'black-blue',
        stealthMode: false,
        readReceipts: true,
        notificationSounds: {},
        status: 'offline',
      });
    } catch (err) {
      console.error('Error creating group:', err);
    } finally {
      setLoadingCreateGroup(false);
    }
  };

  const mappedChats = chats.map((c) => {
    if (c.isSavedVault) {
      return c;
    }
    let partnerProfile = realtimeProfiles[c.partner.uid] || c.partner;
    if (partnerProfile.uid === 'orion-ai') {
      partnerProfile = {
        ...partnerProfile,
        displayName: 'Neurox AI',
        username: 'neurox_ai',
        bio: 'Your intelligent assistant inside Konnect by Oxa Studios.',
      };
    } else if (partnerProfile.uid === 'oxa-studios') {
      partnerProfile = {
        ...partnerProfile,
        displayName: 'Oxa Studios',
        username: 'oxa_studios',
        bio: 'Official announcement and updates channel from Oxa Studios.',
      };
    }
    const isBot = partnerProfile.uid === 'orion-ai' || partnerProfile.uid === 'oxa-studios';
    const isOnline = isBot || (partnerProfile.status === 'online' && !partnerProfile.stealthMode);

    return {
      ...c,
      partner: {
        ...partnerProfile,
        status: (isOnline ? 'online' : 'offline') as 'online' | 'offline',
      },
    };
  });

  const totalUnreadChats = mappedChats.reduce((sum, c) => sum + (c.unread || 0), 0);

  const pinnedChatSet = new Set(profile.pinnedChats || []);

  const filteredChats = mappedChats.filter((c) => {
    const matchesSearch =
      c.partner.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.partner.username.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (filterTab === 'unread') return (c.unread || 0) > 0;
    if (filterTab === 'groups') return !!c.isGroup;
    if (filterTab === 'direct') return !c.isGroup;
    return true;
  });

  const availableFriends = (Object.values(realtimeProfiles) as UserProfile[]).filter(
    (p) => p.uid !== profile.uid && p.uid !== 'orion-ai' && p.uid !== 'oxa-studios' && p.uid !== 'oxa-llc'
  );

  const onlineUsers = (Object.values(realtimeProfiles) as UserProfile[]).filter((u) => {
    if (u.uid === profile.uid || u.uid === 'orion-ai' || u.uid === 'oxa-studios') return false;
    if (u.status !== 'online' || u.stealthMode) return false;
    const isFriend = chats.some((c) => !c.partner.isGroup && c.partner.uid === u.uid);
    if (!isFriend) return false;
    if (u.lastSeen) {
      try {
        const lastSeenDate = u.lastSeen.toDate ? u.lastSeen.toDate() : new Date(u.lastSeen);
        return Date.now() - lastSeenDate.getTime() < 180000;
      } catch {
        return false;
      }
    }
    return false;
  });

  const officialsChats = filteredChats.filter((c) => c.partner.uid === 'orion-ai' || c.partner.uid === 'oxa-studios');
  const conversationChats = filteredChats
    .filter((c) => c.partner.uid !== 'orion-ai' && c.partner.uid !== 'oxa-studios')
    .sort((a, b) => {
      const aPinned = pinnedChatSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedChatSet.has(b.id) ? 1 : 0;
      return bPinned - aPinned;
    });

  // White & Light Blue vs Black & Light Blue surface styles
  const surfaceCls = isLight
    ? 'bg-white border-sky-200'
    : 'bg-[#050C18] border-sky-900/70';
  const elevatedCls = isLight
    ? 'bg-sky-50 border-sky-200 text-slate-800'
    : 'bg-[#0A192F] border-sky-900/70 text-slate-100';
  const dividerCls = isLight ? 'divide-sky-100' : 'divide-sky-900/50';
  const mutedTextCls = isLight ? 'text-slate-500' : 'text-slate-400';

  const formatMsgTime = (ts: any) => {
    if (!ts) return '';
    try {
      const date = ts.toDate ? ts.toDate() : new Date(ts);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const renderConversationRow = (chat: any, isDesktop: boolean) => {
    const isOnline = !chat.isGroup && chat.partner.status === 'online' && !chat.partner.stealthMode;
    const isPartnerTyping = !chat.isGroup && !!chat.typing?.[chat.partner.uid];
    const isPinned = pinnedChatSet.has(chat.id);
    const lastMsgText = chat.lastMessage?.text || 'No messages yet';
    const lastMsgTime = formatMsgTime(chat.lastMessage?.timestamp);

    return (
      <div
        key={chat.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectChat(chat.id, chat.partner)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectChat(chat.id, chat.partner);
          }
        }}
        className={`group w-full text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
          isDesktop ? 'px-5 py-4 min-h-[72px]' : 'px-4 py-3.5 min-h-[68px]'
        } ${
          isPinned
            ? isLight
              ? 'bg-sky-50/55 hover:bg-sky-100/70'
              : 'bg-sky-950/25 hover:bg-[#0A192F]'
            : isLight
              ? 'hover:bg-sky-50/70 active:bg-sky-100/60'
              : 'hover:bg-[#0A192F] active:bg-sky-950/60'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="relative flex-shrink-0">
            <img
              src={getBotPhotoURL(chat.partner.uid, chat.partner.photoURL)}
              alt={chat.partner.displayName}
              className={`${isDesktop ? 'w-12 h-12' : 'w-11 h-11'} rounded-full object-cover border transition-transform ${
                isLight ? 'border-sky-200' : 'border-sky-800/70'
              }`}
              referrerPolicy="no-referrer"
            />
            {isOnline && (
              <span
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full bg-sky-400 border-2 ${
                  isLight ? 'border-white' : 'border-[#050C18]'
                }`}
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {isPinned && <Pin className="w-3 h-3 text-sky-400 flex-shrink-0" />}
              <span className="font-display text-sm font-semibold truncate">
                <KonnectText text={chat.partner.displayName} />
              </span>
              <span className={`text-xs font-mono truncate ${isDesktop ? 'inline' : 'hidden'} ${mutedTextCls}`}>
                {chat.isGroup ? '· Group' : <>· @<KonnectText text={chat.partner.username} /></>}
              </span>
              {!chat.isGroup && chat.partner.customStatus && (
                <span className={`hidden sm:inline text-[11px] truncate ${isLight ? 'text-sky-600' : 'text-sky-400'}`}>
                  · {chat.partner.customStatus}
                </span>
              )}
            </div>
            <p
              className={`text-xs truncate mt-0.5 ${
                isPartnerTyping
                  ? isLight
                    ? 'text-sky-600 font-semibold'
                    : 'text-sky-400 font-semibold'
                  : mutedTextCls
              }`}
            >
              {isPartnerTyping ? 'Typing...' : <KonnectText text={lastMsgText} />}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
          <button
            type="button"
            onClick={(e) => handleTogglePinChat(e, chat.id)}
            title={isPinned ? 'Unpin chat' : 'Pin chat'}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              isPinned
                ? 'text-sky-400 opacity-100'
                : 'text-slate-400 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:text-sky-400'
            }`}
          >
            {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
          </button>

          <div className="flex flex-col items-end gap-1.5">
            <span className={`text-[11px] font-mono tabular-nums ${mutedTextCls}`}>{lastMsgTime}</span>
            {chat.unread > 0 && (
              <motion.span
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="h-5 min-w-[20px] px-1.5 bg-sky-400 text-[11px] font-mono font-bold text-slate-950 rounded-full flex items-center justify-center tabular-nums shadow-sm shadow-sky-400/30"
              >
                {chat.unread}
              </motion.span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const quickMoodOptions = ['Available', 'In Studio', 'Focusing', 'On a Call', 'Away'];

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      {/* ========================================================= */}
      {/* MOBILE TOUCH-FIRST LAYOUT (< md)                          */}
      {/* ========================================================= */}
      <div className="md:hidden px-4 py-4 space-y-4 pb-6">
        {winterEnabled && <WinterFrostStrip isLight={isLight} compact />}

        {/* Search Bar */}
        <div className="relative">
          <Search className={`absolute left-3.5 top-3.5 w-4 h-4 ${mutedTextCls}`} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search people or groups..."
            className={`w-full pl-10 pr-4 py-3 border rounded-2xl text-sm focus:outline-none focus:border-sky-400 transition ${
              isLight
                ? 'bg-white border-sky-200 text-slate-900 placeholder-slate-400'
                : 'bg-[#050C18] border-sky-900/70 text-slate-100 placeholder-slate-500'
            }`}
          />
        </div>

        {/* Thumb-Zone Horizontal Action Strip */}
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-0.5">
          <button
            type="button"
            onClick={() => setShowAddFriend(true)}
            className="min-h-[44px] px-4 rounded-xl bg-sky-400 active:bg-sky-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 flex-shrink-0 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Konnection</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateGroup(true)}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 cursor-pointer whitespace-nowrap ${surfaceCls}`}
          >
            <Users className="w-4 h-4 text-sky-400" />
            <span>New Group</span>
          </button>
          <button
            type="button"
            onClick={handleOpenSavedVault}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 cursor-pointer whitespace-nowrap ${surfaceCls}`}
          >
            <Bookmark className="w-4 h-4 text-sky-400" />
            <span>Saved Vault</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenChatWithFriend('orion-ai')}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 cursor-pointer whitespace-nowrap ${surfaceCls}`}
          >
            <Sparkles className="w-4 h-4 text-sky-400" />
            <span>Neurox AI</span>
          </button>
          <button
            type="button"
            onClick={onOpenStories}
            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 cursor-pointer whitespace-nowrap ${surfaceCls}`}
          >
            <Film className="w-4 h-4 text-sky-400" />
            <span>Stories</span>
          </button>
        </div>

        {/* Mobile Quick Status Strip */}
        <div className={`px-3.5 py-2.5 rounded-2xl border space-y-2 ${surfaceCls}`}>
          <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2">
            <div className="min-w-0 flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 flex-shrink-0" />
                <span className="text-xs font-semibold truncate">
                  {profile.customStatus || 'Available'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStatusInputOpen((v) => !v)}
                className="min-[420px]:hidden text-[11px] font-semibold text-sky-400 cursor-pointer shrink-0"
              >
                {statusInputOpen ? 'Close' : 'Custom'}
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {quickMoodOptions.slice(0, 3).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleSaveQuickStatus(m)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[10px] font-semibold border whitespace-nowrap cursor-pointer ${
                    profile.customStatus === m
                      ? 'bg-sky-400 border-sky-400 text-slate-950 font-bold'
                      : isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-600'
                        : 'bg-black border-sky-900/70 text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStatusInputOpen((v) => !v)}
                className="hidden min-[420px]:inline-block px-2 py-1 text-[10px] font-semibold text-sky-400 cursor-pointer whitespace-nowrap"
              >
                {statusInputOpen ? 'Close' : 'Custom'}
              </button>
            </div>
          </div>

          {statusInputOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveQuickStatus(statusDraft);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                maxLength={48}
                value={statusDraft}
                onChange={(e) => setStatusDraft(e.target.value)}
                placeholder="Set custom status..."
                className={`flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none focus:border-sky-400 ${
                  isLight
                    ? 'bg-[#F3FAFF] border-sky-200 text-slate-900'
                    : 'bg-black border-sky-900/70 text-white'
                }`}
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Set
              </button>
            </form>
          )}
        </div>

        {/* Segmented Filter */}
        <div
          className={`grid grid-cols-4 p-1 rounded-xl border ${
            isLight ? 'bg-sky-100/70 border-sky-200' : 'bg-[#050C18] border-sky-900/70'
          }`}
        >
          {(['all', 'unread', 'direct', 'groups'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterTab(tab)}
              className={`relative min-h-[38px] rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                filterTab === tab
                  ? 'text-slate-950 font-bold'
                  : isLight
                    ? 'text-slate-600'
                    : 'text-slate-400'
              }`}
            >
              {filterTab === tab && (
                <motion.span
                  layoutId="mobile-filter-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-sky-400 shadow-sm shadow-sky-400/25"
                />
              )}
              <span className="relative z-10">{tab}</span>
            </button>
          ))}
        </div>

        {/* Mobile Notification Prompt */}
        {permissionStatus !== 'granted' && (
          <div className={`px-3.5 py-3 rounded-2xl border flex items-center justify-between gap-2.5 ${elevatedCls}`}>
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-sky-400 flex-shrink-0" />
              <span className="text-xs font-medium truncate">Allow call & chat alerts</span>
            </div>
            <button
              type="button"
              onClick={requestNotificationPermission}
              className="min-h-[36px] px-3 bg-sky-400 text-slate-950 text-xs font-bold rounded-lg flex-shrink-0 cursor-pointer"
            >
              Allow
            </button>
          </div>
        )}

        {/* Mobile Active Now Carousel */}
        {onlineUsers.length > 0 && (
          <div className="space-y-2">
            <h2 className={`text-xs font-semibold ${mutedTextCls}`}>Active Now ({onlineUsers.length})</h2>
            <div className="flex gap-3.5 overflow-x-auto pb-1 scrollbar-none">
              {onlineUsers.map((onlineUser) => {
                const existingChat = chats.find((c) => c.partner.uid === onlineUser.uid);
                return (
                  <button
                    type="button"
                    key={onlineUser.uid}
                    onClick={() => {
                      if (existingChat) onSelectChat(existingChat.id, existingChat.partner);
                      else onOpenChatWithFriend(onlineUser.uid);
                    }}
                    className="flex flex-col items-center gap-1.5 flex-shrink-0 cursor-pointer"
                  >
                    <div className="relative">
                      <img
                        src={getBotPhotoURL(onlineUser.uid, onlineUser.photoURL)}
                        alt={onlineUser.displayName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-sky-400"
                      />
                      <span
                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full bg-sky-400 border-2 ${
                          isLight ? 'border-white' : 'border-black'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-medium max-w-[56px] truncate">
                      <KonnectText text={onlineUser.displayName.split(' ')[0]} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Incoming Requests */}
        {incomingRequests.length > 0 && (
          <div className={`rounded-2xl border divide-y ${surfaceCls} ${dividerCls}`}>
            {incomingRequests.map((req) => (
              <div key={req.id} className="p-3.5 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={req.fromPhotoURL || avatarFallback}
                    alt={req.fromUsername}
                    className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      <KonnectText text={req.fromDisplayName} />
                    </p>
                    <p className={`text-[11px] font-mono truncate ${mutedTextCls}`}>
                      @<KonnectText text={req.fromUsername} />
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAcceptRequest(req)}
                    className="min-h-[38px] min-w-[38px] px-3 bg-sky-400 text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDenyRequest(req)}
                    className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border cursor-pointer ${surfaceCls}`}
                    title="Decline"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Mobile Official Channels */}
        {officialsChats.length > 0 && (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            {officialsChats.map((chat) => (
              <button
                type="button"
                key={chat.id}
                onClick={() => onSelectChat(chat.id, chat.partner)}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer relative ${surfaceCls}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={getBotPhotoURL(chat.partner.uid, chat.partner.photoURL)}
                      alt={chat.partner.displayName}
                      className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <VerifiedBadge className="w-3.5 h-3.5 flex-shrink-0" />
                  </div>
                  {(chat.unread || 0) > 0 && (
                    <span className="h-5 min-w-[20px] px-1.5 bg-sky-400 text-[10px] font-mono font-bold text-slate-950 rounded-full flex items-center justify-center tabular-nums">
                      {chat.unread}
                    </span>
                  )}
                </div>
                <p className="font-display text-xs font-bold truncate">
                  <KonnectText text={chat.partner.displayName} />
                </p>
                <p className={`text-[11px] truncate mt-0.5 ${mutedTextCls}`}>
                  <KonnectText text={chat.lastMessage?.text || 'Open chat'} />
                </p>
              </button>
            ))}
          </div>
        )}

        {/* Mobile Conversations List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className={`text-xs font-semibold ${mutedTextCls}`}>
              Conversations · <span className="font-mono tabular-nums">{conversationChats.length}</span>
            </h2>
            {totalUnreadChats > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] font-semibold text-sky-500 dark:text-sky-400 flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {conversationChats.length === 0 ? (
            <div className={`rounded-2xl border p-6 text-center space-y-3 ${surfaceCls}`}>
              <MessageSquare className="w-7 h-7 mx-auto text-sky-400" />
              <p className="text-sm font-semibold">
                {searchQuery ? 'No matching chats' : filterTab === 'unread' ? 'All caught up' : 'No conversations yet'}
              </p>
              <button
                type="button"
                onClick={() => (filterTab === 'groups' ? setShowCreateGroup(true) : setShowAddFriend(true))}
                className="min-h-[42px] px-5 bg-sky-400 text-slate-950 text-xs font-bold rounded-xl cursor-pointer"
              >
                {filterTab === 'groups' ? 'Create Group' : 'Find Konnections'}
              </button>
            </div>
          ) : (
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCls} ${dividerCls}`}>
              {conversationChats.map((chat) => renderConversationRow(chat, false))}
            </div>
          )}
        </div>

        {/* Mobile Footer */}
        <div className={`pt-3 border-t flex items-center justify-between gap-2 text-[11px] ${isLight ? 'border-sky-200 text-slate-500' : 'border-sky-900/70 text-slate-400'}`}>
          <span className="truncate font-medium">Powered by & made in SPARK™ ENGINE By Oxa Studios</span>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="text-rose-500 font-semibold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* PC / DESKTOP 2-COLUMN WORKSPACE LAYOUT (md+)              */}
      {/* ========================================================= */}
      <div className="hidden md:grid max-w-7xl mx-auto w-full px-8 py-7 grid-cols-12 gap-7 items-start">
        {/* Left Main Feed Column (8 cols) */}
        <div className="col-span-8 space-y-5 min-w-0">
          {winterEnabled && <WinterFrostStrip isLight={isLight} />}

          {/* Desktop Header + Search + Filter Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Messages</h1>
              <div className="flex items-center gap-3 mt-0.5">
                <p className={`text-xs ${mutedTextCls}`}>
                  {conversationChats.length} active conversation{conversationChats.length === 1 ? '' : 's'}
                  {pinnedChatSet.size > 0 && ` · ${pinnedChatSet.size} pinned`}
                </p>
                {totalUnreadChats > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-sky-500 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 flex-1 max-w-xl justify-end">
              <div className="relative flex-1">
                <Search className={`absolute left-3.5 top-2.5 w-4 h-4 ${mutedTextCls}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search people, @handles, or groups..."
                  className={`w-full pl-10 pr-4 py-2 border rounded-xl text-sm focus:outline-none focus:border-sky-400 transition ${
                    isLight
                      ? 'bg-white border-sky-200 text-slate-900 placeholder-slate-400'
                      : 'bg-[#050C18] border-sky-900/70 text-slate-100 placeholder-slate-500'
                  }`}
                />
              </div>

              <div
                className={`grid grid-cols-4 p-1 rounded-xl border shrink-0 ${
                  isLight ? 'bg-sky-100/80 border-sky-200' : 'bg-[#050C18] border-sky-900/70'
                }`}
              >
                {(['all', 'unread', 'direct', 'groups'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterTab(tab)}
                    className={`relative py-1.5 px-3 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      filterTab === tab
                        ? 'text-slate-950 font-bold'
                        : isLight
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {filterTab === tab && (
                      <motion.span
                        layoutId="desktop-filter-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-sky-400 shadow-sm shadow-sky-400/25"
                      />
                    )}
                    <span className="relative z-10">{tab}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Desktop Notification / Invite Prompt */}
          {permissionStatus !== 'granted' && (
            <div className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 ${elevatedCls}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-sky-400 flex-shrink-0" />
                <p className="text-xs font-medium truncate">
                  Enable desktop notifications for incoming calls and messages even in background tabs.
                </p>
              </div>
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="px-3.5 py-1.5 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold rounded-lg flex-shrink-0 cursor-pointer whitespace-nowrap"
              >
                Allow Alerts
              </button>
            </div>
          )}

          {/* Desktop Pending Friend Requests */}
          {incomingRequests.length > 0 && (
            <div className={`rounded-2xl border divide-y ${surfaceCls} ${dividerCls}`}>
              <div className="px-5 py-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-400">
                  Konnection Requests ({incomingRequests.length})
                </span>
              </div>
              {incomingRequests.map((req) => (
                <div key={req.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={req.fromPhotoURL || avatarFallback}
                      alt={req.fromUsername}
                      className="w-10 h-10 rounded-full object-cover border border-[var(--border-hairline)] flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        <KonnectText text={req.fromDisplayName} />
                      </p>
                      <p className={`text-xs font-mono truncate ${mutedTextCls}`}>
                        @<KonnectText text={req.fromUsername} />
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAcceptRequest(req)}
                      className="px-3.5 py-1.5 bg-sky-400 hover:bg-sky-300 rounded-xl text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDenyRequest(req)}
                      className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${surfaceCls}`}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Desktop Conversations Directory */}
          {conversationChats.length === 0 ? (
            <div className={`rounded-2xl border p-12 text-center space-y-4 ${surfaceCls}`}>
              <div
                className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                  isLight ? 'bg-sky-100 text-sky-600' : 'bg-[#0A192F] text-sky-400'
                }`}
              >
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h3 className="font-display text-base font-semibold">
                  {searchQuery
                    ? 'No matching conversations'
                    : filterTab === 'unread'
                      ? 'All messages read'
                      : filterTab === 'groups'
                        ? 'No groups created yet'
                        : 'Start your first conversation'}
                </h3>
                <p className={`text-xs leading-relaxed ${mutedTextCls}`}>
                  {searchQuery
                    ? 'Try searching another name, @handle, or switch tabs above.'
                    : filterTab === 'unread'
                      ? 'Switch to All to see your recent conversations.'
                      : 'Find Konnections by their @handle, invite Kontacts, or launch a group workspace.'}
                </p>
              </div>
              {!searchQuery && filterTab !== 'unread' && (
                <div className="flex items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => (filterTab === 'groups' ? setShowCreateGroup(true) : setShowAddFriend(true))}
                    className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    {filterTab === 'groups' ? 'Create First Group' : 'Find Konnections'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenContacts}
                    className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${surfaceCls}`}
                  >
                    Open Kontacts
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCls} ${dividerCls}`}>
              {conversationChats.map((chat) => renderConversationRow(chat, true))}
            </div>
          )}
        </div>

        {/* Right Overview & Tools Column (4 cols) */}
        <div className="col-span-4 space-y-5 min-w-0">
          {/* Quick Actions Panel */}
          <section className={`rounded-2xl border p-4 space-y-3 ${surfaceCls}`}>
            <h2 className={`text-xs font-semibold ${mutedTextCls}`}>Quick Actions</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddFriend(true)}
                className="p-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Add Konnection</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'bg-sky-50 border-sky-200 text-slate-800 hover:bg-sky-100'
                    : 'bg-[#0A192F] border-sky-900/70 text-slate-100 hover:bg-sky-950/60'
                }`}
              >
                <Users className="w-4 h-4 text-sky-400 shrink-0" />
                <span>New Group</span>
              </button>
              <button
                type="button"
                onClick={onOpenStories}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'bg-sky-50 border-sky-200 text-slate-800 hover:bg-sky-100'
                    : 'bg-[#0A192F] border-sky-900/70 text-slate-100 hover:bg-sky-950/60'
                }`}
              >
                <Film className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Stories</span>
              </button>
              <button
                type="button"
                onClick={onOpenContacts}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                  isLight
                    ? 'bg-sky-50 border-sky-200 text-slate-800 hover:bg-sky-100'
                    : 'bg-[#0A192F] border-sky-900/70 text-slate-100 hover:bg-sky-950/60'
                }`}
              >
                <Contact className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Kontacts</span>
              </button>
              <button
                type="button"
                onClick={handleOpenSavedVault}
                className={`col-span-2 p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                  isLight
                    ? 'bg-sky-50 border-sky-200 text-slate-800 hover:bg-sky-100'
                    : 'bg-[#0A192F] border-sky-900/70 text-slate-100 hover:bg-sky-950/60'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Saved Messages · Personal Cloud Vault</span>
                </span>
                <ArrowUpRight className={`w-4 h-4 shrink-0 ${mutedTextCls}`} />
              </button>
            </div>
          </section>

          {/* Assistant & Studio Channels */}
          {officialsChats.length > 0 && (
            <section className={`rounded-2xl border overflow-hidden divide-y ${surfaceCls} ${dividerCls}`}>
              <div className="px-4 py-3">
                <h2 className={`text-xs font-semibold ${mutedTextCls}`}>Assistant & Updates</h2>
              </div>
              {officialsChats.map((chat) => (
                <button
                  type="button"
                  key={chat.id}
                  onClick={() => onSelectChat(chat.id, chat.partner)}
                  className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                    isLight ? 'hover:bg-sky-50' : 'hover:bg-[#0A192F]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getBotPhotoURL(chat.partner.uid, chat.partner.photoURL)}
                      alt={chat.partner.displayName}
                      className="w-10 h-10 rounded-full object-cover border border-[var(--border-hairline)] flex-shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm font-semibold truncate">
                          <KonnectText text={chat.partner.displayName} />
                        </span>
                        <VerifiedBadge className="w-3.5 h-3.5 flex-shrink-0" />
                      </div>
                      <p className={`text-xs truncate mt-0.5 ${mutedTextCls}`}>
                        <KonnectText text={chat.lastMessage?.text || chat.partner.bio} />
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {(chat.unread || 0) > 0 && (
                      <span className="h-5 min-w-[20px] px-1.5 bg-sky-400 text-[10px] font-mono font-bold text-slate-950 rounded-full flex items-center justify-center tabular-nums">
                        {chat.unread}
                      </span>
                    )}
                    <ArrowUpRight className={`w-4 h-4 flex-shrink-0 ${mutedTextCls}`} />
                  </div>
                </button>
              ))}
            </section>
          )}

          {/* Active Friends Card */}
          <section className={`rounded-2xl border p-4 space-y-3 ${surfaceCls}`}>
            <div className="flex items-center justify-between">
              <h2 className={`text-xs font-semibold ${mutedTextCls}`}>
                Online Konnections · <span className="font-mono tabular-nums">{onlineUsers.length}</span>
              </h2>
            </div>

            {onlineUsers.length === 0 ? (
              <p className={`text-xs py-2 ${mutedTextCls}`}>No Konnections currently online.</p>
            ) : (
              <div className="space-y-2">
                {onlineUsers.map((onlineUser) => {
                  const existingChat = chats.find((c) => c.partner.uid === onlineUser.uid);
                  return (
                    <button
                      type="button"
                      key={onlineUser.uid}
                      onClick={() => {
                        if (existingChat) onSelectChat(existingChat.id, existingChat.partner);
                        else onOpenChatWithFriend(onlineUser.uid);
                      }}
                      className={`w-full p-2.5 rounded-xl flex items-center justify-between gap-2.5 transition cursor-pointer ${
                        isLight ? 'hover:bg-sky-50' : 'hover:bg-[#0A192F]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative">
                          <img
                            src={getBotPhotoURL(onlineUser.uid, onlineUser.photoURL)}
                            alt={onlineUser.displayName}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-sky-400 border-2 ${
                              isLight ? 'border-white' : 'border-[#050C18]'
                            }`}
                          />
                        </div>
                        <div className="text-left min-w-0">
                          <p className="text-xs font-semibold truncate">
                            <KonnectText text={onlineUser.displayName} />
                          </p>
                          <p className={`text-[11px] font-mono truncate ${mutedTextCls}`}>
                            @<KonnectText text={onlineUser.username} />
                            {onlineUser.customStatus ? ` · ${onlineUser.customStatus}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-sky-400 shrink-0">Chat</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Invite Dismissal Card if shown */}
          {!bannerHidden && (
            <section className={`rounded-2xl border p-4 space-y-2.5 ${surfaceCls}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold">Invite Konnections</h3>
                <button
                  type="button"
                  onClick={() => {
                    setBannerHidden(true);
                    localStorage.setItem('konnect_invite_banner_hidden', 'true');
                  }}
                  className={`p-1 rounded-lg cursor-pointer ${mutedTextCls}`}
                  title="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className={`text-xs leading-relaxed ${mutedTextCls}`}>
                <KonnectText text="Share your Konnect link or sync Google Kontacts to call and chat across web and mobile." />
              </p>
              <button
                type="button"
                onClick={onOpenContacts}
                className="w-full py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Open Kontacts & Invite
              </button>
            </section>
          )}

          {/* Account, Quick Status Mood & Theme Card */}
          <section className={`rounded-2xl border p-4 space-y-3 ${surfaceCls}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">
                  <KonnectText text={profile.displayName} />
                </p>
                <p className={`text-[11px] font-mono truncate ${mutedTextCls}`}>
                  @<KonnectText text={profile.username} /> · {activeThemeObj.name}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className={`p-2 rounded-xl border cursor-pointer ${
                  isLight
                    ? 'bg-sky-100/80 border-sky-200 text-sky-600 hover:bg-sky-200/70'
                    : 'bg-[#0A192F] border-sky-900/70 text-sky-400 hover:bg-sky-950/70'
                }`}
                title="Switch White & Light Blue / Black & Light Blue"
              >
                {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>

            {/* Quick Status Mood Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${mutedTextCls}`}>
                  <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                  <span>Status: {profile.customStatus || 'Available'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStatusInputOpen((v) => !v)}
                  className="text-[11px] font-semibold text-sky-400 hover:underline cursor-pointer"
                >
                  {statusInputOpen ? 'Close' : 'Custom'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickMoodOptions.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => handleSaveQuickStatus(mood)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                      profile.customStatus === mood
                        ? 'bg-sky-400 border-sky-400 text-slate-950 font-bold'
                        : isLight
                          ? 'bg-[#F3FAFF] border-sky-200 text-slate-600 hover:border-sky-400'
                          : 'bg-black border-sky-900/70 text-slate-300 hover:border-sky-400/50'
                    }`}
                  >
                    {mood}
                  </button>
                ))}
              </div>

              {statusInputOpen && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveQuickStatus(statusDraft);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    maxLength={48}
                    value={statusDraft}
                    onChange={(e) => setStatusDraft(e.target.value)}
                    placeholder="Set custom status..."
                    className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs outline-none focus:border-sky-400 ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-900'
                        : 'bg-black border-sky-900/70 text-white'
                    }`}
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Set
                  </button>
                </form>
              )}
            </div>

            <div className={`pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] ${isLight ? 'border-sky-200' : 'border-sky-900/70'}`}>
              <span className={mutedTextCls}>Powered by & made in SPARK™ ENGINE By Oxa Studios</span>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="flex items-center gap-1 text-rose-500 hover:underline font-semibold cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Add Friend Modal */}
      <AnimatePresence>
        {showAddFriend && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className={`w-full sm:max-w-sm ${activeThemeObj.card} border ${activeThemeObj.border} rounded-t-3xl sm:rounded-2xl p-5 pb-safe shadow-xl max-h-[85vh] flex flex-col`}
            >
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-display font-bold text-sm">Add Konnection</h4>
              <button
                type="button"
                onClick={() => {
                  setShowAddFriend(false);
                  setSearchedUser(null);
                  setAddError('');
                  setAddMessage('');
                }}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="mb-3 p-2.5 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-500 text-xs">
                {addError}
              </div>
            )}
            {addMessage && (
              <div className="mb-3 p-2.5 bg-sky-400/15 border border-sky-400/30 rounded-xl text-sky-600 dark:text-sky-300 text-xs">
                {addMessage}
              </div>
            )}

            <form onSubmit={handleSearchUser} className="space-y-3">
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 text-xs font-mono">@</span>
                <input
                  type="text"
                  required
                  value={friendUsername}
                  onChange={(e) => setFriendUsername(e.target.value)}
                  placeholder="username_handle"
                  className={`w-full pl-7 pr-3 py-2.5 border rounded-xl text-xs focus:outline-none focus:border-sky-400 ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-900'
                      : 'bg-[#0A192F] border-sky-900/70 text-white'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={loadingAdd}
                className="w-full py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {loadingAdd ? 'Searching...' : 'Find by Exact Handle'}
              </button>
            </form>

            {searchedUser && (
              <div className={`mt-4 p-3 rounded-xl border ${activeThemeObj.border} flex items-center justify-between gap-2`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={searchedUser.photoURL || avatarFallback}
                    alt={searchedUser.displayName}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      <KonnectText text={searchedUser.displayName} />
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      @<KonnectText text={searchedUser.username} />
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={sendFriendRequest}
                  disabled={loadingAdd}
                  className="px-3 py-1.5 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </div>
            )}

            {/* People Directory */}
            <div className={`mt-4 pt-3 border-t ${activeThemeObj.border} flex-1 min-h-0 flex flex-col`}>
              <h5 className="text-[11px] font-semibold text-slate-500 mb-2">
                <KonnectText text="Discover People on Konnect" />
              </h5>
              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1.5 max-h-48 pr-1">
                {(() => {
                  const connectedUids = new Set(chats.filter((c) => !c.isGroup).map((c) => c.partner.uid));
                  const needle = friendUsername.trim().toLowerCase().replace('@', '');
                  const discoverable = availableFriends.filter((u) => {
                    if (connectedUids.has(u.uid)) return false;
                    if (profile.blockedUsers?.includes(u.uid) || u.blockedUsers?.includes(profile.uid)) return false;
                    if (!needle) return true;
                    return (
                      u.displayName.toLowerCase().includes(needle) ||
                      u.username.toLowerCase().includes(needle)
                    );
                  });

                  if (discoverable.length === 0) {
                    return (
                      <p className="text-xs text-slate-500 text-center py-4">
                        No new people found right now. Share an invite link from Kontacts!
                      </p>
                    );
                  }

                  return discoverable.slice(0, 15).map((person) => (
                    <div
                      key={person.uid}
                      className={`p-2 rounded-xl border ${activeThemeObj.border} flex items-center justify-between gap-2`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={person.photoURL || avatarFallback}
                          alt={person.displayName}
                          className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            <KonnectText text={person.displayName} />
                          </p>
                          <p className="text-[10px] font-mono text-slate-500 truncate">
                            @<KonnectText text={person.username} />
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={loadingAdd}
                        onClick={() => sendFriendRequestToUser(person)}
                        className="px-2.5 py-1 bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Create Group Modal */}
      <AnimatePresence>
        {showCreateGroup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className={`w-full sm:max-w-sm ${activeThemeObj.card} border ${activeThemeObj.border} rounded-t-3xl sm:rounded-2xl p-5 pb-safe shadow-xl max-h-[85vh] flex flex-col`}
            >
            <div className="flex justify-between items-center mb-4">
              <h4 className="font-display font-bold text-sm">Create Group Chat</h4>
              <button
                type="button"
                onClick={() => setShowCreateGroup(false)}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGroupSubmit} className="space-y-4 overflow-y-auto custom-scrollbar pr-1">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Group Name</label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Design Team"
                  className={`w-full px-3 py-2.5 border rounded-xl text-xs focus:outline-none focus:border-sky-400 ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-900'
                      : 'bg-[#0A192F] border-sky-900/70 text-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Description</label>
                <input
                  type="text"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="What is this group about?"
                  className={`w-full px-3 py-2.5 border rounded-xl text-xs focus:outline-none focus:border-sky-400 ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-900'
                      : 'bg-[#0A192F] border-sky-900/70 text-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Select Members ({selectedFriendsForGroup.length})
                </label>
                <div
                  className={`max-h-40 overflow-y-auto border ${activeThemeObj.border} rounded-xl p-1.5 space-y-1 custom-scrollbar`}
                >
                  {availableFriends.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4">No other users available yet.</p>
                  ) : (
                    availableFriends.map((friend) => {
                      const isSelected = selectedFriendsForGroup.includes(friend.uid);
                      return (
                        <button
                          type="button"
                          key={friend.uid}
                          onClick={() =>
                            setSelectedFriendsForGroup((prev) =>
                              isSelected ? prev.filter((id) => id !== friend.uid) : [...prev, friend.uid]
                            )
                          }
                          className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition cursor-pointer ${
                            isSelected ? 'bg-sky-400/15 text-sky-500 dark:text-sky-300' : 'hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={friend.photoURL || avatarFallback}
                              alt={friend.displayName}
                              className="w-7 h-7 rounded-full object-cover"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-medium truncate">
                                <KonnectText text={friend.displayName} />
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono truncate">
                                @<KonnectText text={friend.username} />
                              </p>
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-sky-400 flex-shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={loadingCreateGroup || !newGroupName.trim()}
                className="w-full py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                {loadingCreateGroup ? 'Creating Group...' : 'Create Group'}
              </button>
            </form>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

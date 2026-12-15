import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Phone,
  Video,
  MoreVertical,
  Send,
  Smile,
  Play,
  Pause,
  RefreshCw,
  Ban,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Check,
  CheckCheck,
  Sparkles,
  Image as ImageIcon,
  X,
  ArrowLeft,
  Search,
  PhoneOff,
  Settings as SettingsIcon,
  Crown,
  UserPlus,
  UserMinus,
  Maximize2,
  Minimize2,
  Download,
  ChevronUp,
  ChevronDown,
  Paperclip,
  Trash2,
  Reply,
  Pencil,
  Copy,
  VideoOff,
  MonitorUp,
  Pin,
  PinOff,
  Star,
  BarChart3,
  FileText,
  Plus,
  PictureInPicture2,
  SwitchCamera,
  Bookmark,
  Timer,
} from 'lucide-react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  setDoc,
  updateDoc,
  doc,
  arrayUnion,
  arrayRemove,
  getDoc,
  writeBatch,
  getDocs,
  serverTimestamp,
  increment,
  deleteDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { UserProfile, Message, ChatPoll, isThemeLight } from '../types';
import { sendPushToUser } from '../lib/webPush';
import { compressImageFile } from '../lib/imageUtils';
import { EMOJI_LIST } from '../emojis';
import { SecureAvatar } from './SecureAvatar';
import { VerifiedBadge } from './VerifiedBadge';
import { AppLogo, KonnectInlineLogo, KonnectText, splitKonnectTokens } from './AppLogo';
import { KonnectChatInput } from './KonnectChatInput';

// @ts-ignore
import neuroxAvatar from '../assets/images/neurox_ai_avatar_1795956801544.jpg';
// @ts-ignore
import oxaStudiosLogo from '../assets/images/oxa_studios_logo_1795956801452.jpg';
// @ts-ignore
import avatarPresetOne from '../assets/images/avatar_preset_one_1795956801740.jpg';
// @ts-ignore
import avatarPresetTwo from '../assets/images/avatar_preset_two_1795956801203.jpg';
// @ts-ignore
import bannerStudioLight from '../assets/images/banner_studio_light_1795956800893.jpg';
// @ts-ignore
import bannerStudioDark from '../assets/images/banner_studio_dark_1795956801909.jpg';

const RTC_ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const isMobileDevice = () =>
  typeof window !== 'undefined' &&
  (window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

export const GROUP_PICTURE_PRESETS = [
  { name: 'Studio', url: oxaStudiosLogo },
  { name: 'Neural', url: neuroxAvatar },
  { name: 'Portrait', url: avatarPresetOne },
  { name: 'Minimal', url: avatarPresetTwo },
  { name: 'Daylight', url: bannerStudioLight },
  { name: 'Slate', url: bannerStudioDark },
];

const isBotUid = (uid: string) =>
  uid === 'orion-ai' || uid === 'oxa-studios' || uid === 'oxa-llc';

const isOfficialChannelUid = (uid: string) =>
  uid === 'oxa-studios' || uid === 'oxa-llc';

const getBotPhotoURL = (uid: string, url: string | undefined): string => {
  if (uid === 'orion-ai') return neuroxAvatar;
  if (isOfficialChannelUid(uid)) return oxaStudiosLogo;
  return url || avatarPresetOne;
};

const getAnimatedEmojiUrl = (emoji: string) => {
  const codePoints = Array.from(emoji)
    .map((char) => char.codePointAt(0)?.toString(16))
    .filter((hex) => hex && hex !== 'fe0f');
  const hexStr = codePoints.join('_');
  return `https://fonts.gstatic.com/s/e/notoemoji/latest/${hexStr}/512.webp`;
};

const SecureImage = ({
  src,
  className,
  ...props
}: {
  src: string;
  className?: string;
  [key: string]: any;
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>(src);

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;
    if (!src) return;

    if (src.startsWith('blob:') || src.startsWith('data:') || src.startsWith('/')) {
      setResolvedSrc(src);
      return;
    }

    fetch(src)
      .then((res) => res.blob())
      .then((blob) => {
        if (active) {
          createdBlobUrl = URL.createObjectURL(blob);
          setResolvedSrc(createdBlobUrl);
        }
      })
      .catch(() => {
        if (active) setResolvedSrc(src);
      });

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [src]);

  return <img src={resolvedSrc} className={className} {...props} />;
};

const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const highlightMatch = (text: string, queryStr: string) => {
  if (!queryStr) return text;
  const regex = new RegExp(`(${escapeRegExp(queryStr)})`, 'gi');
  return text.split(regex).map((seg, idx) =>
    seg.toLowerCase() === queryStr.toLowerCase() ? (
      <mark
        key={idx}
        className="bg-amber-400/35 text-inherit font-semibold px-0.5 rounded border-b border-amber-500"
      >
        {seg}
      </mark>
    ) : (
      seg
    )
  );
};

const renderTextSegmentWithBrand = (
  text: string,
  highlightText?: string,
  onBlueBubble = false
) => {
  const tokens = splitKonnectTokens(text);
  return tokens.map((tok, idx) => {
    if (tok.type === 'konnect') {
      const isMatch =
        !!highlightText &&
        tok.value.toLowerCase().includes(highlightText.trim().toLowerCase());
      if (isMatch) {
        return (
          <mark
            key={idx}
            className="bg-amber-400/35 px-0.5 rounded border-b border-amber-500 inline-flex items-center align-middle"
          >
            <KonnectInlineLogo onBlueBubble={onBlueBubble} />
          </mark>
        );
      }
      return (
        <React.Fragment key={idx}>
          <KonnectInlineLogo onBlueBubble={onBlueBubble} />
        </React.Fragment>
      );
    }
    return highlightText ? (
      <React.Fragment key={idx}>{highlightMatch(tok.value, highlightText)}</React.Fragment>
    ) : (
      tok.value
    );
  });
};

const renderEmojisOnly = (text: string, highlightText?: string, onBlueBubble = false) => {
  if (!text) return '';
  const EMOJI_REGEX = /(\p{Emoji_Presentation})/gu;
  const parts = text.split(EMOJI_REGEX);
  if (parts.length === 1) {
    return renderTextSegmentWithBrand(text, highlightText, onBlueBubble);
  }
  return parts.map((part, i) => {
    if (part && part.match(/\p{Emoji_Presentation}/u)) {
      return (
        <span
          key={i}
          className="relative inline-flex items-center align-middle"
          style={{ contentVisibility: 'auto' }}
        >
          <span
            className="absolute opacity-0 pointer-events-none select-text"
            style={{ fontSize: '0.1px', width: '1px', height: '1px', overflow: 'hidden' }}
          >
            {part}
          </span>
          <img
            src={getAnimatedEmojiUrl(part)}
            alt={part}
            draggable="false"
            className="w-5 h-5 object-contain inline-block align-middle select-none"
            onError={(evt) => {
              (evt.target as HTMLElement).style.display = 'none';
              const parent = (evt.target as HTMLElement).parentElement;
              if (parent && !parent.querySelector(`.fallback-emoji-${i}`)) {
                const span = document.createElement('span');
                span.className = `text-sm fallback-emoji-${i} align-middle`;
                span.innerText = part;
                parent.insertBefore(span, evt.target as HTMLElement);
              }
            }}
            referrerPolicy="no-referrer"
          />
        </span>
      );
    }
    return (
      <React.Fragment key={i}>
        {renderTextSegmentWithBrand(part, highlightText, onBlueBubble)}
      </React.Fragment>
    );
  });
};

const renderMessageContent = (text: string, highlightText?: string, onBlueBubble = false) => {
  if (!text) return null;
  const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;
  const parts = text.split(URL_REGEX);

  return (
    <p className="text-[13px] leading-relaxed font-sans select-text break-words whitespace-pre-wrap">
      {parts.map((part, i) => {
        if (part.match(URL_REGEX)) {
          const rawHref = part.toLowerCase().startsWith('http') ? part : `https://${part}`;
          const safeHref = /^https?:\/\//i.test(rawHref) ? rawHref : '#';
          return (
            <a
              key={i}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium break-all inline-block opacity-95 hover:opacity-100"
            >
              {part}
            </a>
          );
        }
        return <React.Fragment key={i}>{renderEmojisOnly(part, highlightText, onBlueBubble)}</React.Fragment>;
      })}
    </p>
  );
};

const isSameDay = (d1: Date, d2: Date) =>
  d1.getFullYear() === d2.getFullYear() &&
  d1.getMonth() === d2.getMonth() &&
  d1.getDate() === d2.getDate();

const getDaySeparator = (date: Date) => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
};

interface ChatWindowProps {
  chatId: string;
  myProfile: UserProfile;
  partnerProfile: UserProfile;
  onCloseChat?: () => void;
  profilesMap: Record<string, UserProfile>;
  autoOpenProfile?: boolean;
  isCallMinimized?: boolean;
  detachedMiniMode?: boolean;
  onToggleMinimizeCall?: (minimized: boolean) => void;
  onExpandCall?: () => void;
  onCallActiveChange?: (active: boolean) => void;
}

export default function ChatWindow({
  chatId,
  myProfile,
  partnerProfile: rawPartnerProfile,
  onCloseChat,
  profilesMap,
  autoOpenProfile,
  isCallMinimized = false,
  detachedMiniMode = false,
  onToggleMinimizeCall,
  onExpandCall,
  onCallActiveChange,
}: ChatWindowProps) {
  const partnerProfile =
    rawPartnerProfile.uid === 'orion-ai'
      ? {
          ...rawPartnerProfile,
          displayName: 'Neurox AI',
          username: 'neurox_ai',
          bio: 'Intelligent assistant inside Konnect by Oxa Studios.',
        }
      : isOfficialChannelUid(rawPartnerProfile.uid)
        ? {
            ...rawPartnerProfile,
            uid: 'oxa-studios',
            displayName: 'Oxa Studios',
            username: 'oxa_studios',
            bio: 'Official product updates and announcements from Oxa Studios.',
          }
        : rawPartnerProfile;

  const isLight = isThemeLight(myProfile.theme);
  const isSavedVault = chatId === `saved_${myProfile.uid}` || partnerProfile.uid === myProfile.uid;

  const [messages, setMessages] = useState<Message[]>([]);
  const [disappearAfterHours, setDisappearAfterHours] = useState<0 | 24 | 168>(0);
  const [vaultNotice, setVaultNotice] = useState('');
  const [inputText, setInputText] = useState('');
  const [aiMode, setAiMode] = useState<'AI' | 'WIKI'>(() => {
    return (localStorage.getItem(`konnect_ai_mode_${myProfile.uid}`) as 'AI' | 'WIKI') || 'AI';
  });

  // UI drawers & modals
  const [showEmojis, setShowEmojis] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [showPartnerProfileDrawer, setShowPartnerProfileDrawer] = useState(false);
  const [showMediaGrid, setShowMediaGrid] = useState(false);
  const [mediaDrawerTab, setMediaDrawerTab] = useState<'media' | 'starred'>('media');
  const [pinnedMessage, setPinnedMessage] = useState<{
    id: string;
    text: string;
    senderName: string;
    senderId: string;
    pinnedBy?: string;
  } | null>(null);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [selectedLightboxImage, setSelectedLightboxImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    senderName: string;
    text: string;
    type?: Message['type'];
  } | null>(null);
  const [editingMessage, setEditingMessage] = useState<{ id: string; text: string } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [activeReactionPickerId, setActiveReactionPickerId] = useState<string | null>(null);
  const touchTimeoutRef = useRef<Record<string, any>>({});

  // Search states
  const [showSearch, setShowSearch] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchMode, setSearchMode] = useState<'highlight' | 'filter'>('highlight');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);

  // Voice note state
  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);
  const recordInterval = useRef<any>(null);
  const recordDurationRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const [activeVoiceNote, setActiveVoiceNote] = useState<string | null>(null);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const audioCtxRef = useRef<any>(null);
  const audioNodeRef = useRef<any>(null);

  // Bot typing states
  const [orionTyping, setOrionTyping] = useState(false);

  // Native Konnect WebRTC Call session & Mobile PiP refs
  const [callSession, setCallSession] = useState<{
    id: string;
    type: 'voice' | 'video';
    status: 'ringing' | 'connected' | 'ended';
    roomId?: string;
    callerId?: string;
    receiverId?: string;
  } | null>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isCallFullScreen, setIsCallFullScreen] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [callSessionNonce, setCallSessionNonce] = useState(0);
  const [callEngineState, setCallEngineState] = useState<'idle' | 'connecting' | 'joined' | 'reconnecting'>('idle');
  const [callEngineNotice, setCallEngineNotice] = useState('');
  const [remoteParticipantJoined, setRemoteParticipantJoined] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [isPipActive, setIsPipActive] = useState(false);
  const [showMobileAttachMenu, setShowMobileAttachMenu] = useState(false);
  const [activeCallSignal, setActiveCallSignal] = useState<{
    offer?: { type: string; sdp: string };
    answer?: { type: string; sdp: string };
    callerCandidates?: any[];
    receiverCandidates?: any[];
  } | null>(null);

  const callIntervalRef = useRef<any>(null);
  const callRingNode = useRef<any>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const processedCandidatesRef = useRef<Set<string>>(new Set());
  const pendingIceCandidatesRef = useRef<any[]>([]);
  const offerCreatedForCallRef = useRef<string | null>(null);
  const answerCreatedForCallRef = useRef<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipIntervalRef = useRef<any>(null);
  const wakeLockRef = useRef<any>(null);

  const callSessionRef = useRef(callSession);
  const callTimerRef = useRef(callTimer);
  const endingCallRef = useRef(false);
  const isVideoMutedRef = useRef(isVideoMuted);
  const isSpeakerMutedRef = useRef(isSpeakerMuted);

  useEffect(() => {
    isVideoMutedRef.current = isVideoMuted;
  }, [isVideoMuted]);

  useEffect(() => {
    isSpeakerMutedRef.current = isSpeakerMuted;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = isSpeakerMuted;
    }
  }, [isSpeakerMuted]);

  useEffect(() => {
    callSessionRef.current = callSession;
  }, [callSession]);

  useEffect(() => {
    callTimerRef.current = callTimer;
  }, [callTimer]);

  // Typing & Group states
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const isTypingRef = useRef(false);
  const typingTimeoutRef = useRef<any>(null);

  const [currentGroupData, setCurrentGroupData] = useState<any>(null);
  const [isEditingGroup, setIsEditingGroup] = useState(false);
  const [groupNameInput, setGroupNameInput] = useState('');
  const [groupPhotoInput, setGroupPhotoInput] = useState('');
  const [groupDescInput, setGroupDescInput] = useState('');
  const [selectedNewMember, setSelectedNewMember] = useState('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const quickReactions = ['❤️', '👍', '😂', '😮', '😢', '🔥', '🎉'];

  const handleTouchStart = (msgId: string) => {
    if (touchTimeoutRef.current[msgId]) clearTimeout(touchTimeoutRef.current[msgId]);
    touchTimeoutRef.current[msgId] = setTimeout(() => {
      setActiveReactionPickerId(msgId);
      if (navigator.vibrate) navigator.vibrate(40);
    }, 450);
  };

  const handleTouchEnd = (msgId: string) => {
    if (touchTimeoutRef.current[msgId]) {
      clearTimeout(touchTimeoutRef.current[msgId]);
      delete touchTimeoutRef.current[msgId];
    }
  };

  const matchIds = useMemo(() => {
    if (!searchText) return [];
    return messages
      .filter((m) => m.type === 'text' && (m.text || '').toLowerCase().includes(searchText.toLowerCase()))
      .map((m) => m.id);
  }, [messages, searchText]);

  useEffect(() => {
    setActiveSearchIndex(0);
  }, [searchText]);

  const handlePrevSearchMatch = () => {
    if (matchIds.length === 0) return;
    setActiveSearchIndex((prev) => (prev > 0 ? prev - 1 : matchIds.length - 1));
  };

  const handleNextSearchMatch = () => {
    if (matchIds.length === 0) return;
    setActiveSearchIndex((prev) => (prev < matchIds.length - 1 ? prev + 1 : 0));
  };

  const focusedMatchId = matchIds[activeSearchIndex];
  useEffect(() => {
    if (searchText && focusedMatchId && searchMode === 'highlight') {
      const timer = setTimeout(() => {
        document.getElementById(`msg-${focusedMatchId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [focusedMatchId, searchMode, searchText]);

  useEffect(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Cleanup active voice audio & mic stream on chat change or unmount
  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        try {
          audioPlayerRef.current.pause();
        } catch {}
        audioPlayerRef.current = null;
      }
      if (audioNodeRef.current) {
        try {
          audioNodeRef.current.stop();
        } catch {}
        audioNodeRef.current = null;
      }
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((t) => t.stop());
        audioStreamRef.current = null;
      }
      if (recordInterval.current) {
        clearInterval(recordInterval.current);
      }
      setIsPlayingVoice(false);
      setActiveVoiceNote(null);
      setIsRecording(false);
    };
  }, [chatId]);

  const scrollToBottom = (force = false) => {
    setTimeout(() => {
      if (messagesContainerRef.current) {
        const container = messagesContainerRef.current;
        const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 260;
        if (force || isNearBottom) {
          container.scrollTop = container.scrollHeight;
        }
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }, 80);
  };

  // Neurox AI Response (uses server-side /api/ai/chat or Wikipedia)
  const handleOrionAIResponse = async (userPrompt: string) => {
    if (partnerProfile.uid !== 'orion-ai') return;
    setOrionTyping(true);

    const localMsgsKey = `konnect_local_messages_orion-ai_${myProfile.uid}`;
    const localChatKey = `konnect_local_chat_orion-ai_${myProfile.uid}`;

    const saveLocalMessageAndChat = (replyText: string, replyType: Message['type'], mediaUrl?: string) => {
      const replyMsg = {
        id: `msg-orion-${Date.now()}`,
        senderId: 'orion-ai',
        receiverId: myProfile.uid,
        text: replyText,
        timestamp: new Date().toISOString(),
        type: replyType,
        read: false,
        ...(mediaUrl ? { mediaUrl } : {}),
      };

      let list: any[] = [];
      try {
        const stored = localStorage.getItem(localMsgsKey);
        if (stored) list = JSON.parse(stored);
      } catch {}
      list.push(replyMsg);
      localStorage.setItem(localMsgsKey, JSON.stringify(list));

      setMessages(
        list.map((m: any) => ({
          ...m,
          timestamp: m.timestamp ? { toDate: () => new Date(m.timestamp) } : null,
        }))
      );
      scrollToBottom(true);

      localStorage.setItem(
        localChatKey,
        JSON.stringify({
          id: `orion-ai-chat-${myProfile.uid}`,
          participants: [myProfile.uid, 'orion-ai'],
          lastMessage: {
            text: replyText.substring(0, 60),
            timestamp: new Date().toISOString(),
            senderId: 'orion-ai',
          },
          unreadCount: {
            [myProfile.uid]: 0,
            'orion-ai': 0,
          },
        })
      );
    };

    try {
      if (aiMode === 'WIKI') {
        const searchRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            userPrompt
          )}&format=json&origin=*`
        );
        if (!searchRes.ok) throw new Error('Wikipedia search failed');
        const searchData = await searchRes.json();
        const searchResults = searchData?.query?.search || [];

        if (searchResults.length > 0) {
          const topTitle = searchResults[0].title;
          const summaryRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`
          );
          if (summaryRes.ok) {
            const summaryData = await summaryRes.json();
            const extract = summaryData.extract || '';
            const thumbnailSource = summaryData.thumbnail?.source || null;
            if (thumbnailSource) {
              saveLocalMessageAndChat(`Wikipedia: ${topTitle}`, 'image', thumbnailSource);
              if (extract) {
                await new Promise((r) => setTimeout(r, 400));
                saveLocalMessageAndChat(extract, 'text');
              }
            } else {
              saveLocalMessageAndChat(extract || `No summary available for "${topTitle}".`, 'text');
            }
          } else {
            saveLocalMessageAndChat(`Found "${topTitle}", but could not load its summary.`, 'text');
          }
        } else {
          saveLocalMessageAndChat(`No Wikipedia articles matched "${userPrompt}".`, 'text');
        }
      } else {
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) {
          saveLocalMessageAndChat('Please sign in again to message Neurox AI.', 'text');
          return;
        }
        const aiRes = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ prompt: userPrompt }),
        });
        const aiData = await aiRes.json();
        if (!aiRes.ok) {
          saveLocalMessageAndChat(
            aiData?.error || 'Neurox AI could not respond right now. Please try again.',
            'text'
          );
        } else {
          saveLocalMessageAndChat(aiData.text || 'I could not generate a response right now.', 'text');
        }
      }
    } catch (e) {
      console.error('Neurox AI error:', e);
      saveLocalMessageAndChat('Connection interrupted. Please try sending your message again.', 'text');
    } finally {
      setOrionTyping(false);
    }
  };

  // Notify parent when call state toggles so minimized mini window stays alive across tabs
  useEffect(() => {
    onCallActiveChange?.(!!callSession && callSession.status !== 'ended');
  }, [callSession?.status, callSession?.id]);

  // Attach live MediaStreams to visible video/audio tags whenever layout switches (full <-> mini)
  const syncMediaElements = () => {
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play?.().catch(() => {});
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.play?.().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      remoteAudioRef.current.muted = isSpeakerMutedRef.current;
      remoteAudioRef.current.play?.().catch(() => {});
    }
  };

  useEffect(() => {
    syncMediaElements();
  }, [callSession?.status, callSession?.type, isCallMinimized, detachedMiniMode, hasRemoteVideo, isCallFullScreen]);

  // Dual-camera canvas compositor + Mobile Picture-in-Picture launcher
  const stopDualCamPiP = async () => {
    if (pipIntervalRef.current) {
      clearInterval(pipIntervalRef.current);
      pipIntervalRef.current = null;
    }
    try {
      if (document.pictureInPictureElement && document.pictureInPictureElement === pipVideoRef.current) {
        await document.exitPictureInPicture();
      }
    } catch {}
    if (pipVideoRef.current) {
      const s = pipVideoRef.current.srcObject as MediaStream | null;
      s?.getTracks().forEach((t) => t.stop());
      pipVideoRef.current.srcObject = null;
    }
    setIsPipActive(false);
  };

  const ensureDualCamCompositor = () => {
    const canvas = pipCanvasRef.current;
    const pipVid = pipVideoRef.current;
    if (!canvas || !pipVid) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!pipIntervalRef.current) {
      const drawFrame = () => {
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#050C18';
        ctx.fillRect(0, 0, w, h);

        const rVid = remoteVideoRef.current;
        if (rVid && rVid.readyState >= 2 && rVid.videoWidth > 0) {
          const scale = Math.max(w / rVid.videoWidth, h / rVid.videoHeight);
          const dw = rVid.videoWidth * scale;
          const dh = rVid.videoHeight * scale;
          ctx.drawImage(rVid, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          // Draw clean partner avatar circle when remote camera is off
          ctx.fillStyle = '#0A192F';
          ctx.beginPath();
          ctx.arc(w / 2, h / 2 - 12, 54, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.fillStyle = '#E0F2FE';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const initial = (partnerProfile.displayName || 'K').charAt(0).toUpperCase();
          ctx.fillText(initial, w / 2, h / 2 - 12);

          ctx.fillStyle = '#7DD3FC';
          ctx.font = '600 15px sans-serif';
          ctx.fillText(partnerProfile.displayName.slice(0, 18), w / 2, h / 2 + 62);
        }

        // Corner self-view overlay (so user & caller remain visible together)
        const lVid = localVideoRef.current;
        if (lVid && lVid.readyState >= 2 && lVid.videoWidth > 0 && !isVideoMutedRef.current) {
          const pw = 104;
          const ph = 140;
          const px = w - pw - 14;
          const py = h - ph - 14;

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(px, py, pw, ph, 14);
          ctx.clip();
          const lScale = Math.max(pw / lVid.videoWidth, ph / lVid.videoHeight);
          const ldw = lVid.videoWidth * lScale;
          const ldh = lVid.videoHeight * lScale;
          ctx.drawImage(lVid, px + (pw - ldw) / 2, py + (ph - ldh) / 2, ldw, ldh);
          ctx.restore();

          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(px, py, pw, ph, 14);
          ctx.stroke();
        }

        // Subtle KONNECT badge
        ctx.fillStyle = 'rgba(5, 12, 24, 0.72)';
        ctx.beginPath();
        ctx.roundRect(12, 12, 86, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#7DD3FC';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('KONNECT', 22, 25);
      };

      drawFrame();
      pipIntervalRef.current = setInterval(drawFrame, 42);
    }

    if (!pipVid.srcObject && typeof canvas.captureStream === 'function') {
      const stream = canvas.captureStream(24);
      pipVid.srcObject = stream;
      pipVid.play?.().catch(() => {});
    }
  };

  const enterMobilePiP = async () => {
    if (!isMobileDevice()) return;
    ensureDualCamCompositor();
    const pipVid = pipVideoRef.current as any;
    if (!pipVid) return;

    try {
      await pipVid.play?.();
      if (document.pictureInPictureEnabled && typeof pipVid.requestPictureInPicture === 'function') {
        if (document.pictureInPictureElement !== pipVid) {
          await pipVid.requestPictureInPicture();
        }
        setIsPipActive(true);
      } else if (typeof pipVid.webkitSetPresentationMode === 'function') {
        pipVid.webkitSetPresentationMode('picture-in-picture');
        setIsPipActive(true);
      }
    } catch {
      // Fallback: keep in-app mini floating window open cleanly
      onToggleMinimizeCall?.(true);
    }
  };

  useEffect(() => {
    const pipVid = pipVideoRef.current;
    if (!pipVid) return;
    const onLeavePip = () => setIsPipActive(false);
    pipVid.addEventListener('leavepictureinpicture', onLeavePip);
    return () => pipVid.removeEventListener('leavepictureinpicture', onLeavePip);
  }, []);

  // Keep mobile camera/audio alive when leaving browser (without clearing it) and trigger PiP on mobile
  useEffect(() => {
    if (callSession?.status !== 'connected' || callSession?.type !== 'video') return;
    if (!isMobileDevice()) return;

    ensureDualCamCompositor();

    if ('mediaSession' in navigator) {
      try {
        (navigator.mediaSession as any).setActionHandler?.('enterpictureinpicture', () => {
          enterMobilePiP();
        });
      } catch {}
    }

    const handleVisibility = () => {
      if (document.hidden && callSessionRef.current?.status === 'connected' && callSessionRef.current?.type === 'video') {
        enterMobilePiP();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [callSession?.status, callSession?.type, partnerProfile.displayName]);

  const cleanupRtcEngine = () => {
    stopDualCamPiP();
    if (wakeLockRef.current) {
      try {
        wakeLockRef.current.release?.();
      } catch {}
      wakeLockRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.ontrack = null;
        peerConnectionRef.current.onicecandidate = null;
        peerConnectionRef.current.onconnectionstatechange = null;
        peerConnectionRef.current.close();
      } catch {}
      peerConnectionRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    processedCandidatesRef.current.clear();
    pendingIceCandidatesRef.current = [];
    offerCreatedForCallRef.current = null;
    answerCreatedForCallRef.current = null;
    setHasRemoteVideo(false);
    setIsScreenSharing(false);
  };

  // Native Konnect WebRTC call engine (zero external links)
  useEffect(() => {
    let active = true;

    if (callSession?.status === 'connected' && callSession.id) {
      const startNativeCall = async () => {
        cleanupRtcEngine();
        if (!active) return;

        setCallEngineState('connecting');
        setCallEngineNotice('');
        setRemoteParticipantJoined(false);

        const wantsVideo = callSessionRef.current?.type === 'video';
        setIsMicMuted(false);
        setIsVideoMuted(!wantsVideo);
        setIsSpeakerMuted(false);

        let localStream: MediaStream | null = null;
        try {
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: wantsVideo ? { facingMode: cameraFacing } : false,
          });
        } catch {
          if (wantsVideo) {
            try {
              localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              if (active) {
                setIsVideoMuted(true);
                setCallEngineNotice('Camera unavailable — continuing with voice.');
              }
            } catch {
              if (active) {
                setCallEngineNotice('Microphone permission needed. Allow access and tap Retry.');
              }
            }
          } else if (active) {
            setCallEngineNotice('Microphone permission needed. Allow access and tap Retry.');
          }
        }

        if (!active) {
          localStream?.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = localStream;
        const remoteStream = new MediaStream();
        remoteStreamRef.current = remoteStream;

        const pc = new RTCPeerConnection(RTC_ICE_SERVERS);
        peerConnectionRef.current = pc;

        if (localStream) {
          localStream.getTracks().forEach((track) => {
            pc.addTrack(track, localStream!);
          });
        }

        syncMediaElements();

        pc.ontrack = (event) => {
          if (!active) return;
          const incomingStream = event.streams?.[0];
          if (incomingStream) {
            incomingStream.getTracks().forEach((track) => {
              if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
                remoteStream.addTrack(track);
              }
              if (track.kind === 'video') {
                setHasRemoteVideo(true);
              }
            });
          } else if (event.track) {
            if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
              remoteStream.addTrack(event.track);
            }
            if (event.track.kind === 'video') {
              setHasRemoteVideo(true);
            }
          }
          setRemoteParticipantJoined(true);
          setCallEngineState('joined');
          setCallEngineNotice('');
          syncMediaElements();
        };

        const isCaller = callSessionRef.current?.callerId === myProfile.uid;
        pc.onicecandidate = (event) => {
          if (!event.candidate || !active) return;
          const candPayload = event.candidate.toJSON();
          const fieldName = isCaller ? 'activeCall.callerCandidates' : 'activeCall.receiverCandidates';
          updateDoc(doc(db, 'chats', chatId), {
            [fieldName]: arrayUnion(candPayload),
          }).catch(() => {});
        };

        pc.onconnectionstatechange = () => {
          if (!active) return;
          if (pc.connectionState === 'connected') {
            setCallEngineState('joined');
            setRemoteParticipantJoined(true);
            setCallEngineNotice('');
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            setCallEngineState('reconnecting');
            setCallEngineNotice('Reconnecting encrypted call line...');
          }
        };

        if (isMobileDevice() && 'wakeLock' in navigator) {
          try {
            wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
          } catch {}
        }

        if (wantsVideo && isMobileDevice()) {
          ensureDualCamCompositor();
        }

        if (isCaller && offerCreatedForCallRef.current !== callSession.id) {
          offerCreatedForCallRef.current = callSession.id;
          try {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            await updateDoc(doc(db, 'chats', chatId), {
              'activeCall.offer': { type: offer.type, sdp: offer.sdp },
            });
            setCallEngineState('joined');
          } catch (err) {
            console.warn('Offer setup warning:', err);
          }
        } else {
          setCallEngineState('joined');
        }
      };

      startNativeCall();

      return () => {
        active = false;
        cleanupRtcEngine();
      };
    } else {
      cleanupRtcEngine();
      setCallEngineState('idle');
      setCallEngineNotice('');
      setRemoteParticipantJoined(false);
    }
  }, [callSession?.status, callSession?.id, callSessionNonce]);

  // Process incoming WebRTC offer / answer / ICE candidates from Firestore snapshot
  useEffect(() => {
    const pc = peerConnectionRef.current;
    if (!pc || !callSession || callSession.status !== 'connected' || !activeCallSignal) return;

    const isCaller = callSession.callerId === myProfile.uid;

    const applySignaling = async () => {
      try {
        if (!isCaller && activeCallSignal.offer && !pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(activeCallSignal.offer as RTCSessionDescriptionInit));
          if (answerCreatedForCallRef.current !== callSession.id) {
            answerCreatedForCallRef.current = callSession.id;
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await updateDoc(doc(db, 'chats', chatId), {
              'activeCall.answer': { type: answer.type, sdp: answer.sdp },
            });
          }
        } else if (isCaller && activeCallSignal.answer && !pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(activeCallSignal.answer as RTCSessionDescriptionInit));
        }

        const remoteCandidates = isCaller
          ? activeCallSignal.receiverCandidates || []
          : activeCallSignal.callerCandidates || [];

        for (const cand of remoteCandidates) {
          const key = JSON.stringify(cand);
          if (!processedCandidatesRef.current.has(key)) {
            processedCandidatesRef.current.add(key);
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              pendingIceCandidatesRef.current.push(cand);
            }
          }
        }

        if (pc.remoteDescription && pendingIceCandidatesRef.current.length > 0) {
          const queued = [...pendingIceCandidatesRef.current];
          pendingIceCandidatesRef.current = [];
          for (const qCand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(qCand)).catch(() => {});
          }
        }
      } catch (err) {
        console.warn('WebRTC signaling sync warning:', err);
      }
    };

    applySignaling();
  }, [activeCallSignal, callSession?.status, callSession?.id, callEngineState]);

  // Mark Oxa Studios updates read when opened
  useEffect(() => {
    if (!isOfficialChannelUid(partnerProfile.uid)) return;
    const localOxaKey = `konnect_local_chat_oxa-studios_${myProfile.uid}`;
    try {
      const stored = localStorage.getItem(localOxaKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.unreadCount?.[myProfile.uid] > 0) {
          parsed.unreadCount[myProfile.uid] = 0;
          localStorage.setItem(localOxaKey, JSON.stringify(parsed));
          window.dispatchEvent(new Event('storage'));
        }
      }
    } catch {}
  }, [chatId, partnerProfile.uid, myProfile.uid]);

  // Read messages and mark read
  useEffect(() => {
    if (isBotUid(partnerProfile.uid)) {
      const botId = isOfficialChannelUid(partnerProfile.uid) ? 'oxa-studios' : 'orion-ai';
      const localMsgsKey = `konnect_local_messages_${botId}_${myProfile.uid}`;

      let isInitial = true;
      const loadLocalMessages = () => {
        try {
          const stored = localStorage.getItem(localMsgsKey);
          if (stored) {
            const parsed = JSON.parse(stored);
            setMessages(
              parsed.map((m: any) => ({
                ...m,
                timestamp: m.timestamp ? { toDate: () => new Date(m.timestamp) } : null,
              }))
            );
          } else {
            setMessages([]);
          }
        } catch {
          setMessages([]);
        }
        scrollToBottom(isInitial);
        isInitial = false;
      };

      loadLocalMessages();
      window.addEventListener('storage', loadLocalMessages);
      return () => window.removeEventListener('storage', loadLocalMessages);
    }

    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('timestamp', 'asc'));
    let isInitialLoad = true;

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const list: Message[] = [];
        const unreadBatch = writeBatch(db);
        let needsCommit = false;

        snapshot.forEach((msgDoc) => {
          const data = msgDoc.data() as Message;
          list.push({ ...data, id: msgDoc.id });
          if (data.senderId !== myProfile.uid && !data.read) {
            unreadBatch.update(doc(db, 'chats', chatId, 'messages', msgDoc.id), { read: true });
            needsCommit = true;
          }
        });

        setMessages(list);
        scrollToBottom(isInitialLoad);
        isInitialLoad = false;

        if (needsCommit) {
          try {
            await unreadBatch.commit();
            await updateDoc(doc(db, 'chats', chatId), {
              [`unreadCount.${myProfile.uid}`]: 0,
            });
          } catch {}
        }
      },
      (error) => {
        console.warn('Messages listener error:', error);
      }
    );

    return () => unsubscribe();
  }, [chatId, partnerProfile.uid, myProfile.uid]);

  useEffect(() => {
    setShowPartnerProfileDrawer(Boolean(autoOpenProfile));
    setShowMediaGrid(false);
    setMediaDrawerTab('media');
    setShowSearch(false);
    setSearchText('');
    setReplyTarget(null);
    setEditingMessage(null);
    setShowPollModal(false);
  }, [chatId, autoOpenProfile]);

  useEffect(() => {
    const handleDismissPicker = () => setActiveReactionPickerId(null);
    window.addEventListener('click', handleDismissPicker);
    return () => window.removeEventListener('click', handleDismissPicker);
  }, []);

  // Typing status cleanup when switching chats
  useEffect(() => {
    isTypingRef.current = false;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    return () => {
      if (chatId && !isBotUid(partnerProfile.uid)) {
        updateDoc(doc(db, 'chats', chatId), {
          [`typing.${myProfile.uid}`]: false,
        }).catch(() => {});
      }
    };
  }, [chatId, myProfile.uid, partnerProfile.uid]);

  // Listen to activeCall, typing, pinnedMessage, and group metadata (skip for bot channels)
  useEffect(() => {
    if (isBotUid(partnerProfile.uid)) {
      setTypingUsers({});
      setCurrentGroupData(null);
      setCallSession(null);
      setPinnedMessage(null);
      return;
    }

    const chatDocRef = doc(db, 'chats', chatId);
    const unsubscribe = onSnapshot(
      chatDocRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        setTypingUsers(data?.typing || {});
        setPinnedMessage(data?.pinnedMessage || null);
        const timerHrs = Number(data?.disappearAfterHours) || 0;
        setDisappearAfterHours(timerHrs === 24 || timerHrs === 168 ? timerHrs : 0);
        if (data?.isGroup) setCurrentGroupData(data);

        const activeCall = data?.activeCall;
        if (activeCall && activeCall.status !== 'ended') {
          endingCallRef.current = false;
          setCallSession({
            id: activeCall.id,
            type: activeCall.type,
            status: activeCall.status,
            roomId: activeCall.roomId,
            callerId: activeCall.callerId,
            receiverId: activeCall.receiverId,
          });
          setActiveCallSignal({
            offer: activeCall.offer,
            answer: activeCall.answer,
            callerCandidates: activeCall.callerCandidates || [],
            receiverCandidates: activeCall.receiverCandidates || [],
          });

          if (activeCall.status === 'connected') {
            if (callRingNode.current) {
              try {
                callRingNode.current.osc.stop();
              } catch {}
              callRingNode.current = null;
            }
            if (!callIntervalRef.current) {
              setCallTimer(0);
              callTimerRef.current = 0;
              callIntervalRef.current = setInterval(() => {
                setCallTimer((prev) => {
                  const next = prev + 1;
                  callTimerRef.current = next;
                  return next;
                });
              }, 1000);
            }
          } else if (activeCall.status === 'ringing' && !callRingNode.current) {
            try {
              const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
              const osc = audioCtx.createOscillator();
              const gainNode = audioCtx.createGain();
              osc.connect(gainNode);
              gainNode.connect(audioCtx.destination);
              osc.frequency.setValueAtTime(
                activeCall.receiverId === myProfile.uid ? 440 : 390,
                audioCtx.currentTime
              );
              const now = audioCtx.currentTime;
              gainNode.gain.setValueAtTime(0, now);
              for (let i = 0; i < 60; i += 3) {
                if (activeCall.receiverId === myProfile.uid) {
                  gainNode.gain.setValueAtTime(0.08, now + i);
                  gainNode.gain.setValueAtTime(0.08, now + i + 0.35);
                  gainNode.gain.setValueAtTime(0, now + i + 0.45);
                  gainNode.gain.setValueAtTime(0.08, now + i + 0.65);
                  gainNode.gain.setValueAtTime(0.08, now + i + 1.0);
                  gainNode.gain.setValueAtTime(0, now + i + 1.1);
                } else {
                  gainNode.gain.setValueAtTime(0.05, now + i);
                  gainNode.gain.setValueAtTime(0.05, now + i + 1.0);
                  gainNode.gain.setValueAtTime(0, now + i + 1.15);
                }
              }
              osc.start();
              callRingNode.current = { osc, ctx: audioCtx };
            } catch {}
          }
        } else {
          if (callRingNode.current) {
            try {
              callRingNode.current.osc.stop();
              callRingNode.current.ctx?.close?.().catch?.(() => {});
            } catch {}
            callRingNode.current = null;
          }
          if (callIntervalRef.current) {
            clearInterval(callIntervalRef.current);
            callIntervalRef.current = null;
          }
          setCallSession(null);
          setActiveCallSignal(null);
          setCallEngineState('idle');
          setCallEngineNotice('');
          setRemoteParticipantJoined(false);
          onToggleMinimizeCall?.(false);
        }
      },
      (error) => {
        console.warn('Chat metadata listener error:', error);
      }
    );

    return () => {
      unsubscribe();
      if (callRingNode.current) {
        try {
          callRingNode.current.osc.stop();
        } catch {}
        callRingNode.current = null;
      }
      if (callIntervalRef.current) {
        clearInterval(callIntervalRef.current);
        callIntervalRef.current = null;
      }
    };
  }, [chatId, myProfile.uid, partnerProfile.uid]);

  const updateTypingStatus = async (isTyping: boolean) => {
    if (isBotUid(partnerProfile.uid)) return;
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        [`typing.${myProfile.uid}`]: isTyping,
      });
    } catch {}
  };

  const handleTypingText = (text: string) => {
    setInputText(text);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      updateTypingStatus(true);
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      updateTypingStatus(false);
    }, 2000);
  };

  const handleSendMessage = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const cleanText = (overrideText ?? inputText).trim();
    if (!cleanText) return;

    if (editingMessage && !isBotUid(partnerProfile.uid)) {
      const targetEdit = editingMessage;
      setEditingMessage(null);
      setInputText('');
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      isTypingRef.current = false;
      updateTypingStatus(false);
      try {
        await updateDoc(doc(db, 'chats', chatId, 'messages', targetEdit.id), {
          text: cleanText,
          edited: true,
        });
        const latestMsg = messages[messages.length - 1];
        if (latestMsg && latestMsg.id === targetEdit.id) {
          await updateDoc(doc(db, 'chats', chatId), {
            'lastMessage.text': cleanText,
          });
        }
      } catch (err) {
        console.error('Failed to edit message:', err);
        setActionError('Could not edit that message.');
      }
      return;
    }

    const activeReply = replyTarget;
    setReplyTarget(null);
    if (!overrideText) setInputText('');
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    isTypingRef.current = false;
    updateTypingStatus(false);
    await sendMessagePayload(cleanText, 'text', activeReply ? { replyTo: activeReply } : {});
  };

  const handleDeleteMessage = async (msg: Message) => {
    if (msg.senderId !== myProfile.uid) return;
    if (isBotUid(partnerProfile.uid)) {
      const botId = isOfficialChannelUid(partnerProfile.uid) ? 'oxa-studios' : 'orion-ai';
      const localMsgsKey = `konnect_local_messages_${botId}_${myProfile.uid}`;
      try {
        const stored = localStorage.getItem(localMsgsKey);
        const list = stored ? JSON.parse(stored) : [];
        const filtered = list.filter((m: any) => m.id !== msg.id);
        localStorage.setItem(localMsgsKey, JSON.stringify(filtered));
        setMessages(
          filtered.map((m: any) => ({
            ...m,
            timestamp: m.timestamp ? { toDate: () => new Date(m.timestamp) } : null,
          }))
        );
      } catch {}
      return;
    }

    try {
      await deleteDoc(doc(db, 'chats', chatId, 'messages', msg.id));
    } catch (err) {
      console.error('Failed to delete message:', err);
      setActionError('Could not delete that message.');
    }
  };

  const handleCopyMessage = (msgId: string, text: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId((prev) => (prev === msgId ? null : prev)), 1500);
    } catch {}
  };

  const handleTogglePinMessage = async (msg: Message) => {
    if (isBotUid(partnerProfile.uid)) return;
    try {
      const isCurrentlyPinned = pinnedMessage?.id === msg.id;
      if (isCurrentlyPinned) {
        await updateDoc(doc(db, 'chats', chatId), { pinnedMessage: null });
      } else {
        const previewText =
          msg.type === 'image' ? 'Photo' : msg.type === 'voice' ? `Voice Note (${msg.duration || 0}s)` : msg.text;
        await updateDoc(doc(db, 'chats', chatId), {
          pinnedMessage: {
            id: msg.id,
            text: previewText.slice(0, 140),
            senderName:
              msg.senderId === myProfile.uid
                ? myProfile.displayName
                : msg.senderName || partnerProfile.displayName,
            senderId: msg.senderId,
            pinnedBy: myProfile.uid,
          },
        });
      }
    } catch (err) {
      console.error('Failed to pin message:', err);
      setActionError('Could not update pinned message.');
    }
  };

  const handleUnpinBanner = async () => {
    if (isBotUid(partnerProfile.uid)) return;
    try {
      await updateDoc(doc(db, 'chats', chatId), { pinnedMessage: null });
    } catch {}
  };

  const handleToggleStarMessage = async (msg: Message) => {
    const isStarred = msg.starredBy?.includes(myProfile.uid);
    if (isBotUid(partnerProfile.uid)) {
      const botId = isOfficialChannelUid(partnerProfile.uid) ? 'oxa-studios' : 'orion-ai';
      const localMsgsKey = `konnect_local_messages_${botId}_${myProfile.uid}`;
      try {
        const stored = localStorage.getItem(localMsgsKey);
        const list = stored ? JSON.parse(stored) : [];
        const updatedList = list.map((m: any) => {
          if (m.id !== msg.id) return m;
          const prevStars: string[] = Array.isArray(m.starredBy) ? m.starredBy : [];
          return {
            ...m,
            starredBy: isStarred
              ? prevStars.filter((u) => u !== myProfile.uid)
              : [...prevStars, myProfile.uid],
          };
        });
        localStorage.setItem(localMsgsKey, JSON.stringify(updatedList));
        setMessages(
          updatedList.map((m: any) => ({
            ...m,
            timestamp: m.timestamp ? { toDate: () => new Date(m.timestamp) } : null,
          }))
        );
      } catch {}
      return;
    }

    try {
      await updateDoc(doc(db, 'chats', chatId, 'messages', msg.id), {
        starredBy: isStarred ? arrayRemove(myProfile.uid) : arrayUnion(myProfile.uid),
      });
    } catch (err) {
      console.error('Failed to star message:', err);
      setActionError('Could not save starred message.');
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = pollQuestion.trim();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) return;

    const pollPayload: ChatPoll = {
      question: cleanQ,
      options: cleanOpts.map((optText, idx) => ({
        id: `opt_${idx}_${Date.now()}`,
        text: optText,
        votes: [],
      })),
    };

    setShowPollModal(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    await sendMessagePayload(`📊 Poll: ${cleanQ}`, 'text', { poll: pollPayload });
  };

  const handleVotePoll = async (msg: Message, optionId: string) => {
    if (!msg.poll || isBotUid(partnerProfile.uid)) return;
    const nextOptions = msg.poll.options.map((opt) => {
      if (opt.id !== optionId) return opt;
      const hasVoted = opt.votes?.includes(myProfile.uid);
      return {
        ...opt,
        votes: hasVoted
          ? opt.votes.filter((u) => u !== myProfile.uid)
          : [...(opt.votes || []), myProfile.uid],
      };
    });
    try {
      await updateDoc(doc(db, 'chats', chatId, 'messages', msg.id), {
        'poll.options': nextOptions,
      });
    } catch (err) {
      console.error('Failed to vote on poll:', err);
      setActionError('Could not submit your vote.');
    }
  };

  const handleExportChatTranscript = () => {
    const lines = [
      `Konnect Chat Transcript — ${partnerProfile.displayName} (@${partnerProfile.username})`,
      `Exported ${new Date().toLocaleString()} · Powered by & made in SPARK™ ENGINE By Oxa Studios`,
      '------------------------------------------------------------',
      ...messages.map((m) => {
        const dt = m.timestamp?.toDate ? m.timestamp.toDate() : m.timestamp ? new Date(m.timestamp) : new Date();
        const sender =
          m.senderId === myProfile.uid ? myProfile.displayName : m.senderName || partnerProfile.displayName;
        const body =
          m.type === 'image'
            ? '[Photo]'
            : m.type === 'voice'
              ? `[Voice Note ${m.duration || 0}s]`
              : m.text;
        return `[${dt.toLocaleString()}] ${sender}: ${body}`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `konnect_${partnerProfile.username}_transcript.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSetDisappearTimer = async (hours: 0 | 24 | 168) => {
    if (isBotUid(partnerProfile.uid) || isSavedVault) return;
    setDisappearAfterHours(hours);
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        disappearAfterHours: hours,
      });
    } catch (err) {
      console.error('Could not update disappearing timer:', err);
      setActionError('Could not update disappearing messages setting.');
    }
  };

  const handleSaveToVault = async (msg: Message) => {
    const vaultChatId = `saved_${myProfile.uid}`;
    try {
      const vaultRef = doc(db, 'chats', vaultChatId);
      const vaultSnap = await getDoc(vaultRef);
      const preview =
        msg.type === 'image' ? 'Saved photo' : msg.type === 'voice' ? `Voice note (${msg.duration || 0}s)` : msg.text;
      if (!vaultSnap.exists()) {
        await setDoc(vaultRef, {
          isSavedVault: true,
          participants: [myProfile.uid],
          createdAt: new Date(),
          lastMessage: {
            text: preview.slice(0, 80),
            senderId: myProfile.uid,
            timestamp: new Date(),
          },
          unreadCount: { [myProfile.uid]: 0 },
        });
      } else {
        await updateDoc(vaultRef, {
          lastMessage: {
            text: preview.slice(0, 80),
            senderId: myProfile.uid,
            timestamp: new Date(),
          },
        });
      }
      await addDoc(collection(db, 'chats', vaultChatId, 'messages'), {
        senderId: myProfile.uid,
        receiverId: myProfile.uid,
        senderName: myProfile.displayName,
        text: msg.text || (msg.type === 'image' ? 'Saved photo' : `Voice note (${msg.duration || 0}s)`),
        timestamp: serverTimestamp() || new Date(),
        type: msg.type === 'call_log' ? 'text' : msg.type,
        ...(msg.mediaUrl ? { mediaUrl: msg.mediaUrl } : {}),
        ...(msg.duration ? { duration: msg.duration } : {}),
        read: true,
      });
      setVaultNotice('Saved to your Personal Cloud Vault');
      setTimeout(() => setVaultNotice(''), 2400);
    } catch (err) {
      console.error('Could not save to vault:', err);
      setActionError('Could not save message to Vault.');
    }
  };

  const sendMessagePayload = async (
    text: string,
    type: Message['type'],
    extraFields: Record<string, any> = {}
  ) => {
    if (isBotUid(partnerProfile.uid)) {
      const botId = isOfficialChannelUid(partnerProfile.uid) ? 'oxa-studios' : 'orion-ai';
      const localMsgsKey = `konnect_local_messages_${botId}_${myProfile.uid}`;
      const localChatKey = `konnect_local_chat_${botId}_${myProfile.uid}`;

      const userMsg = {
        id: `msg-user-${Date.now()}`,
        senderId: myProfile.uid,
        receiverId: botId,
        text,
        timestamp: new Date().toISOString(),
        type,
        read: true,
        ...extraFields,
      };

      let list: any[] = [];
      try {
        const stored = localStorage.getItem(localMsgsKey);
        if (stored) list = JSON.parse(stored);
      } catch {}
      list.push(userMsg);
      localStorage.setItem(localMsgsKey, JSON.stringify(list));

      setMessages(
        list.map((m: any) => ({
          ...m,
          timestamp: m.timestamp ? { toDate: () => new Date(m.timestamp) } : null,
        }))
      );
      scrollToBottom(true);

      localStorage.setItem(
        localChatKey,
        JSON.stringify({
          id: `${botId}-chat-${myProfile.uid}`,
          participants: [myProfile.uid, botId],
          lastMessage: {
            text: type === 'image' ? 'Photo' : text,
            timestamp: new Date().toISOString(),
            senderId: myProfile.uid,
          },
          unreadCount: { [myProfile.uid]: 0, [botId]: 0 },
        })
      );

      if (type === 'text' && botId === 'orion-ai') {
        handleOrionAIResponse(text);
      }
      return;
    }

    const payload = {
      senderId: myProfile.uid,
      receiverId: partnerProfile.uid,
      senderName: myProfile.displayName,
      text,
      timestamp: serverTimestamp() || new Date(),
      type,
      read: false,
      ...extraFields,
    };

    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), payload);
      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: {
          text: type === 'image' ? 'Photo' : text,
          timestamp: new Date(),
          senderId: myProfile.uid,
        },
        ...(isSavedVault ? {} : { [`unreadCount.${partnerProfile.uid}`]: increment(1) }),
      });

      if (!partnerProfile.isGroup && !isSavedVault) {
        sendPushToUser(
          partnerProfile.uid,
          myProfile.displayName,
          type === 'image' ? 'Sent a photo' : text,
          myProfile.email,
          'message',
          chatId
        ).catch(() => {});
      }

      scrollToBottom(true);
    } catch (e) {
      console.error('Failed to send message:', e);
      setActionError('Could not send message. Check your connection.');
    }
  };

  const processAndSendImageFile = async (file: File) => {
    setActionError('');
    setUploadingImage(true);
    try {
      const compressed = await compressImageFile(file, 960, 0.8);
      await sendMessagePayload('Photo', 'image', { mediaUrl: compressed });
    } catch (err: any) {
      setActionError(err?.message || 'Could not process selected image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleImageAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processAndSendImageFile(file);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleDropFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (isBotUid(partnerProfile.uid)) return;
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await processAndSendImageFile(file);
    }
  };

  const handleBlockAction = async () => {
    const isCurrentlyBlocked = myProfile.blockedUsers?.includes(partnerProfile.uid);
    const updatedBlocked = isCurrentlyBlocked
      ? (myProfile.blockedUsers || []).filter((uid) => uid !== partnerProfile.uid)
      : [...(myProfile.blockedUsers || []), partnerProfile.uid];

    try {
      await updateDoc(doc(db, 'profiles', myProfile.uid), { blockedUsers: updatedBlocked });
      myProfile.blockedUsers = updatedBlocked;
      onCloseChat?.();
    } catch (e) {
      console.error(e);
    }
  };

  const requestRemoveFriend = () => {
    setConfirmModal({
      title: `Remove @${partnerProfile.username}?`,
      description: 'This removes the Konnection conversation from your list.',
      confirmLabel: 'Remove Konnection',
      destructive: true,
      onConfirm: async () => {
        await deleteDoc(doc(db, 'chats', chatId));
        try {
          await deleteDoc(doc(db, 'friendRequests', `${myProfile.uid}_${partnerProfile.uid}`));
          await deleteDoc(doc(db, 'friendRequests', `${partnerProfile.uid}_${myProfile.uid}`));
        } catch {}
        onCloseChat?.();
      },
    });
  };

  const requestClearHistory = () => {
    setConfirmModal({
      title: 'Clear chat history?',
      description: 'All messages in this conversation will be permanently deleted.',
      confirmLabel: 'Clear History',
      destructive: true,
      onConfirm: async () => {
        const messagesRef = collection(db, 'chats', chatId, 'messages');
        const snap = await getDocs(messagesRef);
        const batch = writeBatch(db);
        snap.forEach((d) => batch.delete(doc(db, 'chats', chatId, 'messages', d.id)));
        await batch.commit();
        await updateDoc(doc(db, 'chats', chatId), {
          lastMessage: {
            text: 'Conversation cleared',
            timestamp: new Date(),
            senderId: myProfile.uid,
          },
        });
      },
    });
  };

  const handleAddReaction = async (messageId: string, emoji: string) => {
    if (isBotUid(partnerProfile.uid)) return;
    try {
      const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
      const snap = await getDoc(msgRef);
      if (snap.exists()) {
        const msg = snap.data() as Message;
        const currentReactions = { ...(msg.reactions || {}) };
        if (currentReactions[myProfile.uid] === emoji) {
          delete currentReactions[myProfile.uid];
        } else {
          currentReactions[myProfile.uid] = emoji;
        }
        await updateDoc(msgRef, { reactions: currentReactions });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordDuration(0);
      recordDurationRef.current = 0;

      recordInterval.current = setInterval(() => {
        setRecordDuration((prev) => {
          const nextVal = prev + 1;
          recordDurationRef.current = nextVal;
          return nextVal;
        });
      }, 1000);
    } catch {
      setActionError('Microphone permission is required for voice notes.');
    }
  };

  const stopRecording = async (cancel = false) => {
    if (!mediaRecorderRef.current || !isRecording) return;
    setIsRecording(false);
    clearInterval(recordInterval.current);

    const recorder = mediaRecorderRef.current;
    recorder.onstop = async () => {
      const finalDuration = recordDurationRef.current;
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((track) => track.stop());
        audioStreamRef.current = null;
      }
      if (cancel || finalDuration < 1) return;

      const audioBlob = new Blob(audioChunksRef.current, {
        type: recorder.mimeType || 'audio/webm',
      });
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Audio = reader.result as string;
        await sendMessagePayload(`Voice Note (${finalDuration}s)`, 'voice', {
          mediaUrl: base64Audio,
          duration: finalDuration,
        });
      };
    };

    recorder.stop();
  };

  const downloadImage = async (url: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `konnect_media_${Date.now()}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch {
      const link = document.createElement('a');
      link.href = url;
      link.download = `konnect_media_${Date.now()}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const playVoiceNote = (mediaUrl: string, duration: number) => {
    if (activeVoiceNote === mediaUrl && isPlayingVoice) {
      setIsPlayingVoice(false);
      if (audioPlayerRef.current) {
        try {
          audioPlayerRef.current.pause();
        } catch {}
      }
      if (audioNodeRef.current) {
        try {
          audioNodeRef.current.stop();
        } catch {}
      }
      return;
    }

    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
      } catch {}
      audioPlayerRef.current = null;
    }
    if (audioNodeRef.current) {
      try {
        audioNodeRef.current.stop();
      } catch {}
      audioNodeRef.current = null;
    }

    setActiveVoiceNote(mediaUrl);
    setIsPlayingVoice(true);

    if (mediaUrl.startsWith('data:audio') || mediaUrl.startsWith('blob:') || mediaUrl.startsWith('http')) {
      try {
        const audio = new Audio(mediaUrl);
        audioPlayerRef.current = audio;
        audio.playbackRate = playbackSpeed;
        audio.play().catch(() => {
          setIsPlayingVoice(false);
          setActiveVoiceNote(null);
        });
        audio.onended = () => {
          setIsPlayingVoice(false);
          setActiveVoiceNote(null);
        };
      } catch {
        setIsPlayingVoice(false);
        setActiveVoiceNote(null);
      }
    } else {
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = audioCtx;
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        audioNodeRef.current = osc;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration / playbackSpeed);
        osc.start();
        osc.stop(audioCtx.currentTime + duration / playbackSpeed);
        setTimeout(() => {
          setIsPlayingVoice(false);
          setActiveVoiceNote(null);
        }, (duration * 1000) / playbackSpeed);
      } catch {
        setIsPlayingVoice(false);
      }
    }
  };

  // Call initiation & actions
  const startCall = async (type: 'voice' | 'video') => {
    const cleanChatKey = chatId.replace(/[^a-zA-Z0-9]/g, '');
    const uniqueRoomId = `KonnectOxa${cleanChatKey}${Date.now().toString(36)}`;
    const callPayload = {
      id: `call_${Date.now()}`,
      type,
      status: 'ringing' as const,
      roomId: uniqueRoomId,
      callerId: myProfile.uid,
      receiverId: partnerProfile.uid,
      callerCandidates: [],
      receiverCandidates: [],
    };

    try {
      endingCallRef.current = false;
      onToggleMinimizeCall?.(false);
      setCallEngineState('idle');
      setCallEngineNotice('');
      await updateDoc(doc(db, 'chats', chatId), { activeCall: callPayload });
      sendPushToUser(
        partnerProfile.uid,
        `${myProfile.displayName} — Incoming ${type} call`,
        'Tap to answer on Konnect',
        myProfile.email,
        'call',
        chatId
      ).catch(() => {});
    } catch (e) {
      console.error('Failed to initiate call:', e);
      setActionError('Could not place call right now.');
    }
  };

  const endCall = async () => {
    if (endingCallRef.current) return;
    endingCallRef.current = true;

    try {
      if (callRingNode.current) {
        try {
          callRingNode.current.osc.stop();
          callRingNode.current.ctx?.close?.().catch?.(() => {});
        } catch {}
        callRingNode.current = null;
      }
      if (callIntervalRef.current) {
        clearInterval(callIntervalRef.current);
        callIntervalRef.current = null;
      }

      cleanupRtcEngine();

      const currentSession = callSessionRef.current;
      const elapsedSeconds = callTimerRef.current;

      if (currentSession) {
        try {
          if (currentSession.status === 'ringing') {
            await sendMessagePayload(
              currentSession.callerId === myProfile.uid
                ? `Cancelled ${currentSession.type} call`
                : `Declined ${currentSession.type} call`,
              'call_log'
            );
          } else {
            const mins = Math.floor(elapsedSeconds / 60);
            const secs = elapsedSeconds % 60;
            const durationLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
            await sendMessagePayload(
              `${currentSession.type === 'video' ? 'Video' : 'Voice'} call ended (${durationLabel})`,
              'call_log'
            );
          }
        } catch {}
      }

      try {
        await updateDoc(doc(db, 'chats', chatId), { activeCall: null });
      } catch (e) {
        console.warn('Failed clearing activeCall:', e);
      }
    } finally {
      setIsCallFullScreen(false);
      onToggleMinimizeCall?.(false);
      setIsMicMuted(false);
      setIsVideoMuted(false);
      setIsScreenSharing(false);
      setIsSpeakerMuted(false);
      setCallEngineState('idle');
      setCallEngineNotice('');
      setRemoteParticipantJoined(false);
      setActiveCallSignal(null);
      setCallSession(null);
    }
  };

  const acceptCall = async () => {
    if (callRingNode.current) {
      try {
        callRingNode.current.osc.stop();
        callRingNode.current.ctx?.close?.().catch?.(() => {});
      } catch {}
      callRingNode.current = null;
    }
    try {
      await updateDoc(doc(db, 'chats', chatId), { 'activeCall.status': 'connected' });
    } catch (e) {
      console.error('Failed to accept call:', e);
      setActionError('Could not accept call right now.');
    }
  };

  const toggleCallMic = () => {
    setIsMicMuted((prev) => {
      const next = !prev;
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  };

  const toggleCallVideo = async () => {
    const nextMuted = !isVideoMuted;
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (videoTracks.length > 0) {
      videoTracks.forEach((t) => {
        t.enabled = !nextMuted;
      });
      setIsVideoMuted(nextMuted);
    } else if (!nextMuted) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacing },
        });
        const newTrack = camStream.getVideoTracks()[0];
        if (newTrack && localStreamRef.current) {
          localStreamRef.current.addTrack(newTrack);
          const pc = peerConnectionRef.current;
          if (pc) {
            const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
            if (sender) {
              await sender.replaceTrack(newTrack);
            } else {
              pc.addTrack(newTrack, localStreamRef.current);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await updateDoc(doc(db, 'chats', chatId), {
                'activeCall.offer': { type: offer.type, sdp: offer.sdp },
              });
            }
          }
          setIsVideoMuted(false);
          syncMediaElements();
        }
      } catch {
        setCallEngineNotice('Camera permission needed to turn on video.');
      }
    } else {
      setIsVideoMuted(nextMuted);
    }
  };

  const flipMobileCamera = async () => {
    const nextFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      const oldTracks = localStreamRef.current?.getVideoTracks() || [];
      oldTracks.forEach((t) => {
        localStreamRef.current?.removeTrack(t);
        t.stop();
      });
      localStreamRef.current?.addTrack(newTrack);

      const sender = peerConnectionRef.current?.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newTrack);
      }
      syncMediaElements();
    } catch {
      setCallEngineNotice('Could not switch camera on this device.');
    }
  };

  const toggleCallScreenShare = async () => {
    const pc = peerConnectionRef.current;
    if (!pc) return;

    if (isScreenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack).catch(() => {});
      }
      setIsScreenSharing(false);
      syncMediaElements();
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = displayStream;
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(screenTrack);
      } else if (localStreamRef.current) {
        pc.addTrack(screenTrack, displayStream);
      }
      setIsScreenSharing(true);
      screenTrack.onended = () => {
        setIsScreenSharing(false);
        const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
        const vSender = peerConnectionRef.current?.getSenders().find((s) => s.track?.kind === 'video');
        if (vSender && camTrack) {
          vSender.replaceTrack(camTrack).catch(() => {});
        }
      };
    } catch {
      setCallEngineNotice('Screen sharing was cancelled.');
    }
  };

  const toggleCallSpeaker = () => {
    setIsSpeakerMuted((prev) => {
      const next = !prev;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = next;
      }
      return next;
    });
  };

  const switchToVideoCall = async () => {
    try {
      await updateDoc(doc(db, 'chats', chatId), { 'activeCall.type': 'video' });
      if (isVideoMuted) {
        await toggleCallVideo();
      }
    } catch (e) {
      console.warn('Could not switch to video:', e);
    }
  };

  const switchToVoiceCall = async () => {
    try {
      setIsCallFullScreen(false);
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
      setIsVideoMuted(true);
      await updateDoc(doc(db, 'chats', chatId), { 'activeCall.type': 'voice' });
    } catch (e) {
      console.warn('Could not switch to voice:', e);
    }
  };

  // Group controls
  useEffect(() => {
    if (currentGroupData) {
      setGroupNameInput(currentGroupData.groupName || '');
      setGroupPhotoInput(currentGroupData.groupPhotoURL || '');
      setGroupDescInput(currentGroupData.groupDescription || '');
    }
  }, [currentGroupData, chatId]);

  const handleUpdateGroupDetails = async () => {
    if (!groupNameInput.trim()) return;
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        groupName: groupNameInput.trim(),
        groupPhotoURL: groupPhotoInput.trim() || oxaStudiosLogo,
        groupDescription: groupDescInput.trim() || 'Group conversation',
      });
      setIsEditingGroup(false);
    } catch (e) {
      console.error('Error updating group details:', e);
    }
  };

  const handleAddGroupMember = async (friendUid: string) => {
    if (!friendUid) return;
    try {
      await updateDoc(doc(db, 'chats', chatId), { participants: arrayUnion(friendUid) });
      setSelectedNewMember('');
    } catch (e) {
      console.error('Error adding member:', e);
    }
  };

  const handleRemoveGroupMember = async (memberUid: string) => {
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        participants: arrayRemove(memberUid),
        admins: arrayRemove(memberUid),
      });
    } catch (e) {
      console.error('Error removing member:', e);
    }
  };

  const handleToggleAdmin = async (memberUid: string, isCurrentAdmin: boolean) => {
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        admins: isCurrentAdmin ? arrayRemove(memberUid) : arrayUnion(memberUid),
      });
    } catch (e) {
      console.error('Error toggling admin:', e);
    }
  };

  const handleToggleNoAdminMode = async () => {
    if (!currentGroupData) return;
    try {
      await updateDoc(doc(db, 'chats', chatId), { noAdminMode: !currentGroupData.noAdminMode });
    } catch (e) {
      console.error('Error toggling no-admin mode:', e);
    }
  };

  const handleLeaveGroup = async () => {
    try {
      await updateDoc(doc(db, 'chats', chatId), {
        participants: arrayRemove(myProfile.uid),
        admins: arrayRemove(myProfile.uid),
      });
      onCloseChat?.();
    } catch (e) {
      console.error('Error leaving group:', e);
    }
  };

  const isPartnerTyping = partnerProfile.uid === 'orion-ai' ? orionTyping : !!typingUsers[partnerProfile.uid];

  const surfaceCls = isLight
    ? 'bg-white border-sky-200 text-slate-900'
    : 'bg-[#050C18] border-sky-900/70 text-slate-100';
  const canvasCls = isLight ? 'bg-[#F3FAFF] text-slate-900' : 'bg-black text-slate-100';
  const iconBtnCls = (active: boolean) =>
    active
      ? 'p-2.5 md:p-2 rounded-xl bg-sky-400/20 text-sky-500 dark:text-sky-300 transition cursor-pointer'
      : isLight
        ? 'p-2.5 md:p-2 rounded-xl text-slate-500 hover:bg-sky-100/70 hover:text-sky-700 transition cursor-pointer'
        : 'p-2.5 md:p-2 rounded-xl text-slate-400 hover:bg-[#0A192F] hover:text-sky-300 transition cursor-pointer';

  const formattedTimer = `${Math.floor(callTimer / 60)
    .toString()
    .padStart(2, '0')}:${(callTimer % 60).toString().padStart(2, '0')}`;

  return (
    <>
      {/* Persistent Remote Audio & Mobile Dual-Camera PiP Compositor */}
      <audio ref={remoteAudioRef} autoPlay playsInline muted={isSpeakerMuted} className="hidden" />
      <canvas ref={pipCanvasRef} width={360} height={480} className="hidden" />
      <video
        ref={pipVideoRef}
        muted
        playsInline
        autoPlay
        className="fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none"
      />

      {!detachedMiniMode && (
        <motion.div
          key={chatId}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className={`flex-1 flex h-full ${canvasCls} relative overflow-hidden`}
        >
      {/* MAIN THREAD */}
      <div
        className="flex-1 flex flex-col h-full min-w-0 relative"
        onDragOver={(e) => {
          if (!isBotUid(partnerProfile.uid)) {
            e.preventDefault();
            setIsDraggingFile(true);
          }
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={handleDropFile}
      >
        {isDraggingFile && !isBotUid(partnerProfile.uid) && (
          <div className="absolute inset-0 z-40 bg-sky-400/20 backdrop-blur-xs border-2 border-dashed border-sky-400 flex items-center justify-center pointer-events-none">
            <div className={`px-5 py-3 rounded-2xl border shadow-lg text-xs font-semibold ${surfaceCls}`}>
              <KonnectText text="Drop photo to send in Konnect" />
            </div>
          </div>
        )}

        {/* CHAT HEADER */}
        <header
          className={`px-3 md:px-5 py-2.5 md:py-3 border-b flex items-center justify-between gap-2 z-10 flex-shrink-0 ${
            isLight ? 'bg-white border-sky-200' : 'bg-[#050C18] border-sky-900/70'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onCloseChat}
              className={`min-h-[42px] min-w-[42px] md:min-h-[38px] md:min-w-[38px] px-2.5 rounded-xl transition flex items-center justify-center gap-1.5 flex-shrink-0 cursor-pointer border ${
                isLight
                  ? 'border-sky-200 bg-[#F3FAFF] text-sky-700 hover:bg-sky-100/70'
                  : 'border-sky-900/70 bg-[#0A192F] text-sky-300 hover:border-sky-400/50 hover:text-white'
              }`}
              title="Back to chats"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden md:inline text-xs font-semibold">Chats</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPartnerProfileDrawer((prev) => !prev)}
              className="flex items-center gap-2.5 md:gap-3 text-left min-w-0 group cursor-pointer"
            >
              <div className="relative flex-shrink-0">
                <SecureAvatar
                  src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                  alt={partnerProfile.displayName}
                  className={`w-10 h-10 rounded-full object-cover border ${
                    isLight ? 'border-sky-200' : 'border-sky-900/70'
                  }`}
                />
                {!partnerProfile.isGroup && (
                  <span
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 ${
                      isLight ? 'border-white' : 'border-[#050C18]'
                    } ${
                      partnerProfile.status === 'online' && !partnerProfile.stealthMode
                        ? 'bg-sky-400'
                        : 'bg-slate-400'
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4
                    className={`font-display font-semibold text-sm truncate ${
                      isLight
                        ? 'text-slate-900 group-hover:text-sky-600'
                        : 'text-slate-100 group-hover:text-sky-400'
                    }`}
                  >
                    <KonnectText text={partnerProfile.displayName} />
                  </h4>
                  {(partnerProfile.uid === 'orion-ai' || isOfficialChannelUid(partnerProfile.uid)) && (
                    <VerifiedBadge className="w-3.5 h-3.5" />
                  )}
                </div>
                <p className={`text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {partnerProfile.isGroup
                    ? `${currentGroupData?.participants?.length || 0} members`
                    : partnerProfile.status === 'online' && !partnerProfile.stealthMode
                      ? partnerProfile.customStatus
                        ? `Online · ${partnerProfile.customStatus}`
                        : 'Online'
                      : <KonnectText text={partnerProfile.customStatus || partnerProfile.bio || 'Offline'} />}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => {
                setShowSearch(!showSearch);
                if (showSearch) setSearchText('');
              }}
              title="Search messages"
              className={`${iconBtnCls(showSearch)} hidden sm:inline-flex`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                if (showMediaGrid && mediaDrawerTab === 'starred') {
                  setShowMediaGrid(false);
                } else {
                  setMediaDrawerTab('starred');
                  setShowMediaGrid(true);
                  setShowPartnerProfileDrawer(false);
                }
              }}
              title="Starred messages"
              className={`${iconBtnCls(showMediaGrid && mediaDrawerTab === 'starred')} hidden sm:inline-flex`}
            >
              <Star className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                if (showMediaGrid && mediaDrawerTab === 'media') {
                  setShowMediaGrid(false);
                } else {
                  setMediaDrawerTab('media');
                  setShowMediaGrid(true);
                  setShowPartnerProfileDrawer(false);
                }
              }}
              title="Shared media"
              className={`${iconBtnCls(showMediaGrid && mediaDrawerTab === 'media')} hidden sm:inline-flex`}
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            {!partnerProfile.isGroup && !isBotUid(partnerProfile.uid) && !isSavedVault && (
              <>
                <button
                  onClick={() => startCall('voice')}
                  title="Voice call"
                  className={iconBtnCls(false)}
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  onClick={() => startCall('video')}
                  title="Video call"
                  className={iconBtnCls(false)}
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              onClick={() => {
                setShowPartnerProfileDrawer(!showPartnerProfileDrawer);
                setShowMediaGrid(false);
              }}
              title="Details"
              className={iconBtnCls(showPartnerProfileDrawer)}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* DISAPPEARING MESSAGES NOTICE */}
        {disappearAfterHours > 0 && !isSavedVault && !isBotUid(partnerProfile.uid) && (
          <div
            className={`px-3 md:px-5 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] flex-shrink-0 ${
              isLight ? 'bg-sky-50/75 border-sky-200 text-sky-700' : 'bg-[#0A192F]/80 border-sky-900/70 text-sky-300'
            }`}
          >
            <span className="flex items-center gap-1.5 font-medium truncate">
              <Timer className="w-3.5 h-3.5 flex-shrink-0" />
              <span>
                Disappearing messages active · Auto-hides after{' '}
                {disappearAfterHours === 24 ? '24 hours' : '7 days'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowPartnerProfileDrawer(true)}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Manage
            </button>
          </div>
        )}

        {/* PINNED MESSAGE BANNER */}
        {pinnedMessage && (
          <div
            className={`px-3 md:px-5 py-2 border-b flex items-center justify-between gap-3 z-10 flex-shrink-0 ${
              isLight
                ? 'bg-sky-50 border-sky-200 text-slate-800'
                : 'bg-[#0A192F] border-sky-900/70 text-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                document.getElementById(`msg-${pinnedMessage.id}`)?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-sky-500 dark:text-sky-400 truncate">
                  Pinned · <KonnectText text={pinnedMessage.senderName} />
                </p>
                <p className="text-xs truncate opacity-90">
                  <KonnectText text={pinnedMessage.text} />
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleUnpinBanner}
              title="Unpin message"
              className="p-1 rounded-lg text-slate-400 hover:text-sky-400 cursor-pointer flex-shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* IN-THREAD SEARCH BAR */}
        {showSearch && (
          <div
            className={`px-4 py-2.5 border-b flex flex-wrap items-center gap-2 z-10 flex-shrink-0 ${
              isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-[#050C18] border-sky-900/70'
            }`}
          >
            <div
              className={`flex-1 min-w-[180px] flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
                isLight
                  ? 'bg-white border-sky-200 focus-within:border-sky-400'
                  : 'bg-black border-sky-900/70 focus-within:border-sky-400'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search messages..."
                className={`w-full bg-transparent text-xs outline-none ${
                  isLight ? 'text-slate-900 placeholder-slate-400' : 'text-white placeholder-slate-500'
                }`}
                autoFocus
              />
              {searchText && (
                <button onClick={() => setSearchText('')} className="text-slate-400 hover:text-sky-400">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className={`flex p-0.5 rounded-lg border text-[11px] font-medium ${
                isLight ? 'bg-white border-sky-200' : 'bg-black border-sky-900/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setSearchMode('highlight')}
                className={`px-2.5 py-1 rounded-md transition ${
                  searchMode === 'highlight' ? 'bg-sky-400 text-slate-950 font-bold' : 'text-slate-500'
                }`}
              >
                Jump
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('filter')}
                className={`px-2.5 py-1 rounded-md transition ${
                  searchMode === 'filter' ? 'bg-sky-400 text-slate-950 font-bold' : 'text-slate-500'
                }`}
              >
                Filter
              </button>
            </div>

            {searchText && (
              <span className="text-[11px] font-mono tabular-nums text-slate-400 px-2">
                {matchIds.length > 0
                  ? searchMode === 'highlight'
                    ? `${activeSearchIndex + 1}/${matchIds.length}`
                    : `${matchIds.length} found`
                  : '0 matches'}
              </span>
            )}

            {searchMode === 'highlight' && matchIds.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={handlePrevSearchMatch}
                  className={`p-1.5 rounded-lg border ${
                    isLight ? 'bg-white border-sky-200 text-slate-600' : 'bg-black border-sky-900/70 text-slate-300'
                  }`}
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleNextSearchMatch}
                  className={`p-1.5 rounded-lg border ${
                    isLight ? 'bg-white border-sky-200 text-slate-600' : 'bg-black border-sky-900/70 text-slate-300'
                  }`}
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* MESSAGES AREA */}
        <div
          ref={messagesContainerRef}
          className={`flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-3 custom-scrollbar relative ${canvasCls}`}
          style={
            myProfile.customBackground
              ? {
                  backgroundImage: `url(${myProfile.customBackground})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        >
          {messages
            .filter((m) => {
              if (disappearAfterHours > 0 && !isSavedVault && !isBotUid(partnerProfile.uid)) {
                const ts = m.timestamp?.toDate
                  ? m.timestamp.toDate().getTime()
                  : m.timestamp
                    ? new Date(m.timestamp).getTime()
                    : Date.now();
                if (Date.now() - ts > disappearAfterHours * 3600 * 1000) return false;
              }
              if (!searchText || searchMode === 'highlight') return true;
              return (m.text || '').toLowerCase().includes(searchText.toLowerCase());
            })
            .map((msg, index, arr) => {
              const isMe = msg.senderId === myProfile.uid;
              const msgDate = msg.timestamp
                ? msg.timestamp.toDate
                  ? msg.timestamp.toDate()
                  : new Date(msg.timestamp)
                : new Date();
              const prevMsg = index > 0 ? arr[index - 1] : null;
              const prevMsgDate = prevMsg?.timestamp
                ? prevMsg.timestamp.toDate
                  ? prevMsg.timestamp.toDate()
                  : new Date(prevMsg.timestamp)
                : null;
              const showSeparator = !prevMsgDate || !isSameDay(msgDate, prevMsgDate);
              const msgTime = msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              const showBlueTicks = msg.read && partnerProfile.readReceipts !== false;
              const isFocusedMatch =
                searchText && searchMode === 'highlight' && msg.id === matchIds[activeSearchIndex];
              const isStarredByMe = !!msg.starredBy?.includes(myProfile.uid);
              const isPinnedMsg = pinnedMessage?.id === msg.id;

              const bubbleClass = isMe
                ? `bg-sky-400 text-slate-950 rounded-2xl rounded-br-sm shadow-sm ${
                    isFocusedMatch ? 'ring-2 ring-amber-400' : ''
                  }`
                : isLight
                  ? `bg-white border border-sky-200 text-slate-900 rounded-2xl rounded-bl-sm shadow-sm ${
                      isFocusedMatch ? 'ring-2 ring-sky-400' : ''
                    }`
                  : `bg-[#050C18] border border-sky-900/70 text-slate-100 rounded-2xl rounded-bl-sm ${
                      isFocusedMatch ? 'ring-2 ring-sky-400' : ''
                    }`;

              return (
                <React.Fragment key={msg.id}>
                  {showSeparator && (
                    <div className="flex items-center justify-center my-4 select-none">
                      <span
                        className={`text-[11px] font-medium px-3 py-1 rounded-full border ${
                          isLight
                            ? 'bg-white border-sky-200 text-sky-700'
                            : 'bg-[#050C18] border-sky-900/70 text-sky-300'
                        }`}
                      >
                        {getDaySeparator(msgDate)}
                      </span>
                    </div>
                  )}

                  <div id={`msg-${msg.id}`} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group relative`}>
                    <div
                      className={`max-w-[78%] sm:max-w-[65%] px-3.5 py-2.5 relative ${bubbleClass}`}
                      onTouchStart={() => handleTouchStart(msg.id)}
                      onTouchEnd={() => handleTouchEnd(msg.id)}
                      onTouchCancel={() => handleTouchEnd(msg.id)}
                    >
                      {!isMe && partnerProfile.isGroup && (
                        <span className="text-[11px] font-semibold text-sky-400 mb-1 block">
                          <KonnectText text={msg.senderName || profilesMap[msg.senderId]?.displayName || 'Member'} />
                        </span>
                      )}

                      {msg.replyTo && (
                        <button
                          type="button"
                          onClick={() => {
                            document.getElementById(`msg-${msg.replyTo?.id}`)?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            });
                          }}
                          className={`w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg text-[11px] transition cursor-pointer ${
                            isMe
                              ? 'bg-slate-950/10 hover:bg-slate-950/15 text-slate-950'
                              : isLight
                                ? 'bg-[#F3FAFF] hover:bg-sky-100/70 text-slate-700'
                                : 'bg-[#0A192F] hover:bg-sky-950/80 text-slate-300'
                          }`}
                        >
                          <p className="font-semibold truncate">
                            <KonnectText text={msg.replyTo.senderName} onBlueBubble={isMe} />
                          </p>
                          <p className="opacity-80 truncate">
                            <KonnectText text={msg.replyTo.text} onBlueBubble={isMe} />
                          </p>
                        </button>
                      )}

                      {msg.poll ? (
                        <div className="min-w-[220px] sm:min-w-[260px] space-y-2.5 py-0.5">
                          <div className="flex items-start gap-2">
                            <BarChart3 className={`w-4 h-4 mt-0.5 flex-shrink-0 ${isMe ? 'text-slate-950' : 'text-sky-400'}`} />
                            <p className="text-[13px] font-bold leading-snug">
                              <KonnectText text={msg.poll.question} onBlueBubble={isMe} />
                            </p>
                          </div>
                          {(() => {
                            const totalVotes = msg.poll.options.reduce(
                              (sum, opt) => sum + (opt.votes?.length || 0),
                              0
                            );
                            return (
                              <div className="space-y-1.5">
                                {msg.poll.options.map((opt) => {
                                  const voteCount = opt.votes?.length || 0;
                                  const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
                                  const votedByMe = opt.votes?.includes(myProfile.uid);
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleVotePoll(msg, opt.id)}
                                      className={`relative w-full text-left px-3 py-2 rounded-xl border overflow-hidden transition cursor-pointer ${
                                        isMe
                                          ? votedByMe
                                            ? 'border-slate-950/50 bg-slate-950/15'
                                            : 'border-slate-950/20 bg-white/30 hover:bg-white/45'
                                          : votedByMe
                                            ? 'border-sky-400 bg-sky-400/15'
                                            : isLight
                                              ? 'border-sky-200 bg-[#F3FAFF] hover:bg-sky-50'
                                              : 'border-sky-900/70 bg-black hover:bg-[#0A192F]'
                                      }`}
                                    >
                                      <motion.div
                                        initial={false}
                                        animate={{ width: `${pct}%` }}
                                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                                        className={`absolute inset-y-0 left-0 pointer-events-none ${
                                          isMe ? 'bg-slate-950/15' : 'bg-sky-400/20'
                                        }`}
                                      />
                                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-medium">
                                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                                          {votedByMe && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                                          <span className="truncate">
                                            <KonnectText text={opt.text} onBlueBubble={isMe} />
                                          </span>
                                        </span>
                                        <span className="text-[11px] font-mono tabular-nums flex-shrink-0">
                                          {pct}%
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                                <p className={`text-[10px] font-mono tabular-nums pt-0.5 ${isMe ? 'text-slate-900/75' : 'text-slate-400'}`}>
                                  {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} · Tap option to vote
                                </p>
                              </div>
                            );
                          })()}
                        </div>
                      ) : (
                        <>
                          {msg.type === 'text' && renderMessageContent(msg.text, searchText, isMe)}
                          {msg.type === 'sticker' && renderMessageContent(msg.text || 'Sticker', searchText, isMe)}
                        </>
                      )}

                      {msg.type === 'image' && msg.mediaUrl && (
                        <div
                          onClick={() => setSelectedLightboxImage(msg.mediaUrl || null)}
                          className="cursor-pointer rounded-xl overflow-hidden border border-black/10"
                        >
                          <SecureImage
                            src={msg.mediaUrl}
                            alt="Shared photo"
                            className="max-w-xs max-h-60 object-cover rounded-xl"
                          />
                        </div>
                      )}

                      {msg.type === 'voice' && (
                        <div className="flex items-center gap-3 min-w-[205px] py-0.5">
                          <button
                            onClick={() => playVoiceNote(msg.mediaUrl || '', msg.duration || 5)}
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition flex-shrink-0 ${
                              isMe ? 'bg-slate-950/15 text-slate-950 hover:bg-slate-950/25' : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                            }`}
                          >
                            {activeVoiceNote === msg.mediaUrl && isPlayingVoice ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 ml-0.5" />
                            )}
                          </button>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-end gap-[2px] h-4">
                              {[35, 65, 90, 50, 80, 45, 95, 60, 40, 85, 55, 70, 45, 60].map((h, barIdx) => (
                                <span
                                  key={barIdx}
                                  className={`w-[3px] rounded-full transition-all ${
                                    activeVoiceNote === msg.mediaUrl && isPlayingVoice
                                      ? 'bg-current opacity-95'
                                      : 'bg-current opacity-45'
                                  }`}
                                  style={{ height: `${h}%` }}
                                />
                              ))}
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums opacity-85">
                              <span>{msg.duration || 0}s</span>
                              {activeVoiceNote === msg.mediaUrl && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPlaybackSpeed(playbackSpeed === 1 ? 1.5 : playbackSpeed === 1.5 ? 2 : 1);
                                  }}
                                  className="px-1.5 py-0.2 rounded bg-black/20 cursor-pointer"
                                >
                                  {playbackSpeed}x
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {msg.type === 'call_log' && (
                        <div className="flex items-center gap-2 text-xs font-medium opacity-90">
                          <Phone className="w-3.5 h-3.5" />
                          <span>
                            <KonnectText text={msg.text} onBlueBubble={isMe} />
                          </span>
                        </div>
                      )}

                      <div
                        className={`flex items-center justify-end gap-1 text-[10px] font-mono tabular-nums mt-1 ${
                          isMe ? 'text-slate-900/75' : 'text-slate-400'
                        }`}
                      >
                        {isStarredByMe && <Star className="w-3 h-3 fill-amber-400 text-amber-500" />}
                        {isPinnedMsg && <Pin className="w-3 h-3" />}
                        {msg.edited && <span className="font-sans opacity-80">edited ·</span>}
                        <span>{msgTime}</span>
                        {isMe && (
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${showBlueTicks ? 'text-sky-900' : 'opacity-50'}`}
                          />
                        )}
                      </div>

                      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                        <div className={`flex flex-wrap gap-1 mt-1.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                          {Object.entries(
                            Object.entries(msg.reactions).reduce((acc: Record<string, string[]>, [uid, emoji]) => {
                              const e = String(emoji);
                              if (!acc[e]) acc[e] = [];
                              acc[e].push(uid);
                              return acc;
                            }, {})
                          ).map(([rEmoji, uids]) => {
                            const reactedByMe = uids.includes(myProfile.uid);
                            return (
                              <button
                                key={rEmoji}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddReaction(msg.id, rEmoji);
                                }}
                                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] border transition ${
                                  reactedByMe
                                    ? 'bg-sky-400/20 border-sky-400/50 text-sky-700 dark:text-sky-300'
                                    : isLight
                                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-700'
                                      : 'bg-black border-sky-900/70 text-slate-300'
                                }`}
                              >
                                <span>{rEmoji}</span>
                                {uids.length > 1 && <span className="font-mono text-[10px]">{uids.length}</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {!isOfficialChannelUid(partnerProfile.uid) && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute -top-7 ${isMe ? 'right-0' : 'left-0'} flex items-center gap-0.5 rounded-full p-1 border shadow-lg transition-all z-30 ${
                          isLight ? 'bg-white border-sky-200' : 'bg-[#050C18] border-sky-900/70'
                        } ${
                          activeReactionPickerId === msg.id
                            ? 'opacity-100 scale-100 pointer-events-auto'
                            : 'opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 group-hover:pointer-events-auto'
                        }`}
                      >
                        {!isBotUid(partnerProfile.uid) &&
                          quickReactions.map((emoji) => (
                            <button
                              key={emoji}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddReaction(msg.id, emoji);
                                setActiveReactionPickerId(null);
                              }}
                              className="text-xs hover:scale-125 transition px-1 cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}

                        {!isBotUid(partnerProfile.uid) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMessage(null);
                              setReplyTarget({
                                id: msg.id,
                                senderName: isMe ? myProfile.displayName : msg.senderName || partnerProfile.displayName,
                                text: msg.type === 'image' ? 'Photo' : msg.text,
                                type: msg.type,
                              });
                              setActiveReactionPickerId(null);
                            }}
                            className="p-1 text-slate-400 hover:text-sky-400 transition cursor-pointer"
                            title="Reply"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            handleToggleStarMessage(msg);
                            setActiveReactionPickerId(null);
                          }}
                          className={`p-1 transition cursor-pointer ${
                            isStarredByMe ? 'text-amber-400' : 'text-slate-400 hover:text-amber-400'
                          }`}
                          title={isStarredByMe ? 'Unstar message' : 'Star message'}
                        >
                          <Star className={`w-3.5 h-3.5 ${isStarredByMe ? 'fill-amber-400' : ''}`} />
                        </button>

                        {!isSavedVault && msg.type !== 'call_log' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSaveToVault(msg);
                              setActiveReactionPickerId(null);
                            }}
                            className="p-1 text-slate-400 hover:text-sky-400 transition cursor-pointer"
                            title="Save to Cloud Vault"
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {!isBotUid(partnerProfile.uid) && (
                          <button
                            type="button"
                            onClick={() => {
                              handleTogglePinMessage(msg);
                              setActiveReactionPickerId(null);
                            }}
                            className={`p-1 transition cursor-pointer ${
                              isPinnedMsg ? 'text-sky-400' : 'text-slate-400 hover:text-sky-400'
                            }`}
                            title={isPinnedMsg ? 'Unpin message' : 'Pin message'}
                          >
                            {isPinnedMsg ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          </button>
                        )}

                        {msg.type === 'text' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleCopyMessage(msg.id, msg.text);
                              setActiveReactionPickerId(null);
                            }}
                            className="p-1 text-slate-400 hover:text-emerald-500 transition cursor-pointer"
                            title="Copy text"
                          >
                            {copiedMsgId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        )}

                        {isMe && msg.type === 'text' && !isBotUid(partnerProfile.uid) && !msg.poll && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTarget(null);
                              setEditingMessage({ id: msg.id, text: msg.text });
                              setInputText(msg.text);
                              setActiveReactionPickerId(null);
                            }}
                            className="p-1 text-slate-400 hover:text-amber-500 transition cursor-pointer"
                            title="Edit message"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {isMe && (
                          <button
                            type="button"
                            onClick={() => {
                              handleDeleteMessage(msg);
                              setActiveReactionPickerId(null);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                            title="Delete message"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}

          {Object.entries(typingUsers)
            .filter(([uid, typing]) => typing && uid !== myProfile.uid)
            .map(([uid]) => profilesMap[uid]?.displayName || 'Someone')
            .slice(0, 1)
            .map((name) => (
              <div
                key={name}
                className={`text-xs px-3 py-2 rounded-xl border w-fit ${
                  isLight ? 'bg-white border-sky-200 text-slate-500' : 'bg-[#050C18] border-sky-900/70 text-slate-400'
                }`}
              >
                <KonnectText text={`${name} is typing...`} />
              </div>
            ))}

          {orionTyping && (
            <div
              className={`text-xs px-3.5 py-2 rounded-xl border w-fit ${
                isLight ? 'bg-white border-sky-200 text-slate-600' : 'bg-[#050C18] border-sky-900/70 text-slate-300'
              }`}
            >
              Neurox AI is thinking...
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* EMOJI PICKER POPOVER */}
        {showEmojis && (
          <div
            className={`absolute bottom-20 left-4 right-4 max-w-md rounded-2xl p-4 border shadow-2xl z-30 flex flex-col max-h-72 ${surfaceCls}`}
          >
            <div className="flex justify-between items-center mb-2.5">
              <span className="text-xs font-semibold">Emojis</span>
              <button
                onClick={() => {
                  setShowEmojis(false);
                  setEmojiSearch('');
                }}
                className="text-slate-400 hover:text-sky-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              placeholder="Search emojis..."
              value={emojiSearch}
              onChange={(e) => setEmojiSearch(e.target.value)}
              className={`w-full px-3 py-1.5 mb-2.5 rounded-xl border text-xs outline-none ${
                isLight ? 'bg-[#F3FAFF] border-sky-200 text-slate-900' : 'bg-black border-sky-900/70 text-white'
              }`}
            />
            <div className="grid grid-cols-8 gap-1.5 overflow-y-auto custom-scrollbar">
              {EMOJI_LIST.filter(
                (emoji) => !emojiSearch || emoji.name.includes(emojiSearch.toLowerCase())
              ).map((e, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setInputText((prev) => prev + e.emoji);
                    setShowEmojis(false);
                    setEmojiSearch('');
                  }}
                  className="p-1.5 rounded-lg hover:bg-sky-400/15 text-lg flex items-center justify-center transition"
                  title={e.name}
                >
                  {e.emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* VAULT SAVE CONFIRMATION */}
        {vaultNotice && (
          <div className="px-4 py-2 bg-sky-400/15 border-t border-sky-400/25 text-sky-500 dark:text-sky-300 text-xs font-medium flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5" />
              <span>{vaultNotice}</span>
            </span>
            <button onClick={() => setVaultNotice('')} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ACTION ERROR BANNER */}
        {actionError && (
          <div className="px-4 py-2 bg-rose-500/10 border-t border-rose-500/20 text-rose-500 text-xs flex items-center justify-between">
            <span>{actionError}</span>
            <button onClick={() => setActionError('')}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* MESSAGE COMPOSER */}
        <div
          className={`px-3 sm:px-4 py-3 pb-safe border-t flex flex-col gap-2 z-10 flex-shrink-0 relative ${
            isLight ? 'bg-white border-sky-200' : 'bg-[#050C18] border-sky-900/70'
          }`}
        >
          {partnerProfile.uid === 'orion-ai' && (
            <div className="space-y-2 pb-1">
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`inline-flex p-0.5 rounded-lg border text-[11px] font-medium ${
                    isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAiMode('AI');
                      localStorage.setItem(`konnect_ai_mode_${myProfile.uid}`, 'AI');
                    }}
                    className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                      aiMode === 'AI' ? 'bg-sky-400 text-slate-950 font-bold' : 'text-slate-500'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" /> Neurox AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiMode('WIKI');
                      localStorage.setItem(`konnect_ai_mode_${myProfile.uid}`, 'WIKI');
                    }}
                    className={`px-2.5 py-1 rounded-md flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                      aiMode === 'WIKI' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    <Search className="w-3 h-3" /> Wikipedia
                  </button>
                </div>
                <span className="text-[11px] text-slate-400 truncate">Built-in Assistant</span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                {[
                  'Weather in London',
                  'Define resilience',
                  '15% of 240',
                  'Draft a quick hello message',
                  'What can Konnect do?',
                ].map((quickPrompt) => (
                  <button
                    key={quickPrompt}
                    type="button"
                    onClick={() => handleSendMessage(undefined, quickPrompt)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                      isLight
                        ? 'bg-[#F3FAFF] hover:bg-sky-50 border-sky-200 text-slate-700'
                        : 'bg-black hover:bg-[#0A192F] border-sky-900/70 text-slate-300'
                    }`}
                  >
                    <KonnectText text={quickPrompt} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {(replyTarget || editingMessage) && (
            <div
              className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                isLight ? 'bg-[#F3FAFF] border-sky-200 text-slate-700' : 'bg-black border-sky-900/70 text-slate-200'
              }`}
            >
              <div className="min-w-0">
                <p className="font-semibold text-sky-400 flex items-center gap-1.5">
                  {editingMessage ? (
                    <>
                      <Pencil className="w-3 h-3" /> Editing message
                    </>
                  ) : (
                    <>
                      <Reply className="w-3 h-3" /> Replying to <KonnectText text={replyTarget?.senderName || ''} />
                    </>
                  )}
                </p>
                <p className="text-[11px] opacity-80 truncate">
                  <KonnectText text={editingMessage ? editingMessage.text : replyTarget?.text || ''} />
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReplyTarget(null);
                  setEditingMessage(null);
                  if (editingMessage) setInputText('');
                }}
                className="p-1 text-slate-400 hover:text-sky-400 cursor-pointer"
                title="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isOfficialChannelUid(partnerProfile.uid) ? (
            <div
              className={`py-2.5 px-4 rounded-xl border text-center text-xs ${
                isLight ? 'bg-[#F3FAFF] border-sky-200 text-slate-500' : 'bg-black border-sky-900/70 text-slate-400'
              }`}
            >
              Official Oxa Studios broadcast channel (read-only).
            </div>
          ) : (
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageAttachment}
                className="hidden"
              />

              {!isBotUid(partnerProfile.uid) && (
                <>
                  {/* Mobile compact + menu for Photo & Poll */}
                  <div className="relative sm:hidden">
                    <button
                      type="button"
                      onClick={() => setShowMobileAttachMenu((v) => !v)}
                      title="Attach photo or poll"
                      className={`min-h-[42px] min-w-[42px] p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-center ${
                        showMobileAttachMenu
                          ? 'bg-sky-400 border-sky-400 text-slate-950'
                          : isLight
                            ? 'bg-[#F3FAFF] border-sky-200 text-slate-600'
                            : 'bg-black border-sky-900/70 text-slate-300'
                      }`}
                    >
                      <Plus className={`w-4 h-4 transition-transform ${showMobileAttachMenu ? 'rotate-45' : ''}`} />
                    </button>

                    {showMobileAttachMenu && (
                      <div
                        className={`absolute bottom-14 left-0 z-30 rounded-2xl border p-1.5 shadow-xl flex flex-col gap-1 min-w-[145px] ${surfaceCls}`}
                      >
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => {
                            setShowMobileAttachMenu(false);
                            imageInputRef.current?.click();
                          }}
                          className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                            isLight ? 'hover:bg-sky-50 text-slate-800' : 'hover:bg-[#0A192F] text-slate-100'
                          }`}
                        >
                          <Paperclip className="w-4 h-4 text-sky-400" />
                          <span>Send Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowMobileAttachMenu(false);
                            setShowPollModal(true);
                          }}
                          className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                            isLight ? 'hover:bg-sky-50 text-slate-800' : 'hover:bg-[#0A192F] text-slate-100'
                          }`}
                        >
                          <BarChart3 className="w-4 h-4 text-sky-400" />
                          <span>Create Poll</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Desktop inline Photo & Poll buttons */}
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => imageInputRef.current?.click()}
                    title="Send photo (or drag & paste)"
                    className={`hidden sm:inline-flex p-2.5 rounded-xl border transition cursor-pointer ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-500 hover:text-sky-700'
                        : 'bg-black border-sky-900/70 text-slate-400 hover:text-sky-300'
                    }`}
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPollModal(true)}
                    title="Create live poll"
                    className={`hidden sm:inline-flex p-2.5 rounded-xl border transition cursor-pointer ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-500 hover:text-sky-700'
                        : 'bg-black border-sky-900/70 text-slate-400 hover:text-sky-300'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" />
                  </button>
                </>
              )}

              <div className="relative flex-1 flex items-center min-w-0">
                <button
                  type="button"
                  onClick={() => setShowEmojis(!showEmojis)}
                  className={`absolute left-3 transition z-10 cursor-pointer ${
                    showEmojis ? 'text-sky-400' : 'text-slate-400 hover:text-sky-400'
                  }`}
                  title="Emojis"
                >
                  <Smile className="w-4 h-4" />
                </button>

                {isRecording ? (
                  <div
                    className={`w-full pl-10 pr-3 py-2.5 rounded-xl text-xs flex items-center justify-between font-mono border ${
                      isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-rose-950/20 border-rose-900/50 text-rose-400'
                    }`}
                  >
                    <span className="tabular-nums">Recording voice note: {recordDuration}s</span>
                    <button
                      type="button"
                      onClick={() => stopRecording(true)}
                      className="text-[11px] font-sans font-semibold underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <KonnectChatInput
                    value={inputText}
                    onChange={handleTypingText}
                    onSubmit={() => handleSendMessage()}
                    onPasteImage={!isBotUid(partnerProfile.uid) ? processAndSendImageFile : undefined}
                    placeholder={
                      isPartnerTyping ? `${partnerProfile.displayName} is typing...` : 'Write a message...'
                    }
                    placeholderClassName={isLight ? 'text-slate-400' : 'text-slate-500'}
                    className={`w-full pl-10 pr-3 py-2.5 rounded-xl text-[13px] border outline-none transition ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-900 focus:border-sky-400'
                        : 'bg-black border-sky-900/70 text-white focus:border-sky-400'
                    }`}
                  />
                )}
              </div>

              {inputText.trim().length === 0 && !isBotUid(partnerProfile.uid) ? (
                <button
                  type="button"
                  onClick={() => (isRecording ? stopRecording(false) : startRecording())}
                  className={`p-2.5 rounded-xl border transition cursor-pointer ${
                    isRecording
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-500 hover:text-sky-600'
                        : 'bg-black border-sky-900/70 text-slate-400 hover:text-sky-400'
                  }`}
                  title={isRecording ? 'Send voice note' : 'Record voice note'}
                >
                  <Mic className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  className="p-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl transition active:scale-95 cursor-pointer"
                  title={editingMessage ? 'Save edit' : 'Send'}
                >
                  {editingMessage ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                </button>
              )}
            </form>
          )}
        </div>

        {/* NATIVE KONNECT WEBRTC CALL UI */}
        <AnimatePresence>
          {callSession && !isCallMinimized && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={
                callSession.type === 'video'
                  ? isCallFullScreen
                    ? 'fixed inset-0 z-50 bg-black w-screen h-[100dvh] overflow-hidden flex flex-col select-none'
                    : 'fixed inset-0 z-50 bg-black flex items-center justify-center sm:bg-black/85 sm:backdrop-blur-md sm:p-6 select-none'
                  : 'fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none'
              }
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className={
                  callSession.type === 'voice'
                    ? `w-full max-w-md rounded-3xl border p-7 sm:p-8 shadow-2xl flex flex-col items-center text-center gap-6 ${surfaceCls}`
                    : isCallFullScreen
                      ? 'w-full h-full relative flex flex-col bg-black'
                      : 'w-full h-[100dvh] rounded-none border-0 p-3 pb-safe bg-black sm:max-w-5xl sm:h-[86vh] sm:bg-[#050C18] sm:border sm:border-sky-900/70 sm:rounded-3xl sm:p-5 shadow-2xl flex flex-col justify-between relative overflow-hidden'
                }
              >
                {/* TOP HEADER */}
                {callSession.type === 'voice' ? (
                  <>
                    <div className="w-full flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AppLogo variant="wordmark" className="h-4 w-auto" />
                        <span className="text-xs font-display font-semibold tracking-tight">
                          Voice
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onToggleMinimizeCall && (
                          <button
                            type="button"
                            onClick={() => onToggleMinimizeCall(true)}
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              isLight
                                ? 'border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100'
                                : 'border-sky-900/70 bg-[#0A192F] text-sky-400 hover:border-sky-400/50'
                            }`}
                            title="Minimize call"
                          >
                            <Minimize2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {callSession.status === 'connected' && (
                          <button
                            type="button"
                            onClick={() => setCallSessionNonce((prev) => prev + 1)}
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              isLight
                                ? 'border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100'
                                : 'border-sky-900/70 bg-[#0A192F] text-sky-400 hover:border-sky-400/50'
                            }`}
                            title="Reconnect audio"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="relative inline-flex items-center justify-center">
                        <motion.div
                          animate={
                            callSession.status === 'connected'
                              ? { scale: [1, 1.12, 1], opacity: [0.45, 0.15, 0.45] }
                              : { scale: [1, 1.08, 1], opacity: [0.35, 0.1, 0.35] }
                          }
                          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                          className="absolute inset-0 rounded-full bg-sky-400/35 blur-md"
                        />
                        <SecureAvatar
                          src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                          alt={partnerProfile.displayName}
                          className="relative w-24 h-24 rounded-full object-cover mx-auto border-2 border-sky-400"
                        />
                      </div>

                      <div>
                        <h3 className="font-display text-xl font-bold">
                          <KonnectText text={partnerProfile.displayName} />
                        </h3>
                        <p
                          className={`text-xs mt-1 font-mono tabular-nums ${
                            callSession.status === 'connected'
                              ? 'text-sky-400 font-semibold'
                              : isLight
                                ? 'text-slate-500'
                                : 'text-slate-400'
                          }`}
                        >
                          {callSession.status === 'ringing'
                            ? callSession.callerId === myProfile.uid
                              ? 'Calling...'
                              : 'Incoming voice call...'
                            : callEngineState === 'connecting'
                              ? 'Connecting audio...'
                              : callEngineState === 'reconnecting'
                                ? 'Reconnecting audio...'
                                : `Connected · ${formattedTimer}`}
                        </p>
                        {callEngineNotice && (
                          <p className="text-[11px] text-amber-500 mt-2">{callEngineNotice}</p>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div
                    className={
                      isCallFullScreen
                        ? 'absolute top-4 left-4 right-4 z-40 flex items-center justify-between pointer-events-none'
                        : 'flex items-center justify-between gap-2 pb-2.5 sm:pb-3 flex-shrink-0 relative z-30'
                    }
                  >
                    <div className="flex items-center gap-2 bg-[#050C18]/90 backdrop-blur-md border border-sky-900/70 px-2.5 py-1.5 rounded-xl pointer-events-auto min-w-0">
                      <AppLogo variant="mark" className="w-5 h-5 flex-shrink-0" />
                      <SecureAvatar
                        src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                        alt={partnerProfile.displayName}
                        className="w-7 h-7 rounded-full object-cover border border-sky-400/60 flex-shrink-0"
                      />
                      <div className="text-left min-w-0">
                        <p className="text-xs font-semibold text-white leading-tight truncate">
                          <KonnectText text={partnerProfile.displayName} />
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-sky-400">
                          {callSession.status === 'ringing'
                            ? 'Ringing...'
                            : callEngineState !== 'joined'
                              ? 'Connecting...'
                              : `Connected · ${formattedTimer}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pointer-events-auto flex-shrink-0">
                      {callSession.status === 'connected' && (
                        <>
                          {/* Mobile PiP Button */}
                          {isMobileDevice() && (
                            <button
                              type="button"
                              onClick={enterMobilePiP}
                              className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1 transition cursor-pointer ${
                                isPipActive
                                  ? 'bg-sky-400 border-sky-400 text-slate-950 font-bold'
                                  : 'bg-[#050C18]/90 hover:bg-[#0A192F] border-sky-900/70 text-sky-300'
                              }`}
                              title="Floating PiP camera window"
                            >
                              <PictureInPicture2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* In-app Mini Window toggle */}
                          {onToggleMinimizeCall && (
                            <button
                              type="button"
                              onClick={() => onToggleMinimizeCall(true)}
                              className="min-h-[38px] p-2 rounded-xl bg-[#050C18]/90 hover:bg-[#0A192F] border border-sky-900/70 text-slate-200 transition cursor-pointer"
                              title="Minimize to floating window"
                            >
                              <Minimize2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Mobile Flip Camera */}
                          <button
                            type="button"
                            onClick={flipMobileCamera}
                            className="sm:hidden min-h-[38px] p-2 rounded-xl bg-[#050C18]/90 hover:bg-[#0A192F] border border-sky-900/70 text-slate-200 transition cursor-pointer"
                            title="Switch camera"
                          >
                            <SwitchCamera className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setCallSessionNonce((prev) => prev + 1)}
                            className="min-h-[38px] p-2 rounded-xl bg-[#050C18]/90 hover:bg-[#0A192F] border border-sky-900/70 text-slate-300 transition cursor-pointer"
                            title="Reconnect video"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsCallFullScreen((prev) => !prev)}
                            className="hidden sm:flex px-3 py-2 rounded-xl bg-[#050C18]/90 hover:bg-[#0A192F] border border-sky-900/70 text-white text-xs font-medium items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {isCallFullScreen ? (
                              <>
                                <Minimize2 className="w-4 h-4" />
                                <span>Exit Fullscreen</span>
                              </>
                            ) : (
                              <>
                                <Maximize2 className="w-4 h-4" />
                                <span>Fullscreen</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* NATIVE KONNECT WEBRTC MEDIA STAGE */}
                {callSession.status === 'connected' ? (
                  <div
                    className={
                      callSession.type === 'voice'
                        ? 'fixed -left-[9999px] top-0 w-px h-px opacity-0 pointer-events-none overflow-hidden'
                        : 'relative flex-1 rounded-2xl overflow-hidden bg-[#050C18] border border-sky-900/70 min-h-[260px]'
                    }
                  >
                    {/* Remote Participant Video Feed */}
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      className={`w-full h-full object-cover ${hasRemoteVideo ? 'block' : 'hidden'}`}
                    />

                    {/* Partner Avatar Backdrop while waiting for remote video */}
                    {!hasRemoteVideo && (
                      <div className="absolute inset-0 bg-[#04070E] flex flex-col items-center justify-center gap-4 p-6 text-center">
                        <div className="relative inline-flex items-center justify-center">
                          <motion.div
                            animate={{ scale: [1, 1.14, 1], opacity: [0.45, 0.15, 0.45] }}
                            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                            className="absolute inset-0 rounded-full bg-sky-400/35 blur-md"
                          />
                          <SecureAvatar
                            src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                            alt={partnerProfile.displayName}
                            className="relative w-24 h-24 rounded-full object-cover border-2 border-sky-400"
                          />
                        </div>
                        <div>
                          <h4 className="font-display font-bold text-base text-white">
                            <KonnectText text={partnerProfile.displayName} />
                          </h4>
                          <p className="text-xs text-sky-400 mt-1">
                            {callEngineState === 'reconnecting'
                              ? 'Reconnecting encrypted video line...'
                              : remoteParticipantJoined
                                ? 'Connected — Audio live'
                                : <KonnectText text={`Waiting for ${partnerProfile.displayName.split(' ')[0]}...`} />}
                          </p>
                          {callEngineNotice && (
                            <p className="text-[11px] text-amber-400 mt-2 max-w-xs mx-auto">
                              {callEngineNotice}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Local Self-View Overlay Window */}
                    {callSession.type === 'video' && (
                      <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 w-24 h-32 sm:w-36 sm:h-48 rounded-2xl overflow-hidden bg-black border-2 border-sky-400/80 shadow-2xl">
                        {!isVideoMuted ? (
                          <video
                            ref={localVideoRef}
                            autoPlay
                            muted
                            playsInline
                            className={`w-full h-full object-cover ${cameraFacing === 'user' ? '-scale-x-100' : ''}`}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-[#0A192F] text-slate-400 gap-1">
                            <VideoOff className="w-5 h-5 text-rose-400" />
                            <span className="text-[10px]">Camera off</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Subtle Status Chip */}
                    {callSession.type === 'video' && callEngineNotice && hasRemoteVideo && (
                      <div className="absolute top-3 left-3 z-20 px-3 py-1.5 rounded-xl bg-black/80 backdrop-blur-md border border-sky-900/70 flex items-center gap-2 pointer-events-none">
                        <AppLogo variant="mark" className="w-4 h-4" />
                        <span className="text-[11px] font-medium text-amber-300">{callEngineNotice}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  callSession.type === 'video' && (
                    <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
                      <div className="relative inline-flex items-center justify-center">
                        <motion.div
                          animate={{ scale: [1, 1.14, 1], opacity: [0.45, 0.15, 0.45] }}
                          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                          className="absolute inset-0 rounded-full bg-sky-400/35 blur-md"
                        />
                        <SecureAvatar
                          src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                          alt={partnerProfile.displayName}
                          className="relative w-24 h-24 rounded-full object-cover border-2 border-sky-400"
                        />
                      </div>
                      <div>
                        <h3 className="text-lg font-display font-bold text-white">
                          <KonnectText text={partnerProfile.displayName} />
                        </h3>
                        <p className="text-xs text-sky-400 mt-1">
                          {callSession.callerId === myProfile.uid
                            ? 'Calling video line...'
                            : 'Incoming video call...'}
                        </p>
                      </div>
                    </div>
                  )
                )}

                {/* NATIVE KONNECT CALL CONTROLS */}
                {callSession.type === 'voice' ? (
                  <div className="w-full flex flex-col items-center gap-4">
                    {callSession.status === 'ringing' ? (
                      callSession.callerId === myProfile.uid ? (
                        <button
                          type="button"
                          onClick={endCall}
                          className="px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-sm font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow-lg shadow-rose-600/25"
                        >
                          <PhoneOff className="w-4 h-4" /> Cancel Call
                        </button>
                      ) : (
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={endCall}
                            className="px-5 py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-sm font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                          >
                            <PhoneOff className="w-4 h-4" /> Decline
                          </button>
                          <button
                            type="button"
                            onClick={acceptCall}
                            className="px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full text-sm font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-600/25"
                          >
                            <Phone className="w-4 h-4" /> Answer
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={toggleCallMic}
                          className={`p-3.5 rounded-full border transition cursor-pointer ${
                            isMicMuted
                              ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                              : isLight
                                ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-50'
                                : 'bg-[#0A192F] border-sky-900/70 text-slate-200 hover:border-sky-400/50'
                          }`}
                          title={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                        >
                          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                        </button>

                        <button
                          type="button"
                          onClick={toggleCallSpeaker}
                          className={`p-3.5 rounded-full border transition cursor-pointer ${
                            isSpeakerMuted
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                              : isLight
                                ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-50'
                                : 'bg-[#0A192F] border-sky-900/70 text-slate-200 hover:border-sky-400/50'
                          }`}
                          title={isSpeakerMuted ? 'Unmute speaker' : 'Mute speaker'}
                        >
                          {isSpeakerMuted ? (
                            <VolumeX className="w-5 h-5" />
                          ) : (
                            <Volume2 className="w-5 h-5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={switchToVideoCall}
                          className={`p-3.5 rounded-full border transition cursor-pointer ${
                            isLight
                              ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-50'
                              : 'bg-[#0A192F] border-sky-900/70 text-slate-200 hover:border-sky-400/50'
                          }`}
                          title="Switch to video call"
                        >
                          <Video className="w-5 h-5" />
                        </button>

                        <button
                          type="button"
                          onClick={endCall}
                          className="p-3.5 px-5 bg-rose-600 hover:bg-rose-500 text-white rounded-full font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow-lg shadow-rose-600/25"
                          title="End call"
                        >
                          <PhoneOff className="w-5 h-5" />
                          <span className="text-xs">End</span>
                        </button>
                      </div>
                    )}
                    <p className={`text-[10px] font-medium ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                      Powered by & made in SPARK™ ENGINE By Oxa Studios
                    </p>
                  </div>
                ) : (
                  <div
                    className={
                      isCallFullScreen
                        ? 'absolute bottom-5 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2'
                        : 'pt-3 flex flex-col items-center gap-2 flex-shrink-0 relative z-30'
                    }
                  >
                    {callSession.status === 'ringing' && callSession.callerId !== myProfile.uid ? (
                      <div className="flex items-center justify-center gap-4">
                        <button
                          type="button"
                          onClick={endCall}
                          className="px-6 py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                        >
                          <PhoneOff className="w-4 h-4" /> Decline
                        </button>
                        <button
                          type="button"
                          onClick={acceptCall}
                          className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-600/25"
                        >
                          <Video className="w-4 h-4" /> Accept Video
                        </button>
                      </div>
                    ) : callSession.status === 'connected' ? (
                      <div className="flex items-center justify-center gap-2 sm:gap-2.5 bg-[#050C18]/95 backdrop-blur-md border border-sky-900/70 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full shadow-2xl">
                        <button
                          type="button"
                          onClick={toggleCallMic}
                          className={`p-2.5 sm:p-3 rounded-full border transition cursor-pointer ${
                            isMicMuted
                              ? 'bg-rose-600/20 border-rose-500/40 text-rose-400'
                              : 'bg-[#0A192F] hover:bg-sky-950 border-sky-900/70 text-slate-200'
                          }`}
                          title={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                        >
                          {isMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>

                        <button
                          type="button"
                          onClick={toggleCallVideo}
                          className={`p-2.5 sm:p-3 rounded-full border transition cursor-pointer ${
                            isVideoMuted
                              ? 'bg-rose-600/20 border-rose-500/40 text-rose-400'
                              : 'bg-[#0A192F] hover:bg-sky-950 border-sky-900/70 text-slate-200'
                          }`}
                          title={isVideoMuted ? 'Turn camera on' : 'Turn camera off'}
                        >
                          {isVideoMuted ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                        </button>

                        <button
                          type="button"
                          onClick={toggleCallScreenShare}
                          className={`p-2.5 sm:p-3 rounded-full border transition cursor-pointer hidden sm:flex ${
                            isScreenSharing
                              ? 'bg-sky-400/25 border-sky-400/50 text-sky-300'
                              : 'bg-[#0A192F] hover:bg-sky-950 border-sky-900/70 text-slate-200'
                          }`}
                          title="Share screen"
                        >
                          <MonitorUp className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={switchToVoiceCall}
                          className="p-2.5 sm:p-3 rounded-full border bg-[#0A192F] hover:bg-sky-950 border-sky-900/70 text-slate-200 transition cursor-pointer"
                          title="Switch to voice call"
                        >
                          <Phone className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={endCall}
                          className="px-4 sm:px-5 py-2.5 sm:py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-lg shadow-rose-600/25"
                        >
                          <PhoneOff className="w-4 h-4" />
                          <span>End</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={endCall}
                        className="px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-full text-xs font-semibold flex items-center gap-2 shadow-lg transition cursor-pointer whitespace-nowrap"
                      >
                        <PhoneOff className="w-4 h-4" /> End Call
                      </button>
                    )}
                    <p className="text-[10px] font-medium text-slate-400">
                      Powered by & made in SPARK™ ENGINE By Oxa Studios
                    </p>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* RIGHT DRAWER: PROFILE / GROUP DETAILS */}
      {showPartnerProfileDrawer && (
        <aside
          className={`w-full sm:w-80 border-l flex flex-col h-full z-40 flex-shrink-0 absolute right-0 top-0 bottom-0 shadow-2xl md:relative ${surfaceCls}`}
        >
          <div
            className={`px-4 py-3.5 border-b flex items-center justify-between ${
              isLight ? 'border-sky-200' : 'border-sky-900/70'
            }`}
          >
            <h4 className="font-display font-semibold text-xs uppercase tracking-wider">
              {partnerProfile.isGroup ? 'Group Info' : 'Kontact Info'}
            </h4>
            <button
              onClick={() => setShowPartnerProfileDrawer(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-sky-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar">
            <div
              className="w-full h-24 bg-slate-800 bg-cover bg-center"
              style={{
                backgroundImage: `url(${
                  partnerProfile.bannerURL || (isLight ? bannerStudioLight : bannerStudioDark)
                })`,
              }}
            />

            <div className="flex flex-col items-center -mt-10 px-4 pb-5 border-b border-inherit">
              <SecureAvatar
                src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                alt={partnerProfile.displayName}
                className={`w-20 h-20 rounded-full border-4 object-cover shadow-md ${
                  isLight ? 'border-white' : 'border-[#050C18]'
                }`}
              />

              {!isEditingGroup ? (
                <>
                  <h3 className="font-display font-bold text-base mt-2 text-center flex items-center gap-1.5">
                    <KonnectText text={partnerProfile.displayName} />
                    {(partnerProfile.uid === 'orion-ai' || isOfficialChannelUid(partnerProfile.uid)) && (
                      <VerifiedBadge className="w-4 h-4" />
                    )}
                  </h3>
                  <p className="text-xs text-sky-400 font-medium">
                    {partnerProfile.isGroup ? 'Group Conversation' : <>@<KonnectText text={partnerProfile.username} /></>}
                  </p>
                  {!partnerProfile.isGroup && partnerProfile.customStatus && (
                    <p className="text-[11px] text-slate-400 mt-1">{partnerProfile.customStatus}</p>
                  )}
                </>
              ) : (
                <div className="w-full mt-3 space-y-3 text-left">
                  <input
                    type="text"
                    value={groupNameInput}
                    onChange={(e) => setGroupNameInput(e.target.value)}
                    placeholder="Group Name"
                    className={`w-full px-3 py-1.5 rounded-lg border text-xs outline-none ${
                      isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                    }`}
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {GROUP_PICTURE_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => setGroupPhotoInput(p.url)}
                        className={`aspect-square rounded-lg overflow-hidden border-2 ${
                          groupPhotoInput === p.url ? 'border-sky-400' : 'border-transparent'
                        }`}
                      >
                        <img src={p.url} alt={p.name} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 space-y-4">
              <div>
                <h5 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  {partnerProfile.isGroup ? 'Description' : 'Bio'}
                </h5>
                {!isEditingGroup ? (
                  <p
                    className={`text-xs p-3 rounded-xl border leading-relaxed ${
                      isLight ? 'bg-[#F3FAFF] border-sky-200 text-slate-700' : 'bg-black border-sky-900/70 text-slate-300'
                    }`}
                  >
                    <KonnectText text={partnerProfile.bio || 'No bio provided.'} />
                  </p>
                ) : (
                  <textarea
                    value={groupDescInput}
                    onChange={(e) => setGroupDescInput(e.target.value)}
                    className={`w-full h-16 p-2 rounded-lg border text-xs resize-none outline-none ${
                      isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                    }`}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowSearch(true);
                    setShowPartnerProfileDrawer(false);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-100/70'
                      : 'bg-black border-sky-900/70 text-slate-200 hover:bg-[#0A192F]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 text-sky-400" /> Search
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMediaDrawerTab('starred');
                    setShowMediaGrid(true);
                    setShowPartnerProfileDrawer(false);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-100/70'
                      : 'bg-black border-sky-900/70 text-slate-200 hover:bg-[#0A192F]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 text-amber-400" /> Starred
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMediaDrawerTab('media');
                    setShowMediaGrid(true);
                    setShowPartnerProfileDrawer(false);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-100/70'
                      : 'bg-black border-sky-900/70 text-slate-200 hover:bg-[#0A192F]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5 text-sky-400" /> Media
                </button>
                <button
                  type="button"
                  onClick={handleExportChatTranscript}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-100/70'
                      : 'bg-black border-sky-900/70 text-slate-200 hover:bg-[#0A192F]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" /> Export (.txt)
                </button>
              </div>

              {partnerProfile.isGroup && currentGroupData && (
                <div className="space-y-4 pt-3 border-t border-inherit">
                  {(() => {
                    const isMeCreator = currentGroupData.createdBy === myProfile.uid;
                    const isMeAdmin =
                      currentGroupData.admins?.includes(myProfile.uid) ||
                      isMeCreator ||
                      currentGroupData.noAdminMode;
                    return (
                      <>
                        {isMeAdmin && (
                          <div className="space-y-2">
                            {!isEditingGroup ? (
                              <button
                                onClick={() => setIsEditingGroup(true)}
                                className="w-full py-2 rounded-xl border border-sky-400/40 bg-sky-400/15 text-sky-500 dark:text-sky-300 text-xs font-semibold cursor-pointer"
                              >
                                Edit Group Info
                              </button>
                            ) : (
                              <div className="flex gap-2">
                                <button
                                  onClick={() => setIsEditingGroup(false)}
                                  className="flex-1 py-1.5 rounded-lg border border-inherit text-xs"
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={handleUpdateGroupDetails}
                                  className="flex-1 py-1.5 rounded-lg bg-sky-400 text-slate-950 text-xs font-bold"
                                >
                                  Save
                                </button>
                              </div>
                            )}

                            {isMeCreator && (
                              <div className="flex items-center justify-between text-xs pt-1">
                                <span className="text-slate-400">Open Edit Mode</span>
                                <button
                                  onClick={handleToggleNoAdminMode}
                                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                    currentGroupData.noAdminMode
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : 'bg-slate-500/15 text-slate-400'
                                  }`}
                                >
                                  {currentGroupData.noAdminMode ? 'On' : 'Off'}
                                </button>
                              </div>
                            )}

                            <div className="flex gap-1.5 pt-1">
                              <select
                                value={selectedNewMember}
                                onChange={(e) => setSelectedNewMember(e.target.value)}
                                className={`flex-1 rounded-lg border px-2 py-1.5 text-xs outline-none ${
                                  isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                                }`}
                              >
                                <option value="">Add member...</option>
                                {Object.values(profilesMap)
                                  .filter(
                                    (p) =>
                                      p.uid !== myProfile.uid &&
                                      !currentGroupData.participants?.includes(p.uid)
                                  )
                                  .map((p) => (
                                    <option key={p.uid} value={p.uid}>
                                      {p.displayName} (@{p.username})
                                    </option>
                                  ))}
                              </select>
                              <button
                                onClick={() => handleAddGroupMember(selectedNewMember)}
                                disabled={!selectedNewMember}
                                className="p-2 bg-sky-400 disabled:opacity-40 text-slate-950 rounded-lg cursor-pointer"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <h6 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Members ({currentGroupData.participants?.length || 0})
                          </h6>
                          {currentGroupData.participants?.map((pUid: string) => {
                            const memberProf = profilesMap[pUid];
                            if (!memberProf) return null;
                            const isCreator = currentGroupData.createdBy === pUid;
                            const isAdmin = currentGroupData.admins?.includes(pUid) || isCreator;
                            return (
                              <div
                                key={pUid}
                                className={`flex items-center justify-between p-2 rounded-xl border ${
                                  isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <SecureAvatar
                                    src={memberProf.photoURL || avatarPresetOne}
                                    alt={memberProf.displayName}
                                    className="w-7 h-7 rounded-full object-cover"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium truncate">
                                      <KonnectText text={memberProf.displayName} />
                                    </p>
                                    <p className="text-[10px] text-slate-400 truncate">
                                      @<KonnectText text={memberProf.username} />
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  {isCreator && <Crown className="w-3.5 h-3.5 text-amber-500" />}
                                  {!isCreator && isAdmin && (
                                    <span className="text-[10px] text-sky-400 font-semibold">Admin</span>
                                  )}
                                  {isMeAdmin && pUid !== myProfile.uid && !isCreator && (
                                    <>
                                      <button
                                        onClick={() =>
                                          handleToggleAdmin(pUid, currentGroupData.admins?.includes(pUid))
                                        }
                                        className="p-1 text-slate-400 hover:text-sky-400"
                                        title="Toggle admin"
                                      >
                                        <SettingsIcon className="w-3 h-3" />
                                      </button>
                                      <button
                                        onClick={() => handleRemoveGroupMember(pUid)}
                                        className="p-1 text-slate-400 hover:text-rose-500"
                                        title="Remove member"
                                      >
                                        <UserMinus className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}

                  <button
                    onClick={handleLeaveGroup}
                    className="w-full py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-500 text-xs font-semibold transition"
                  >
                    Leave Group
                  </button>
                </div>
              )}

              {!isBotUid(partnerProfile.uid) && !isSavedVault && (
                <div className="pt-3 border-t border-inherit space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Timer className="w-3.5 h-3.5 text-sky-400" />
                      <span>Disappearing Messages</span>
                    </span>
                  </div>
                  <div
                    className={`grid grid-cols-3 p-1 rounded-xl border text-xs font-semibold ${
                      isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                    }`}
                  >
                    {(
                      [
                        { hours: 0, label: 'Off' },
                        { hours: 24, label: '24h' },
                        { hours: 168, label: '7d' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.hours}
                        type="button"
                        onClick={() => handleSetDisappearTimer(opt.hours)}
                        className={`py-1.5 rounded-lg transition cursor-pointer ${
                          disappearAfterHours === opt.hours
                            ? 'bg-sky-400 text-slate-950 font-bold'
                            : 'text-slate-500 hover:text-sky-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!partnerProfile.isGroup && !isBotUid(partnerProfile.uid) && !isSavedVault && (
                <div className="pt-3 border-t border-inherit space-y-2">
                  <button
                    onClick={requestClearHistory}
                    className={`w-full py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition cursor-pointer ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-sky-50'
                        : 'bg-black border-sky-900/70 text-slate-300 hover:bg-[#0A192F]'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear History
                  </button>
                  <button
                    onClick={requestRemoveFriend}
                    className={`w-full py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition cursor-pointer ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-rose-600 hover:bg-rose-50'
                        : 'bg-black border-sky-900/70 text-rose-400 hover:bg-rose-950/20'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" /> Remove Konnection
                  </button>
                  <button
                    onClick={handleBlockAction}
                    className={`w-full py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition cursor-pointer ${
                      myProfile.blockedUsers?.includes(partnerProfile.uid)
                        ? 'bg-sky-400/15 border-sky-400/40 text-sky-400'
                        : isLight
                          ? 'bg-[#F3FAFF] border-sky-200 text-slate-700 hover:bg-rose-50 hover:text-rose-600'
                          : 'bg-black border-sky-900/70 text-slate-300 hover:text-rose-400'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {myProfile.blockedUsers?.includes(partnerProfile.uid) ? 'Unblock User' : 'Block User'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* RIGHT DRAWER: SHARED MEDIA & STARRED MESSAGES */}
      {showMediaGrid && (
        <aside
          className={`w-full sm:w-80 border-l flex flex-col h-full z-40 flex-shrink-0 absolute right-0 top-0 bottom-0 shadow-2xl md:relative ${surfaceCls}`}
        >
          <div
            className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
              isLight ? 'border-sky-200' : 'border-sky-900/70'
            }`}
          >
            <div
              className={`grid grid-cols-2 p-0.5 rounded-lg border text-xs font-semibold flex-1 ${
                isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setMediaDrawerTab('media')}
                className={`py-1 rounded-md transition cursor-pointer ${
                  mediaDrawerTab === 'media'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-500'
                }`}
              >
                Media
              </button>
              <button
                type="button"
                onClick={() => setMediaDrawerTab('starred')}
                className={`py-1 rounded-md transition cursor-pointer ${
                  mediaDrawerTab === 'starred'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-500'
                }`}
              >
                Starred
              </button>
            </div>
            <button
              onClick={() => setShowMediaGrid(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-sky-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
            {mediaDrawerTab === 'media' ? (
              (() => {
                const mediaMessages = messages.filter((msg) => msg.type === 'image' && msg.mediaUrl);
                if (mediaMessages.length === 0) {
                  return (
                    <div className="flex flex-col items-center justify-center h-48 text-center px-4 text-slate-400">
                      <ImageIcon className="w-7 h-7 mb-2 opacity-60" />
                      <span className="text-xs">No photos shared in this conversation yet.</span>
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-2 gap-2">
                    {mediaMessages.map((msg) => (
                      <div
                        key={msg.id}
                        onClick={() => setSelectedLightboxImage(msg.mediaUrl || null)}
                        className="aspect-square rounded-xl overflow-hidden cursor-pointer border border-inherit group relative"
                      >
                        <img src={msg.mediaUrl} alt="Shared media" className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                );
              })()
            ) : (
              (() => {
                const starredMessages = messages.filter((msg) => msg.starredBy?.includes(myProfile.uid));
                if (starredMessages.length === 0) {
                  return (
                    <div className="flex flex-col items-center justify-center h-48 text-center px-4 text-slate-400">
                      <Star className="w-7 h-7 mb-2 opacity-60" />
                      <span className="text-xs">Star important messages to keep them handy here.</span>
                    </div>
                  );
                }
                return (
                  <div className="space-y-2.5">
                    {starredMessages.map((msg) => {
                      const sender =
                        msg.senderId === myProfile.uid
                          ? myProfile.displayName
                          : msg.senderName || partnerProfile.displayName;
                      return (
                        <button
                          key={msg.id}
                          type="button"
                          onClick={() => {
                            setShowMediaGrid(false);
                            document.getElementById(`msg-${msg.id}`)?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            });
                          }}
                          className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                            isLight
                              ? 'bg-[#F3FAFF] hover:bg-sky-100/70 border-sky-200'
                              : 'bg-black hover:bg-[#0A192F] border-sky-900/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-semibold text-sky-400 truncate">
                              <KonnectText text={sender} />
                            </span>
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400 flex-shrink-0" />
                          </div>
                          <p className="text-xs line-clamp-2 opacity-90">
                            <KonnectText
                              text={
                                msg.type === 'image'
                                  ? 'Shared photo'
                                  : msg.type === 'voice'
                                    ? `Voice Note (${msg.duration || 0}s)`
                                    : msg.text
                              }
                            />
                          </p>
                        </button>
                      );
                    })}
                  </div>
                );
              })()
            )}
          </div>
        </aside>
      )}

      {/* LIVE POLL CREATOR MODAL */}
      <AnimatePresence>
        {showPollModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className={`w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl border p-5 shadow-2xl space-y-4 ${surfaceCls}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  <h4 className="font-display font-bold text-sm">Create Live Poll</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPollModal(false)}
                  className="p-1 text-slate-400 hover:text-sky-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreatePoll} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Question</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Where should we meet today?"
                    className={`w-full px-3 py-2.5 rounded-xl border text-xs outline-none focus:border-sky-400 ${
                      isLight ? 'bg-[#F3FAFF] border-sky-200 text-slate-900' : 'bg-black border-sky-900/70 text-white'
                    }`}
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-500">Options (2–4)</label>
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={opt}
                        onChange={(e) =>
                          setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder={`Option ${idx + 1}`}
                        className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none focus:border-sky-400 ${
                          isLight ? 'bg-[#F3FAFF] border-sky-200 text-slate-900' : 'bg-black border-sky-900/70 text-white'
                        }`}
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="text-xs font-semibold text-sky-400 hover:underline cursor-pointer"
                    >
                      + Add option
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Send Poll
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* IMAGE LIGHTBOX */}
      {selectedLightboxImage && (
        <div
          className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-4 select-none"
          onClick={() => setSelectedLightboxImage(null)}
        >
          <div className="absolute top-4 right-4 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => downloadImage(selectedLightboxImage)}
              className="flex items-center gap-1.5 px-4 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
            <button
              onClick={() => setSelectedLightboxImage(null)}
              className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div
            className="max-w-full max-h-[85vh] rounded-2xl overflow-hidden border border-sky-900/70"
            onClick={(e) => e.stopPropagation()}
          >
            <SecureImage
              src={selectedLightboxImage}
              alt="Full preview"
              className="max-w-full max-h-[85vh] object-contain"
            />
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className={`w-full max-w-sm rounded-2xl border p-6 shadow-2xl space-y-4 ${surfaceCls}`}>
            <div>
              <h4 className="font-display font-bold text-base">
                <KonnectText text={confirmModal.title} />
              </h4>
              <p className={`text-xs mt-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                <KonnectText text={confirmModal.description} />
              </p>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setConfirmModal(null)}
                disabled={confirmBusy}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold ${
                  isLight ? 'border-sky-200 text-slate-700' : 'border-sky-900/70 text-slate-300'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmModal.onConfirm();
                    setConfirmModal(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                disabled={confirmBusy}
                className={`px-4 py-2 rounded-xl text-xs font-bold ${
                  confirmModal.destructive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                }`}
              >
                {confirmBusy ? 'Working...' : confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
        </motion.div>
      )}

      {/* DRAGGABLE IN-APP FLOATING MINI CALL WINDOW */}
      <AnimatePresence>
        {callSession && (isCallMinimized || detachedMiniMode) && (
          <motion.div
            drag
            dragMomentum={false}
            initial={{ opacity: 0, scale: 0.9, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 16 }}
            className="fixed bottom-20 right-3 sm:bottom-6 sm:right-6 z-50 w-44 sm:w-56 rounded-2xl overflow-hidden bg-[#050C18] border-2 border-sky-400/70 shadow-2xl select-none pointer-events-auto touch-none"
          >
            <div className="relative h-52 sm:h-60 bg-black flex flex-col justify-between">
              {callSession.type === 'video' && callSession.status === 'connected' ? (
                <>
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className={`absolute inset-0 w-full h-full object-cover ${hasRemoteVideo ? 'block' : 'hidden'}`}
                  />
                  {!hasRemoteVideo && (
                    <div className="absolute inset-0 bg-[#050C18] flex flex-col items-center justify-center gap-2 p-2">
                      <SecureAvatar
                        src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                        alt={partnerProfile.displayName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-sky-400"
                      />
                      <span className="text-[11px] font-semibold text-white truncate max-w-full">
                        <KonnectText text={partnerProfile.displayName} />
                      </span>
                    </div>
                  )}

                  {/* Small Self-View Window inside Mini Card */}
                  <div className="absolute bottom-11 right-2 w-12 h-16 sm:w-14 sm:h-20 rounded-xl overflow-hidden bg-black border border-sky-400 shadow-lg z-10">
                    {!isVideoMuted ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className={`w-full h-full object-cover ${cameraFacing === 'user' ? '-scale-x-100' : ''}`}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#0A192F]">
                        <VideoOff className="w-3.5 h-3.5 text-rose-400" />
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 bg-[#050C18] flex flex-col items-center justify-center gap-2 p-3 text-center">
                  <SecureAvatar
                    src={getBotPhotoURL(partnerProfile.uid, partnerProfile.photoURL)}
                    alt={partnerProfile.displayName}
                    className="w-14 h-14 rounded-full object-cover border-2 border-sky-400"
                  />
                  <span className="text-xs font-semibold text-white truncate max-w-full">
                    <KonnectText text={partnerProfile.displayName} />
                  </span>
                </div>
              )}

              {/* Mini Top Status */}
              <div className="relative z-10 p-2 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent">
                <span className="px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-mono tabular-nums text-sky-400 font-semibold">
                  {callSession.status === 'connected' ? formattedTimer : 'Ringing'}
                </span>
                <div className="flex items-center gap-1">
                  {isMobileDevice() && callSession.type === 'video' && callSession.status === 'connected' && (
                    <button
                      type="button"
                      onClick={enterMobilePiP}
                      className="p-1.5 rounded-lg bg-black/70 text-sky-300 hover:text-white cursor-pointer"
                      title="System Picture-in-Picture"
                    >
                      <PictureInPicture2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (detachedMiniMode && onExpandCall) {
                        onExpandCall();
                      } else {
                        onToggleMinimizeCall?.(false);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-black/70 text-white hover:text-sky-400 cursor-pointer"
                    title="Expand call"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Mini Bottom Controls */}
              <div className="relative z-10 p-2 flex items-center justify-center gap-2 bg-gradient-to-t from-black/90 to-transparent">
                <button
                  type="button"
                  onClick={toggleCallMic}
                  className={`p-2 rounded-full border cursor-pointer ${
                    isMicMuted
                      ? 'bg-rose-600/30 border-rose-500/60 text-rose-300'
                      : 'bg-[#0A192F]/90 border-sky-900/70 text-white'
                  }`}
                  title={isMicMuted ? 'Unmute' : 'Mute'}
                >
                  {isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={endCall}
                  className="p-2 px-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white cursor-pointer flex items-center gap-1 text-[11px] font-bold"
                  title="End call"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

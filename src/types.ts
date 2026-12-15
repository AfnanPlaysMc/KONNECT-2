export interface UserProfile {
  uid: string;
  isGroup?: boolean;
  displayName: string;
  username: string;
  email?: string;
  phoneNumber?: string;
  photoURL?: string;
  bannerURL?: string;
  bio?: string;
  authMethod?: 'email' | 'google' | 'facebook' | 'whatsapp' | 'guest';
  whatsappVerified?: boolean;
  blockedUsers: string[];
  closeFriends: string[];
  customList: string[];
  theme: string;
  customBackground?: string;
  stealthMode: boolean;
  readReceipts: boolean;
  notificationSounds: Record<string, string>;
  status: 'online' | 'offline';
  customStatus?: string;
  pinnedChats?: string[];
  winterEffects?: boolean;
  lastSeen?: any;
}

export type MessageType = 'text' | 'voice' | 'image' | 'sticker' | 'call_log';

export interface MessageReplyPreview {
  id: string;
  senderName: string;
  text: string;
  type?: MessageType;
}

export interface PollOption {
  id: string;
  text: string;
  votes: string[];
}

export interface ChatPoll {
  question: string;
  options: PollOption[];
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  senderName?: string;
  text: string;
  timestamp: any;
  type: MessageType;
  mediaUrl?: string;
  duration?: number;
  reactions?: Record<string, string>;
  replyTo?: MessageReplyPreview;
  poll?: ChatPoll;
  starredBy?: string[];
  edited?: boolean;
  read: boolean;
}

export interface Story {
  id: string;
  userId: string;
  displayName: string;
  photoURL?: string;
  mediaType: 'text' | 'image';
  mediaUrl?: string;
  text?: string;
  background?: string;
  timestamp: any;
  closeFriendsOnly: boolean;
  customListOnly: boolean;
  viewers: string[];
}

export interface CallSignalCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

export interface CallSession {
  id: string;
  callerId: string;
  receiverId: string;
  type: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'ended';
  roomId?: string;
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  callerCandidates?: CallSignalCandidate[];
  receiverCandidates?: CallSignalCandidate[];
}

export interface ThemePreset {
  id: string;
  name: string;
  isLight: boolean;
  bg: string;
  border: string;
  text: string;
  card: string;
  primary: string;
  accent: string;
}

export const THEMES: ThemePreset[] = [
  {
    id: 'white-blue',
    name: 'White & Light Blue',
    isLight: true,
    bg: 'bg-[#F3FAFF]',
    border: 'border-sky-200',
    text: 'text-slate-900',
    card: 'bg-white',
    primary: 'bg-sky-400',
    accent: 'text-sky-500',
  },
  {
    id: 'black-blue',
    name: 'Black & Light Blue',
    isLight: false,
    bg: 'bg-black',
    border: 'border-sky-900/70',
    text: 'text-slate-100',
    card: 'bg-[#050C18]',
    primary: 'bg-sky-400',
    accent: 'text-sky-400',
  },
];

export const isThemeLight = (themeId?: string): boolean => {
  if (!themeId) return false;
  return themeId === 'white-blue' || themeId === 'light-studio' || themeId === 'blue-white';
};

export const resolveTheme = (themeId?: string): ThemePreset => {
  return isThemeLight(themeId) ? THEMES[0] : THEMES[1];
};

export const NOTIFICATION_SOUNDS = [
  { id: 'default', name: 'Classic Ping' },
  { id: 'chime', name: 'Soft Chime' },
  { id: 'glass', name: 'Crystal Glass' },
  { id: 'pop', name: 'Clean Pop' },
  { id: 'retro', name: 'Tone Pulse' },
  { id: 'synth', name: 'Studio Bell' },
];

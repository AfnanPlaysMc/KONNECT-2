// @ts-ignore
import winterUpdateCard from '../assets/images/konnect_winter_update_card_1797359950436.jpg';

export const WINTER_ANNOUNCEMENT_VERSION = 'konnect_winter_2026_v1';

export const WINTER_ANNOUNCEMENT_TEXT = `❄️ Welcome to KONNECT WINTER!

Here is everything new in this seasonal update from Oxa Studios:

• Festive KONNECT WINTER Look: Enjoy gentle falling snow, frosty ice accents, cheerful snowmen, and a Santa hat on the Konnect menu and sign-in logos. Prefer the classic clean look? You can switch Winter Effects off anytime in Settings → Appearance & Theme.
• Clean Built-In Video Calls: Video and voice calls now stay completely inside Konnect with zero external meeting links or third-party popups.
• Mobile Floating Camera Window: On mobile, minimize calls to a draggable mini view or launch Picture-in-Picture so your camera stays live and both of you remain visible in a small window even when stepping out of the browser.
• Smoother Mobile Experience: Refreshed chat headers, a roomier mobile message bar, and cleaner touch drawers built for effortless one-handed use.
• Live Chat Upgrades: Create live chat polls, pin key messages, star favorites, pin chats to the top, filter by Unread, set custom status moods, and export conversations.

Powered by & made in SPARK™ ENGINE By Oxa Studios.`;

export function syncOxaWinterAnnouncement(uid: string): boolean {
  if (!uid) return false;
  const flagKey = `konnect_winter_announced_${WINTER_ANNOUNCEMENT_VERSION}_${uid}`;
  const localChatKey = `konnect_local_chat_oxa-studios_${uid}`;
  const localMsgsKey = `konnect_local_messages_oxa-studios_${uid}`;

  if (localStorage.getItem(flagKey) === 'true') {
    return false;
  }

  let existingMsgs: any[] = [];
  try {
    const raw = localStorage.getItem(localMsgsKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existingMsgs = parsed;
    }
  } catch {}

  const nowMs = Date.now();
  const cardMsgId = `oxa-winter-card-${WINTER_ANNOUNCEMENT_VERSION}`;
  const notesMsgId = `oxa-winter-notes-${WINTER_ANNOUNCEMENT_VERSION}`;

  const alreadyHasCard = existingMsgs.some((m) => m.id === cardMsgId);
  if (!alreadyHasCard) {
    existingMsgs.push({
      id: cardMsgId,
      senderId: 'oxa-studios',
      receiverId: uid,
      senderName: 'Oxa Studios',
      text: 'KONNECT WINTER UPDATE',
      mediaUrl: winterUpdateCard,
      timestamp: new Date(nowMs).toISOString(),
      type: 'image',
      read: false,
    });
  }

  const alreadyHasNotes = existingMsgs.some((m) => m.id === notesMsgId);
  if (!alreadyHasNotes) {
    existingMsgs.push({
      id: notesMsgId,
      senderId: 'oxa-studios',
      receiverId: uid,
      senderName: 'Oxa Studios',
      text: WINTER_ANNOUNCEMENT_TEXT,
      timestamp: new Date(nowMs + 500).toISOString(),
      type: 'text',
      read: false,
    });
  }

  localStorage.setItem(localMsgsKey, JSON.stringify(existingMsgs));
  localStorage.setItem(
    localChatKey,
    JSON.stringify({
      id: `oxa-studios-chat-${uid}`,
      participants: [uid, 'oxa-studios'],
      lastMessage: {
        text: '❄️ KONNECT WINTER UPDATE — See what’s new!',
        timestamp: new Date(nowMs + 500).toISOString(),
        senderId: 'oxa-studios',
      },
      unreadCount: { [uid]: 1, 'oxa-studios': 0 },
    })
  );
  localStorage.setItem(flagKey, 'true');
  return true;
}

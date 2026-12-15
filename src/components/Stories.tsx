import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Type,
  Send,
  Eye,
  Sparkles,
  ArrowLeft,
  Trash2,
  Lock,
  Star,
  Globe,
  AlertCircle,
} from 'lucide-react';
import {
  collection,
  addDoc,
  query,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  arrayUnion,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { motion, AnimatePresence } from 'motion/react';
import { Story, UserProfile, isThemeLight, resolveTheme } from '../types';
import { compressImageFile } from '../lib/imageUtils';
import { KonnectText } from './AppLogo';

// @ts-ignore
import avatarFallback from '../assets/images/avatar_preset_one_1795956801740.jpg';

interface StoriesProps {
  profile: UserProfile;
  friendIds: string[];
  profilesMap: Record<string, UserProfile>;
  onClose: () => void;
  onReplyToStory?: (userId: string, replyText: string) => Promise<void> | void;
}

const STORY_GRADIENTS = [
  'from-sky-400 via-sky-500 to-slate-950',
  'from-cyan-400 via-sky-500 to-black',
  'from-emerald-500 via-teal-600 to-slate-900',
  'from-rose-500 via-pink-600 to-slate-900',
  'from-amber-400 via-orange-500 to-slate-900',
  'from-slate-800 via-sky-900 to-black',
];

const STORY_DURATION_MS = 6000;

export default function Stories({
  profile,
  friendIds,
  profilesMap,
  onClose,
  onReplyToStory,
}: StoriesProps) {
  const activeThemeObj = resolveTheme(profile.theme);
  const isLight = isThemeLight(profile.theme);

  const [stories, setStories] = useState<Story[]>([]);
  const [activeFeedIds, setActiveFeedIds] = useState<string[]>([]);
  const [activeStoryIdx, setActiveStoryIdx] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Create story modal state
  const [isCreating, setIsCreating] = useState(false);
  const [mediaType, setMediaType] = useState<'text' | 'image'>('text');
  const [storyText, setStoryText] = useState('');
  const [storyImage, setStoryImage] = useState('');
  const [selectedGradIdx, setSelectedGradIdx] = useState(0);
  const [audience, setAudience] = useState<'friends' | 'close' | 'custom'>('friends');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Viewer & Reply states
  const [viewerProfiles, setViewerProfiles] = useState<UserProfile[]>([]);
  const [showViewers, setShowViewers] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'stories'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const timeLimit = Date.now() - 24 * 60 * 60 * 1000;
        const active: Story[] = [];

        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Story;
          const sTimeMs = data.timestamp?.toDate
            ? data.timestamp.toDate().getTime()
            : data.timestamp
              ? new Date(data.timestamp).getTime()
              : Date.now();

          if (sTimeMs >= timeLimit) {
            active.push({ ...data, id: docSnap.id });
          }
        });

        active.sort((a, b) => {
          const tA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : a.timestamp ? new Date(a.timestamp).getTime() : Date.now();
          const tB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : b.timestamp ? new Date(b.timestamp).getTime() : Date.now();
          return tB - tA;
        });

        const visible = active.filter((s) => {
          const isMe = s.userId === profile.uid;
          if (isMe) return true;

          const posterProf = profilesMap[s.userId];
          if (!posterProf) return false;

          if (posterProf.blockedUsers?.includes(profile.uid) || profile.blockedUsers?.includes(s.userId)) {
            return false;
          }

          if (!friendIds.includes(s.userId)) return false;

          if (s.closeFriendsOnly && !posterProf.closeFriends?.includes(profile.uid)) {
            return false;
          }

          if (s.customListOnly && !posterProf.customList?.includes(profile.uid)) {
            return false;
          }

          return true;
        });

        setStories(visible);
      },
      (err) => {
        console.warn('Stories listener error:', err);
        setError('Unable to sync stories right now.');
      }
    );

    return () => unsubscribe();
  }, [profile.uid, profile.blockedUsers, friendIds, profilesMap]);

  const groupedStories = useMemo(() => {
    return stories.reduce((acc, story) => {
      if (!acc[story.userId]) acc[story.userId] = [];
      acc[story.userId].push(story);
      return acc;
    }, {} as Record<string, Story[]>);
  }, [stories]);

  const ownGroup = groupedStories[profile.uid] || [];
  const friendsGroups = Object.keys(groupedStories)
    .filter((uid) => uid !== profile.uid)
    .map((uid) => groupedStories[uid]);

  // Keep activeStoryFeed dynamically derived from live stories snapshot
  const activeStoryFeed = useMemo(() => {
    return activeFeedIds
      .map((id) => stories.find((s) => s.id === id))
      .filter((s): s is Story => !!s);
  }, [activeFeedIds, stories]);

  const activeStory = activeStoryIdx !== null ? activeStoryFeed[activeStoryIdx] || null : null;

  const markStoryViewed = async (story: Story) => {
    if (!story || story.userId === profile.uid) return;
    if (story.viewers?.includes(profile.uid)) return;
    try {
      await updateDoc(doc(db, 'stories', story.id), {
        viewers: arrayUnion(profile.uid),
      });
    } catch (e) {
      console.warn('Could not register story view:', e);
    }
  };

  const viewStory = (index: number, feed: Story[]) => {
    if (feed.length === 0) return;
    const safeIdx = Math.max(0, Math.min(index, feed.length - 1));
    setActiveFeedIds(feed.map((s) => s.id));
    setActiveStoryIdx(safeIdx);
    setProgress(0);
    setShowViewers(false);
    setReplyText('');
    markStoryViewed(feed[safeIdx]);
  };

  const handleNextStory = () => {
    if (activeStoryIdx !== null && activeStoryIdx < activeStoryFeed.length - 1) {
      const nextIdx = activeStoryIdx + 1;
      setActiveStoryIdx(nextIdx);
      setProgress(0);
      markStoryViewed(activeStoryFeed[nextIdx]);
    } else {
      setActiveStoryIdx(null);
      setActiveFeedIds([]);
    }
  };

  const handlePrevStory = () => {
    if (activeStoryIdx !== null && activeStoryIdx > 0) {
      const prevIdx = activeStoryIdx - 1;
      setActiveStoryIdx(prevIdx);
      setProgress(0);
      markStoryViewed(activeStoryFeed[prevIdx]);
    }
  };

  // Auto-advance timer
  useEffect(() => {
    if (activeStoryIdx === null || !activeStory || isPaused || showViewers) return;

    const tickMs = 50;
    const step = (tickMs / STORY_DURATION_MS) * 100;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          handleNextStory();
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [activeStoryIdx, activeStory?.id, activeStoryFeed.length, isPaused, showViewers]);

  // Keyboard navigation in viewer
  useEffect(() => {
    if (activeStoryIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveStoryIdx(null);
        setActiveFeedIds([]);
      } else if (e.key === 'ArrowRight') {
        handleNextStory();
      } else if (e.key === 'ArrowLeft') {
        handlePrevStory();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeStoryIdx, activeStoryFeed.length]);

  const handlePostStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mediaType === 'text' && !storyText.trim()) {
      setError('Please enter text for your story.');
      return;
    }
    if (mediaType === 'image' && !storyImage) {
      setError('Please upload an image for your story.');
      return;
    }

    setLoading(true);
    try {
      const newStory = {
        userId: profile.uid,
        displayName: profile.displayName,
        photoURL: profile.photoURL || '',
        mediaType,
        mediaUrl: mediaType === 'image' ? storyImage : '',
        text: storyText.trim(),
        background: mediaType === 'text' ? STORY_GRADIENTS[selectedGradIdx] : '',
        timestamp: serverTimestamp(),
        closeFriendsOnly: audience === 'close',
        customListOnly: audience === 'custom',
        viewers: [],
      };

      await addDoc(collection(db, 'stories'), newStory);
      setIsCreating(false);
      setStoryText('');
      setStoryImage('');
      setAudience('friends');
    } catch (err: any) {
      console.error('Failed to publish story:', err);
      setError(err?.message || 'Failed to publish story. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      setStoryImage(compressed);
    } catch (err: any) {
      setError(err?.message || 'Could not process image.');
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await deleteDoc(doc(db, 'stories', storyId));
      const remaining = activeFeedIds.filter((id) => id !== storyId);
      if (remaining.length === 0) {
        setActiveStoryIdx(null);
        setActiveFeedIds([]);
      } else {
        setActiveFeedIds(remaining);
        setActiveStoryIdx((prev) => (prev !== null ? Math.min(prev, remaining.length - 1) : 0));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to delete story.');
    }
  };

  const fetchViewerProfiles = async (uids: string[]) => {
    try {
      const list: UserProfile[] = [];
      for (const uid of uids) {
        if (profilesMap[uid]) {
          list.push(profilesMap[uid]);
        } else {
          const snap = await getDoc(doc(db, 'profiles', uid));
          if (snap.exists()) list.push(snap.data() as UserProfile);
        }
      }
      setViewerProfiles(list);
      setShowViewers(true);
    } catch (e) {
      console.warn('Failed loading viewer profiles:', e);
    }
  };

  const handleSendQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || !replyText.trim() || !onReplyToStory) return;
    setSendingReply(true);
    try {
      await onReplyToStory(activeStory.userId, `Replied to your story: "${replyText.trim()}"`);
      setReplyText('');
      setActiveStoryIdx(null);
      setActiveFeedIds([]);
      onClose();
    } finally {
      setSendingReply(false);
    }
  };

  const formatTimeAgo = (ts: any) => {
    const date = ts?.toDate ? ts.toDate() : ts ? new Date(ts) : new Date();
    const diffMins = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const hours = Math.floor(diffMins / 60);
    return `${hours}h ago`;
  };

  const formatTimeLeft = (ts: any) => {
    const date = ts?.toDate ? ts.toDate() : ts ? new Date(ts) : new Date();
    const expiresAt = date.getTime() + 24 * 60 * 60 * 1000;
    const remHours = Math.max(1, Math.ceil((expiresAt - Date.now()) / 3600000));
    return `${remHours}h left`;
  };

  const handleQuickEmojiReply = async (emoji: string) => {
    if (!activeStory || !onReplyToStory || sendingReply) return;
    setSendingReply(true);
    try {
      await onReplyToStory(activeStory.userId, `Reacted ${emoji} to your story`);
      setActiveStoryIdx(null);
      setActiveFeedIds([]);
      onClose();
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-0 z-40 flex flex-col ${activeThemeObj.bg} ${activeThemeObj.text}`}
    >
      {/* Header: compact mobile vs full PC bar */}
      <div
        className={`h-14 md:h-16 px-4 md:px-8 border-b ${activeThemeObj.border} ${activeThemeObj.card} flex items-center justify-between gap-4 flex-shrink-0`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onClose}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              isLight
                ? 'border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700'
                : 'border-sky-900/70 bg-[#0A192F] hover:border-sky-400/50 text-sky-200'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm md:text-base leading-tight">Stories</h2>
            <p className="hidden sm:block text-xs text-slate-500">24-hour updates from your Konnections</p>
          </div>
        </div>

        <button
          onClick={() => {
            setError('');
            setIsCreating(true);
          }}
          className="min-h-[40px] px-4 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-sm shadow-sky-400/20"
        >
          <Plus className="w-4 h-4" />
          <span>New Story</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-safe md:px-8 md:py-6 custom-scrollbar max-w-6xl w-full mx-auto">
        {error && !isCreating && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Story Rings Tray */}
        <div className={`flex items-center gap-4 overflow-x-auto pb-5 mb-6 border-b ${activeThemeObj.border} scrollbar-none`}>
          <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
            <div
              onClick={() => (ownGroup.length > 0 ? viewStory(0, ownGroup) : setIsCreating(true))}
              className={`relative w-16 h-16 rounded-full p-0.5 border-2 cursor-pointer transition hover:scale-105 ${
                ownGroup.length > 0 ? 'border-sky-400' : isLight ? 'border-dashed border-sky-300' : 'border-dashed border-sky-700'
              }`}
            >
              <img
                src={profile.photoURL || avatarFallback}
                alt={profile.displayName}
                className="w-full h-full rounded-full object-cover"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsCreating(true);
                }}
                className="absolute -bottom-0.5 -right-0.5 w-6 h-6 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-full flex items-center justify-center border-2 border-white dark:border-black cursor-pointer"
                title="Add to your story"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="text-xs font-medium">Your Story</span>
          </div>

          <div className={`w-px h-10 ${isLight ? 'bg-sky-200' : 'bg-sky-900/70'}`} />

          {friendsGroups.length === 0 ? (
            <p className="text-xs text-slate-500">No Konnection stories right now.</p>
          ) : (
            friendsGroups.map((group) => {
              const first = group[0];
              const hasUnviewed = group.some((s) => !s.viewers?.includes(profile.uid));
              return (
                <button
                  key={first.userId}
                  type="button"
                  onClick={() => viewStory(0, group)}
                  className="flex flex-col items-center gap-1.5 flex-shrink-0 cursor-pointer group"
                >
                  <div
                    className={`w-16 h-16 rounded-full p-0.5 border-2 transition group-hover:scale-105 ${
                      hasUnviewed ? 'border-sky-400' : isLight ? 'border-sky-200' : 'border-sky-900/70'
                    }`}
                  >
                    <img
                      src={first.photoURL || avatarFallback}
                      alt={first.displayName}
                      className="w-full h-full rounded-full object-cover"
                    />
                  </div>
                  <span className="text-xs font-medium max-w-[72px] truncate">
                    <KonnectText text={first.displayName.split(' ')[0]} />
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Stories Grid: 2 cols on mobile, 4-5 cols on PC */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Recent Stories</h3>
          {stories.length === 0 ? (
            <div
              className={`text-center py-16 rounded-2xl border ${activeThemeObj.card} ${activeThemeObj.border}`}
            >
              <Sparkles className="w-8 h-8 text-sky-400 mx-auto mb-3 opacity-85" />
              <p className="text-sm font-semibold">No active stories yet</p>
              <p className="text-xs text-slate-500 mt-1">Share a photo or text update visible for 24 hours.</p>
              <button
                onClick={() => setIsCreating(true)}
                className="mt-4 px-4 py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Create Your First Story
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
              {stories.map((story) => {
                const group = groupedStories[story.userId] || [story];
                const idxInGroup = group.findIndex((s) => s.id === story.id);
                return (
                  <div
                    key={story.id}
                    onClick={() => viewStory(idxInGroup >= 0 ? idxInGroup : 0, group)}
                    className={`aspect-[9/16] rounded-2xl overflow-hidden relative border ${activeThemeObj.border} cursor-pointer group hover:scale-[1.01] transition shadow-sm ${
                      story.mediaType === 'text' ? `bg-gradient-to-tr ${story.background || STORY_GRADIENTS[0]}` : 'bg-black'
                    }`}
                  >
                    {story.mediaType === 'image' && story.mediaUrl && (
                      <img src={story.mediaUrl} alt="Story" className="absolute inset-0 w-full h-full object-cover" />
                    )}

                    <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75 p-3 flex flex-col justify-between">
                      <div className="flex items-center gap-2">
                        <img
                          src={story.photoURL || avatarFallback}
                          alt={story.displayName}
                          className="w-6 h-6 rounded-full object-cover border border-white/40"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            <KonnectText text={story.displayName} />
                          </p>
                          <p className="text-[10px] text-white/75 font-mono tabular-nums">
                            {formatTimeAgo(story.timestamp)} · {formatTimeLeft(story.timestamp)}
                          </p>
                        </div>
                      </div>

                      {story.mediaType === 'text' && (
                        <p className="text-sm font-bold text-white text-center line-clamp-4 px-1 leading-snug">
                          <KonnectText text={story.text} />
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-white/85">
                        <span className="flex items-center gap-1">
                          {story.closeFriendsOnly ? (
                            <>
                              <Star className="w-3 h-3 text-amber-400" /> Close
                            </>
                          ) : story.customListOnly ? (
                            <>
                              <Lock className="w-3 h-3 text-sky-400" /> Custom
                            </>
                          ) : (
                            <>
                              <Globe className="w-3 h-3" /> Konnections
                            </>
                          )}
                        </span>
                        {story.userId === profile.uid && (
                          <span className="flex items-center gap-1 font-mono tabular-nums">
                            <Eye className="w-3 h-3" /> {story.viewers?.length || 0}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Story Modal */}
      <AnimatePresence>
        {isCreating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
          >
            <motion.form
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onSubmit={handlePostStory}
              className={`w-full sm:max-w-md h-full sm:h-auto sm:max-h-[90vh] ${activeThemeObj.card} border-0 sm:border ${activeThemeObj.border} rounded-none sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl`}
            >
            <div className={`px-5 py-3.5 border-b ${activeThemeObj.border} flex justify-between items-center`}>
              <h3 className="font-display font-bold text-sm">Create Story</h3>
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setError('');
                }}
                className={`p-1.5 rounded-lg cursor-pointer ${isLight ? 'hover:bg-sky-50' : 'hover:bg-[#0A192F]'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-5 overflow-y-auto space-y-4 custom-scrollbar">
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className={`grid grid-cols-2 p-1 rounded-xl border ${activeThemeObj.border} ${isLight ? 'bg-[#F3FAFF]' : 'bg-black'}`}>
                <button
                  type="button"
                  onClick={() => setMediaType('text')}
                  className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mediaType === 'text' ? 'bg-sky-400 text-slate-950 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" /> Text
                </button>
                <button
                  type="button"
                  onClick={() => setMediaType('image')}
                  className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mediaType === 'image' ? 'bg-sky-400 text-slate-950 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Photo
                </button>
              </div>

              {mediaType === 'text' ? (
                <div className="space-y-3">
                  <div
                    className={`aspect-[9/16] max-h-48 mx-auto rounded-xl flex items-center justify-center p-4 bg-gradient-to-tr ${STORY_GRADIENTS[selectedGradIdx]} border ${activeThemeObj.border}`}
                  >
                    <p className="text-sm font-bold text-center text-white leading-relaxed break-words">
                      {storyText || 'Your story preview'}
                    </p>
                  </div>

                  <div className="flex gap-2 justify-center">
                    {STORY_GRADIENTS.map((g, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedGradIdx(idx)}
                        className={`w-7 h-7 rounded-full bg-gradient-to-tr ${g} border-2 cursor-pointer ${
                          selectedGradIdx === idx ? 'border-sky-300 scale-110' : 'border-transparent'
                        }`}
                      />
                    ))}
                  </div>

                  <textarea
                    value={storyText}
                    onChange={(e) => setStoryText(e.target.value)}
                    placeholder="Write something to share with Konnections..."
                    rows={3}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none resize-none ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-900 focus:border-sky-400'
                        : 'bg-black border-sky-900/70 text-white focus:border-sky-400'
                    }`}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`aspect-[9/16] max-h-52 mx-auto rounded-xl overflow-hidden border flex items-center justify-center ${
                      isLight ? 'bg-[#F3FAFF] border-sky-200' : 'bg-black border-sky-900/70'
                    }`}
                  >
                    {storyImage ? (
                      <img src={storyImage} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xs text-slate-500">Select a photo below</span>
                    )}
                  </div>

                  <label
                    className={`block w-full py-2.5 border rounded-xl text-xs font-semibold text-center cursor-pointer transition ${
                      isLight
                        ? 'bg-[#F3FAFF] hover:bg-sky-50 border-sky-200 text-slate-700'
                        : 'bg-[#0A192F] hover:border-sky-400/40 border-sky-900/70 text-slate-200'
                    }`}
                  >
                    {storyImage ? 'Change Photo' : 'Choose Photo'}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>

                  <input
                    type="text"
                    value={storyText}
                    onChange={(e) => setStoryText(e.target.value)}
                    placeholder="Add an optional caption..."
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                      isLight
                        ? 'bg-[#F3FAFF] border-sky-200 text-slate-900 focus:border-sky-400'
                        : 'bg-black border-sky-900/70 text-white focus:border-sky-400'
                    }`}
                  />
                </div>
              )}

              <div className={`pt-3 border-t ${activeThemeObj.border} space-y-2`}>
                <span className="block text-xs font-semibold text-slate-500">Audience</span>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {[
                    { id: 'friends', label: 'All Konnections' },
                    { id: 'close', label: 'Close Konnections' },
                    { id: 'custom', label: 'Custom List' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAudience(opt.id as 'friends' | 'close' | 'custom')}
                      className={`min-h-[42px] py-2 px-1.5 sm:px-2 rounded-xl border text-[11px] sm:text-xs font-bold leading-tight transition cursor-pointer ${
                        audience === opt.id
                          ? 'bg-sky-400 border-sky-400 text-slate-950'
                          : isLight
                            ? 'bg-[#F3FAFF] border-sky-200 text-slate-600'
                            : 'bg-[#0A192F] border-sky-900/70 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className={`p-4 pb-safe border-t ${activeThemeObj.border} flex gap-3`}>
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setError('');
                }}
                className={`flex-1 min-h-[44px] py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  isLight ? 'border-sky-200 hover:bg-sky-50' : 'border-sky-900/70 hover:bg-[#0A192F]'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || (mediaType === 'text' && !storyText.trim()) || (mediaType === 'image' && !storyImage)}
                className="flex-1 min-h-[44px] py-2.5 bg-sky-400 hover:bg-sky-300 text-xs font-bold text-slate-950 rounded-xl disabled:opacity-40 cursor-pointer"
              >
                {loading ? 'Publishing...' : 'Share Story'}
              </button>
            </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Story Viewer: full-bleed on Mobile, framed theater card on PC */}
      <AnimatePresence>
        {activeStoryIdx !== null && activeStory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="relative w-full h-full sm:max-w-sm sm:h-[90dvh] sm:max-h-[760px] bg-black sm:border sm:border-sky-900/70 rounded-none sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col justify-between"
            onMouseDown={() => setIsPaused(true)}
            onMouseUp={() => setIsPaused(false)}
            onTouchStart={() => setIsPaused(true)}
            onTouchEnd={() => setIsPaused(false)}
          >
            {/* Story Background / Media */}
            {activeStory.mediaType === 'text' ? (
              <div
                className={`absolute inset-0 bg-gradient-to-tr ${activeStory.background || STORY_GRADIENTS[0]} flex items-center justify-center p-8 text-center`}
              >
                <p className="text-xl font-bold text-white leading-relaxed break-words">
                  <KonnectText text={activeStory.text} />
                </p>
              </div>
            ) : (
              <div className="absolute inset-0 bg-black">
                <img src={activeStory.mediaUrl} alt="Story" className="w-full h-full object-contain" />
                {activeStory.text && (
                  <div className="absolute bottom-20 inset-x-0 p-4 text-center bg-black/55 backdrop-blur-xs">
                    <p className="text-sm font-medium text-white leading-relaxed">
                      <KonnectText text={activeStory.text} />
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Progress Bars */}
            <div className="relative z-20 p-3 space-y-2.5 bg-gradient-to-b from-black/70 to-transparent">
              <div className="flex gap-1">
                {activeStoryFeed.map((s, i) => (
                  <div key={s.id} className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all duration-75"
                      style={{
                        width: i < activeStoryIdx ? '100%' : i === activeStoryIdx ? `${progress}%` : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={activeStory.photoURL || avatarFallback}
                    alt={activeStory.displayName}
                    className="w-8 h-8 rounded-full object-cover border border-white/30"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      <KonnectText text={activeStory.displayName} />
                    </p>
                    <p className="text-[11px] text-white/75 font-mono tabular-nums">
                      {formatTimeAgo(activeStory.timestamp)} · {formatTimeLeft(activeStory.timestamp)}
                      {isPaused ? ' · Paused' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {activeStory.userId === profile.uid && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteStory(activeStory.id);
                      }}
                      className="min-h-[40px] min-w-[40px] p-2 bg-black/40 hover:bg-rose-600 text-white rounded-full flex items-center justify-center transition cursor-pointer"
                      title="Delete story"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveStoryIdx(null);
                      setActiveFeedIds([]);
                    }}
                    className="min-h-[40px] min-w-[40px] p-2 bg-black/40 hover:bg-black/70 text-white rounded-full flex items-center justify-center transition cursor-pointer"
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Tap Navigation Zones */}
            <div className="absolute inset-0 z-10 flex">
              <button
                type="button"
                aria-label="Previous story"
                onClick={handlePrevStory}
                className="w-1/3 h-full cursor-pointer bg-transparent flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition"
              >
                {activeStoryIdx > 0 && (
                  <span className="p-1.5 rounded-full bg-black/40 text-white">
                    <ChevronLeft className="w-4 h-4" />
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-label="Next story"
                onClick={handleNextStory}
                className="w-2/3 h-full cursor-pointer bg-transparent flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition"
              >
                <span className="p-1.5 rounded-full bg-black/40 text-white">
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            </div>

            {/* Bottom Action Bar */}
            <div className="relative z-20 p-3 pb-safe bg-gradient-to-t from-black/80 to-transparent">
              {activeStory.userId === profile.uid ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fetchViewerProfiles(activeStory.viewers || []);
                    }}
                    className="px-4 py-2 bg-white/15 hover:bg-white/25 backdrop-blur-xs rounded-full text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span className="tabular-nums">{activeStory.viewers?.length || 0} Views</span>
                  </button>
                </div>
              ) : (
                onReplyToStory && (
                  <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-center gap-2">
                      {['❤️', '🔥', '😂', '👏', '😮'].map((em) => (
                        <button
                          key={em}
                          type="button"
                          disabled={sendingReply}
                          onClick={() => handleQuickEmojiReply(em)}
                          className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-base flex items-center justify-center transition hover:scale-110 cursor-pointer disabled:opacity-40"
                          title={`React ${em}`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <form onSubmit={handleSendQuickReply} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onFocus={() => setIsPaused(true)}
                        onBlur={() => setIsPaused(false)}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={`Reply to ${activeStory.displayName.split(' ')[0]}...`}
                        className="flex-1 px-3.5 py-2 rounded-full bg-white/15 border border-white/25 text-xs text-white placeholder-white/60 focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="p-2 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-full disabled:opacity-40 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )
              )}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Viewers List Modal */}
      <AnimatePresence>
        {showViewers && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={`w-full max-w-xs ${activeThemeObj.card} border ${activeThemeObj.border} rounded-2xl p-4 flex flex-col shadow-xl max-h-80`}
            >
              <div className="flex justify-between items-center mb-3">
                <h4 className="font-display font-bold text-xs">Story Viewers</h4>
                <button
                  onClick={() => setShowViewers(false)}
                  className={`p-1 rounded-lg cursor-pointer ${isLight ? 'hover:bg-sky-50' : 'hover:bg-[#0A192F]'}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
                {viewerProfiles.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">No views yet.</p>
                ) : (
                  viewerProfiles.map((p) => (
                    <div
                      key={p.uid}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border ${activeThemeObj.border}`}
                    >
                      <img src={p.photoURL || avatarFallback} alt={p.displayName} className="w-7 h-7 rounded-full object-cover" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          <KonnectText text={p.displayName} />
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          @<KonnectText text={p.username} />
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

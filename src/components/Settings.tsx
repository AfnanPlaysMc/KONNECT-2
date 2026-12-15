import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  Palette,
  Volume2,
  User,
  EyeOff,
  Check,
  Ban,
  AlertCircle,
  Upload,
  Sparkles,
  Eye,
  LogOut,
  ArrowLeft,
  Contact,
  Download,
  Trash2,
  Bell,
  Snowflake,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, updateDoc, getDocs, collection, query, where, getDoc } from 'firebase/firestore';
import { UserProfile, THEMES, NOTIFICATION_SOUNDS, isThemeLight, resolveTheme } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import GoogleContactsView from './GoogleContactsView';
import { KonnectText } from './AppLogo';
import { compressImageFile } from '../lib/imageUtils';
import { syncOxaWinterAnnouncement } from '../lib/winterAnnouncement';

// @ts-ignore
import bannerStudioLight from '../assets/images/banner_studio_light_1795956800893.jpg';
// @ts-ignore
import bannerStudioDark from '../assets/images/banner_studio_dark_1795956801909.jpg';
// @ts-ignore
import avatarPresetOne from '../assets/images/avatar_preset_one_1795956801740.jpg';

interface SettingsProps {
  profile: UserProfile;
  onUpdateProfile: (updated: UserProfile) => void;
  onClose: () => void;
  initialTab?: 'profile' | 'theme' | 'privacy' | 'sounds' | 'contacts';
}

export default function Settings({ profile, onUpdateProfile, onClose, initialTab = 'profile' }: SettingsProps) {
  const [activeTab, setActiveTab] = useState<'profile' | 'theme' | 'privacy' | 'sounds' | 'contacts'>(initialTab);
  const activeThemeObj = resolveTheme(profile.theme);
  const isLight = isThemeLight(profile.theme);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio || '');
  const [customStatus, setCustomStatus] = useState(profile.customStatus || '');
  const [pfp, setPfp] = useState(profile.photoURL || avatarPresetOne);
  const [banner, setBanner] = useState(profile.bannerURL || (isLight ? bannerStudioLight : bannerStudioDark));

  const [stealthMode, setStealthMode] = useState(profile.stealthMode);
  const [readReceipts, setReadReceipts] = useState(profile.readReceipts);
  const [winterEffects, setWinterEffects] = useState(profile.winterEffects !== false);
  const [blockedProfiles, setBlockedProfiles] = useState<UserProfile[]>([]);
  const [closeFriendsProfiles, setCloseFriendsProfiles] = useState<UserProfile[]>([]);

  const [soundContacts, setSoundContacts] = useState<{ id: string; name: string; sound: string }[]>([]);
  const [selectedContactForSound, setSelectedContactForSound] = useState<string>('');
  const [selectedSoundId, setSelectedSoundId] = useState<string>('default');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    fetchPrivacyData();
  }, [profile.uid, profile.blockedUsers?.length, profile.closeFriends?.length]);

  const fetchPrivacyData = async () => {
    try {
      if (profile.blockedUsers?.length) {
        const list: UserProfile[] = [];
        for (const uid of profile.blockedUsers) {
          const d = await getDoc(doc(db, 'profiles', uid));
          if (d.exists()) list.push(d.data() as UserProfile);
        }
        setBlockedProfiles(list);
      } else {
        setBlockedProfiles([]);
      }

      if (profile.closeFriends?.length) {
        const list: UserProfile[] = [];
        for (const uid of profile.closeFriends) {
          const d = await getDoc(doc(db, 'profiles', uid));
          if (d.exists()) list.push(d.data() as UserProfile);
        }
        setCloseFriendsProfiles(list);
      } else {
        setCloseFriendsProfiles([]);
      }

      const qSnap = await getDocs(collection(db, 'profiles'));
      const activeContacts: { id: string; name: string; sound: string }[] = [];
      qSnap.forEach((d) => {
        const p = d.data() as UserProfile;
        if (p.uid !== profile.uid && !profile.blockedUsers?.includes(p.uid)) {
          const assignedSound = profile.notificationSounds?.[p.uid] || 'default';
          activeContacts.push({ id: p.uid, name: p.displayName, sound: assignedSound });
        }
      });
      setSoundContacts(activeContacts);
    } catch (e) {
      console.warn('Could not fetch settings privacy data:', e);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');

    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (cleanUsername.length < 3) {
      setError('Handle must be at least 3 characters.');
      setLoading(false);
      return;
    }

    try {
      if (cleanUsername !== profile.username) {
        const q = query(collection(db, 'profiles'), where('username', '==', cleanUsername));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          throw new Error('This handle is already taken.');
        }
      }

      const updated: UserProfile = {
        ...profile,
        displayName: displayName.trim(),
        username: cleanUsername,
        bio: bio.trim(),
        customStatus: customStatus.trim(),
        photoURL: pfp,
        bannerURL: banner,
      };

      await updateDoc(doc(db, 'profiles', profile.uid), {
        displayName: updated.displayName,
        username: updated.username,
        bio: updated.bio,
        customStatus: updated.customStatus || '',
        photoURL: updated.photoURL,
        bannerURL: updated.bannerURL,
      });

      onUpdateProfile(updated);
      setMessage('Profile saved.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save profile.');
    } finally {
      setLoading(false);
    }
  };

  const selectTheme = async (themeId: string) => {
    const updated = { ...profile, theme: themeId };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { theme: themeId });
      onUpdateProfile(updated);
      const found = THEMES.find((t) => t.id === themeId);
      setMessage(`Theme updated to ${found?.name || themeId}.`);
    } catch {
      setError('Failed to update theme.');
    }
  };

  const updateCustomBackground = async (bgUrl: string | null) => {
    const updated = { ...profile, customBackground: bgUrl || '' };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { customBackground: bgUrl || '' });
      onUpdateProfile(updated);
      setMessage(bgUrl ? 'Chat wallpaper updated.' : 'Chat wallpaper reset.');
    } catch {
      setError('Failed to update wallpaper.');
    }
  };

  const toggleStealth = async () => {
    const next = !stealthMode;
    setStealthMode(next);
    const updated = { ...profile, stealthMode: next };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { stealthMode: next });
      onUpdateProfile(updated);
    } catch {
      setStealthMode(!next);
    }
  };

  const toggleReadReceipts = async () => {
    const next = !readReceipts;
    setReadReceipts(next);
    const updated = { ...profile, readReceipts: next };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { readReceipts: next });
      onUpdateProfile(updated);
    } catch {
      setReadReceipts(!next);
    }
  };

  const toggleWinterEffects = async () => {
    const next = !winterEffects;
    setWinterEffects(next);
    localStorage.setItem('konnect_winter_effects', String(next));
    const updated = { ...profile, winterEffects: next };
    onUpdateProfile(updated);
    setMessage(next ? 'KONNECT WINTER effects enabled.' : 'KONNECT WINTER effects turned off.');
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { winterEffects: next });
    } catch {
      setError('Could not sync Winter effects preference.');
    }
  };

  const unblockUser = async (uid: string) => {
    const nextBlocked = profile.blockedUsers.filter((id) => id !== uid);
    const updated = { ...profile, blockedUsers: nextBlocked };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { blockedUsers: nextBlocked });
      onUpdateProfile(updated);
      setBlockedProfiles((prev) => prev.filter((p) => p.uid !== uid));
      setMessage('User unblocked.');
    } catch {
      setError('Failed to unblock user.');
    }
  };

  const removeCloseFriend = async (uid: string) => {
    const nextFriends = profile.closeFriends.filter((id) => id !== uid);
    const updated = { ...profile, closeFriends: nextFriends };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { closeFriends: nextFriends });
      onUpdateProfile(updated);
      setCloseFriendsProfiles((prev) => prev.filter((p) => p.uid !== uid));
    } catch {
      setError('Failed to update Close Konnections.');
    }
  };

  const playDemoSound = (soundId: string) => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      const now = audioCtx.currentTime;
      gainNode.gain.setValueAtTime(0, now);
      gainNode.gain.linearRampToValueAtTime(0.25, now + 0.04);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

      if (soundId === 'chime') {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.45);
      } else if (soundId === 'glass') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(987.77, now);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (soundId === 'pop') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (soundId === 'retro') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(880, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (soundId === 'synth') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.38);
      } else {
        osc.frequency.setValueAtTime(440, now);
        osc.start(now);
        osc.stop(now + 0.22);
      }
    } catch {}
  };

  const saveCustomSound = async () => {
    if (!selectedContactForSound) return;
    const currentSounds = { ...(profile.notificationSounds || {}) };
    currentSounds[selectedContactForSound] = selectedSoundId;

    const updated = { ...profile, notificationSounds: currentSounds };
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { notificationSounds: currentSounds });
      onUpdateProfile(updated);
      setMessage('Notification sound saved.');
      playDemoSound(selectedSoundId);
      fetchPrivacyData();
    } catch {
      setError('Failed to save sound preference.');
    }
  };

  const handlePfpUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.8);
      setPfp(compressed);
    } catch (err: any) {
      setError(err?.message || 'Could not process image.');
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1080, 0.78);
      setBanner(compressed);
    } catch (err: any) {
      setError(err?.message || 'Could not process banner.');
    }
  };

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1200, 0.75);
      await updateCustomBackground(compressed);
    } catch (err: any) {
      setError(err?.message || 'Could not apply wallpaper.');
    }
  };

  const handleExportProfileBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      app: 'Konnect by Oxa Studios',
      profile: {
        uid: profile.uid,
        displayName: profile.displayName,
        username: profile.username,
        bio: profile.bio,
        phoneNumber: profile.phoneNumber,
        theme: profile.theme,
        stealthMode: profile.stealthMode,
        readReceipts: profile.readReceipts,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `konnect_${profile.username}_backup.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMessage('Profile backup exported as JSON.');
  };

  const handleClearLocalAiCache = () => {
    localStorage.removeItem(`konnect_local_messages_orion-ai_${profile.uid}`);
    localStorage.removeItem(`konnect_local_chat_orion-ai_${profile.uid}`);
    localStorage.removeItem(`konnect_local_messages_oxa-studios_${profile.uid}`);
    localStorage.removeItem(`konnect_local_chat_oxa-studios_${profile.uid}`);
    syncOxaWinterAnnouncement(profile.uid);
    setMessage('Cleared local AI cache and refreshed Winter announcements.');
  };

  const handleTestNotification = async () => {
    playDemoSound(selectedSoundId || 'default');
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }
      if (Notification.permission === 'granted') {
        try {
          new Notification('Konnect by Oxa Studios', {
            body: 'Notifications and custom alert tones are working.',
          });
        } catch {}
      }
    }
    setMessage('Test notification tone played.');
  };

  const navItems: Array<{ id: 'profile' | 'theme' | 'privacy' | 'sounds' | 'contacts'; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
    { id: 'theme', label: 'Theme', icon: <Palette className="w-4 h-4" /> },
    { id: 'privacy', label: 'Privacy', icon: <Shield className="w-4 h-4" /> },
    { id: 'sounds', label: 'Sounds', icon: <Volume2 className="w-4 h-4" /> },
    { id: 'contacts', label: 'Kontacts', icon: <Contact className="w-4 h-4" /> },
  ];

  const inputSurface = isLight
    ? 'bg-[#F3FAFF] border-sky-200 text-slate-900 focus:border-sky-400'
    : 'bg-black border-sky-900/70 text-white focus:border-sky-400';

  const cardSurface = isLight
    ? 'bg-[#F3FAFF] border-sky-200'
    : 'bg-[#0A192F] border-sky-900/70';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-0 md:p-6"
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className={`w-full md:max-w-4xl h-full md:h-[640px] ${activeThemeObj.card} border-0 md:border ${activeThemeObj.border} rounded-none md:rounded-2xl overflow-hidden flex flex-col md:flex-row shadow-2xl ${activeThemeObj.text}`}
      >
        {/* MOBILE TOP BAR + TAB STRIP (< md) */}
        <div
          className={`md:hidden border-b flex-shrink-0 ${activeThemeObj.border} ${
            isLight ? 'bg-white' : 'bg-[#050C18]'
          }`}
        >
          <div className="h-14 px-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                onClick={onClose}
                className={`min-h-[42px] min-w-[42px] rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLight ? 'border-sky-200 bg-sky-100/70 text-sky-700' : 'border-sky-900/70 bg-[#0A192F] text-sky-300'
                }`}
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0 flex-1">
                <h3 className="font-display font-bold text-sm truncate">Settings</h3>
                <p className="text-[11px] text-slate-500 truncate">KONNECT WINTER · Oxa Studios</p>
              </div>
            </div>
            <button
              onClick={() => setConfirmLogout(true)}
              type="button"
              className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer shrink-0 whitespace-nowrap ${
                isLight
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : 'bg-rose-500/10 border-rose-500/25 text-rose-400'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          <div className="px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMessage('');
                    setError('');
                  }}
                  className={`flex-shrink-0 min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-sky-400 text-slate-950 font-bold shadow-sm'
                      : isLight
                        ? 'bg-[#F3FAFF] text-slate-600 border border-sky-200'
                        : 'bg-black text-slate-300 border border-sky-900/70'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* PC LEFT CATEGORY NAVIGATION (md+) */}
        <div
          className={`hidden md:flex w-60 border-r ${activeThemeObj.border} p-4 flex-col justify-between gap-3 flex-shrink-0 ${
            isLight ? 'bg-[#F3FAFF]' : 'bg-black'
          }`}
        >
          <div className="flex flex-col gap-1.5">
            <div className="px-2 pb-3 mb-1 border-b border-inherit">
              <span className="text-sm font-display font-bold tracking-tight block">Settings</span>
              <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                Powered by & made in SPARK™ ENGINE By Oxa Studios
              </span>
            </div>

            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMessage('');
                    setError('');
                  }}
                  className={`relative w-full text-left px-3 py-2.5 text-xs font-semibold rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? isLight
                        ? 'text-slate-950 font-bold'
                        : 'text-sky-300'
                      : isLight
                        ? 'text-slate-600 hover:bg-sky-100/70 hover:text-sky-700'
                        : 'text-slate-400 hover:bg-[#0A192F] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="settings-desktop-tab"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className={`absolute inset-0 rounded-xl ${
                        isLight ? 'bg-sky-400 shadow-sm' : 'bg-sky-400/15 border border-sky-400/40'
                      }`}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5">
                    {item.icon}
                    <span>
                      {item.id === 'theme' ? 'Appearance & Theme' : item.id === 'contacts' ? 'Kontacts & Invites' : item.label}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setConfirmLogout(true)}
            type="button"
            className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer border ${
              isLight
                ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/25 text-rose-400'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Settings Panel */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className={`hidden md:flex justify-between items-center px-6 py-4 border-b ${activeThemeObj.border}`}>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base truncate">
                {activeTab === 'profile' && 'Profile Identity'}
                {activeTab === 'theme' && 'White & Light Blue / Black & Light Blue Themes'}
                {activeTab === 'privacy' && 'Privacy & Stealth'}
                {activeTab === 'sounds' && 'Notification Sounds'}
                {activeTab === 'contacts' && 'Kontacts & Invites'}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                <KonnectText text="Personalize your Konnect workspace" />
              </p>
            </div>
            <button
              onClick={onClose}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                isLight
                  ? 'border-sky-200 hover:bg-sky-50 text-slate-600'
                  : 'border-sky-900/70 hover:bg-[#0A192F] text-slate-300'
              }`}
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar">
            {message && (
              <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-emerald-600 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
                <Check className="w-4 h-4 flex-shrink-0" />
                <span>{message}</span>
              </div>
            )}

            {error && (
              <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-600 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {activeTab === 'profile' && (
              <form onSubmit={handleUpdateProfile} className="space-y-4">
                <div className={`relative group rounded-xl overflow-hidden h-28 border ${activeThemeObj.border} ${isLight ? 'bg-sky-50' : 'bg-[#0A192F]'}`}>
                  <img src={banner} alt="Banner" className="w-full h-full object-cover" />
                  <label className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition cursor-pointer text-xs font-semibold gap-1.5 text-white">
                    <Upload className="w-3.5 h-3.5" /> Change Banner
                    <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
                  </label>

                  <div className="absolute bottom-2.5 left-4">
                    <label className="relative block w-14 h-14 rounded-full border-2 border-white dark:border-black overflow-hidden group bg-slate-700 shadow-md cursor-pointer">
                      <img src={pfp} alt="Avatar" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition">
                        <Upload className="w-3.5 h-3.5 text-white" />
                      </div>
                      <input type="file" accept="image/*" className="hidden" onChange={handlePfpUpload} />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Display Name</label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Handle</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 text-slate-400 text-sm font-mono">@</span>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                        className={`w-full pl-8 pr-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${inputSurface}`}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Status Mood</label>
                  <input
                    type="text"
                    maxLength={48}
                    value={customStatus}
                    onChange={(e) => setCustomStatus(e.target.value)}
                    placeholder="Available, Focusing, In Studio..."
                    className={`w-full px-3.5 py-2 rounded-xl border text-xs focus:outline-none ${inputSurface}`}
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {['Available', 'In Studio', 'Focusing', 'On a Call', 'Away'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCustomStatus(preset)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                          customStatus === preset
                            ? 'bg-sky-400 border-sky-400 text-slate-950'
                            : isLight
                              ? 'bg-[#F3FAFF] border-sky-200 text-slate-600 hover:border-sky-400'
                              : 'bg-black border-sky-900/70 text-slate-300 hover:border-sky-400/50'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Bio</label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={2}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none resize-none ${inputSurface}`}
                  />
                </div>

                {profile.phoneNumber && (
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span>Linked Number:</span>
                    <span className="font-mono font-medium">{profile.phoneNumber}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-sky-400 hover:bg-sky-300 text-xs font-bold text-slate-950 rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Saving Changes...' : 'Save Profile'}
                </button>

                <div className={`pt-4 border-t ${activeThemeObj.border} flex flex-wrap gap-2.5`}>
                  <button
                    type="button"
                    onClick={handleExportProfileBackup}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-[#F3FAFF] hover:bg-sky-100/70 border-sky-200 text-slate-700'
                        : 'bg-[#0A192F] hover:border-sky-400/40 border-sky-900/70 text-slate-200'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    <span>Export Backup</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearLocalAiCache}
                    className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-[#F3FAFF] hover:bg-sky-100/70 border-sky-200 text-slate-700'
                        : 'bg-[#0A192F] hover:border-sky-400/40 border-sky-900/70 text-slate-200'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>Clear AI Cache</span>
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'theme' && (
              <div className="space-y-6">
                <div>
                  <h4 className="text-xs font-semibold text-slate-500 mb-3">Choose Theme</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {THEMES.map((th) => {
                      const active = activeThemeObj.id === th.id;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => selectTheme(th.id)}
                          className={`p-4 rounded-xl text-left border transition cursor-pointer ${th.bg} ${
                            active
                              ? 'border-sky-400 ring-2 ring-sky-400/35'
                              : isLight
                                ? 'border-sky-200 hover:border-sky-400'
                                : 'border-sky-900/70 hover:border-sky-400/60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className={`font-display font-bold text-sm ${th.isLight ? 'text-slate-900' : 'text-white'}`}>
                              {th.name}
                            </span>
                            {active && (
                              <span className="p-0.5 bg-sky-400 text-slate-950 rounded-full">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs ${th.isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              {th.isLight ? 'Clean white & light sky blue' : 'Deep black & glowing light blue'}
                            </span>
                            <span className="ml-auto flex items-center gap-1">
                              <span className={`w-3.5 h-3.5 rounded-full border ${th.isLight ? 'bg-white border-sky-200' : 'bg-black border-sky-800'}`} />
                              <span className="w-3.5 h-3.5 rounded-full bg-sky-400" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* KONNECT WINTER Effects Toggle */}
                <div className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${cardSurface}`}>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold flex items-center gap-1.5">
                      <Snowflake className="w-4 h-4 text-sky-400 flex-shrink-0" />
                      <span>KONNECT WINTER Effects</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Show falling snow, frosty accents, snowmen, and the holiday Santa hat on the main menu & sign-in logo.
                    </p>
                  </div>
                  <button
                    onClick={toggleWinterEffects}
                    type="button"
                    aria-label="Toggle KONNECT WINTER Effects"
                    className={`w-12 h-6 rounded-full p-0.5 transition cursor-pointer flex-shrink-0 ${
                      winterEffects ? 'bg-sky-400' : isLight ? 'bg-sky-200' : 'bg-sky-950'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        winterEffects ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className={`border-t pt-5 ${activeThemeObj.border}`}>
                  <h4 className="text-xs font-semibold text-slate-500 mb-1">Chat Wallpaper</h4>
                  <p className="text-xs text-slate-500 mb-3">Choose a studio wallpaper or upload your own image.</p>

                  <div className="grid grid-cols-2 gap-3 mb-3">
                    {[
                      { name: 'Light Studio', url: bannerStudioLight },
                      { name: 'Dark Studio', url: bannerStudioDark },
                    ].map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => updateCustomBackground(preset.url)}
                        className={`relative h-16 rounded-xl overflow-hidden border transition cursor-pointer ${
                          profile.customBackground === preset.url
                            ? 'border-sky-400 ring-2 ring-sky-400/30'
                            : activeThemeObj.border
                        }`}
                      >
                        <img src={preset.url} alt={preset.name} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                          <span className="text-xs font-semibold text-white">{preset.name}</span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2.5">
                    <label
                      className={`flex-1 py-2.5 px-3 border rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        isLight
                          ? 'bg-[#F3FAFF] hover:bg-sky-100/70 border-sky-200 text-slate-700'
                          : 'bg-[#0A192F] hover:border-sky-400/40 border-sky-900/70 text-slate-200'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      <span>Upload Wallpaper</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleWallpaperUpload} />
                    </label>

                    {profile.customBackground && (
                      <button
                        type="button"
                        onClick={() => updateCustomBackground(null)}
                        className="py-2.5 px-4 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-500 text-xs font-semibold rounded-xl transition cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'privacy' && (
              <div className="space-y-5">
                <div className={`space-y-4 p-4 rounded-2xl border ${cardSurface}`}>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-semibold flex items-center gap-1.5">
                        <EyeOff className="w-4 h-4 text-sky-400" /> Stealth Mode
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">Hide your online indicator and last active status.</p>
                    </div>
                    <button
                      onClick={toggleStealth}
                      type="button"
                      className={`w-10 h-5 rounded-full p-0.5 transition cursor-pointer ${
                        stealthMode ? 'bg-sky-400' : isLight ? 'bg-sky-200' : 'bg-sky-950'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full bg-white transition-transform ${stealthMode ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  <div className={`border-t ${activeThemeObj.border}`} />

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-semibold flex items-center gap-1.5">
                        <Eye className="w-4 h-4 text-sky-400" /> Read Receipts
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">Show and receive light-blue checkmarks when messages are read.</p>
                    </div>
                    <button
                      onClick={toggleReadReceipts}
                      type="button"
                      className={`w-10 h-5 rounded-full p-0.5 transition cursor-pointer ${
                        readReceipts ? 'bg-sky-400' : isLight ? 'bg-sky-200' : 'bg-sky-950'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full bg-white transition-transform ${readReceipts ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold mb-2 flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-rose-500" /> Blocked Accounts ({blockedProfiles.length})
                  </h4>
                  {blockedProfiles.length === 0 ? (
                    <p className={`text-xs text-slate-500 p-3 rounded-xl border ${activeThemeObj.border}`}>
                      No blocked users.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-36 overflow-y-auto custom-scrollbar">
                      {blockedProfiles.map((b) => (
                        <div
                          key={b.uid}
                          className={`flex items-center justify-between p-2.5 rounded-xl border ${activeThemeObj.border}`}
                        >
                          <div className="flex items-center gap-2.5">
                            <img src={b.photoURL || avatarPresetOne} alt={b.displayName} className="w-7 h-7 rounded-full object-cover" />
                            <span className="text-xs font-medium">
                              <KonnectText text={`${b.displayName} (@${b.username})`} />
                            </span>
                          </div>
                          <button
                            onClick={() => unblockUser(b.uid)}
                            className="text-xs bg-sky-400/15 hover:bg-sky-400/25 text-sky-500 dark:text-sky-400 px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                          >
                            Unblock
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Close Konnections ({closeFriendsProfiles.length})
                  </h4>
                  {closeFriendsProfiles.length === 0 ? (
                    <p className={`text-xs text-slate-500 p-3 rounded-xl border ${activeThemeObj.border}`}>
                      No close Konnections selected yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-36 overflow-y-auto custom-scrollbar">
                      {closeFriendsProfiles.map((f) => (
                        <div
                          key={f.uid}
                          className={`flex items-center justify-between p-2.5 rounded-xl border ${activeThemeObj.border}`}
                        >
                          <div className="flex items-center gap-2.5">
                            <img src={f.photoURL || avatarPresetOne} alt={f.displayName} className="w-7 h-7 rounded-full object-cover" />
                            <span className="text-xs font-medium">
                              <KonnectText text={f.displayName} />
                            </span>
                          </div>
                          <button
                            onClick={() => removeCloseFriend(f.uid)}
                            className="text-xs bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'sounds' && (
              <div className="space-y-5">
                <div className={`p-4 rounded-2xl border space-y-4 ${cardSurface}`}>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">Select Kontact</label>
                    <select
                      value={selectedContactForSound}
                      onChange={(e) => {
                        setSelectedContactForSound(e.target.value);
                        const cont = soundContacts.find((sc) => sc.id === e.target.value);
                        if (cont) setSelectedSoundId(cont.sound);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl border text-xs focus:outline-none ${
                        isLight ? 'bg-white border-sky-200 text-slate-900 focus:border-sky-400' : 'bg-black border-sky-900/70 text-white focus:border-sky-400'
                      }`}
                    >
                      <option value="">Choose a Kontact...</option>
                      {soundContacts.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name} ({sc.sound})
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedContactForSound && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1.5">Assign Tone</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {NOTIFICATION_SOUNDS.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedSoundId(s.id);
                              playDemoSound(s.id);
                            }}
                            className={`p-2.5 rounded-xl border text-xs font-semibold text-left flex items-center justify-between transition cursor-pointer ${
                              selectedSoundId === s.id
                                ? 'bg-sky-400/15 border-sky-400 text-sky-600 dark:text-sky-300'
                                : isLight
                                  ? 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                                  : 'bg-black border-sky-900/70 text-slate-300 hover:border-sky-400/50'
                            }`}
                          >
                            <span>{s.name}</span>
                            <span className="text-[10px] opacity-70">Preview</span>
                          </button>
                        ))}
                      </div>

                      <button
                        onClick={saveCustomSound}
                        className="w-full mt-4 py-2.5 bg-sky-400 hover:bg-sky-300 text-xs font-bold text-slate-950 rounded-xl transition cursor-pointer"
                      >
                        Save Sound for Kontact
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl border border-sky-400/30 bg-sky-400/10 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 leading-relaxed text-sky-700 dark:text-sky-300">
                  <div className="flex items-start gap-2.5">
                    <Volume2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>Custom tones play automatically when your chosen Kontacts send messages or start calls.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestNotification}
                    className="px-3.5 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Test Alert</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'contacts' && <GoogleContactsView isLight={isLight} activeThemeObj={activeThemeObj} />}
          </div>
        </div>
      </motion.div>

      {/* In-app Sign-Out Confirmation Modal */}
      <AnimatePresence>
        {confirmLogout && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className={`w-full max-w-xs p-5 rounded-2xl border shadow-xl ${
                isLight ? 'bg-white border-sky-200 text-slate-900' : 'bg-[#050C18] border-sky-900/70 text-slate-100'
              }`}
            >
              <h4 className="font-display font-bold text-sm">
                <KonnectText text="Sign out of Konnect?" />
              </h4>
              <p className="text-xs text-slate-500 mt-1">You can sign back in anytime using your Google account.</p>
              <div className="flex gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={() => setConfirmLogout(false)}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                    isLight ? 'border-sky-200 hover:bg-sky-50' : 'border-sky-900/70 hover:bg-[#0A192F]'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    setConfirmLogout(false);
                    onClose();
                  }}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

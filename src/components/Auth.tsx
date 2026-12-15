import React, { useState, useEffect } from 'react';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc, query, collection, where, getDocs } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../types';
import { ArrowRight, Upload, Sun, Moon, ShieldCheck, MessageSquare, Video, Film, Snowflake } from 'lucide-react';
import { AppLogo, KonnectText } from './AppLogo';
import { WinterOverlay, WinterSnowBackdrop, WinterSnowmanIllustration } from './WinterOverlay';
import { setGoogleAccessToken } from '../googleTokenStore';
import { compressImageFile } from '../lib/imageUtils';

// @ts-ignore
import avatarPresetOne from '../assets/images/avatar_preset_one_1795956801740.jpg';
// @ts-ignore
import avatarPresetTwo from '../assets/images/avatar_preset_two_1795956801203.jpg';
// @ts-ignore
import oxaStudiosLogo from '../assets/images/oxa_studios_logo_1795956801452.jpg';
// @ts-ignore
import bannerStudioLight from '../assets/images/banner_studio_light_1795956800893.jpg';
// @ts-ignore
import bannerStudioDark from '../assets/images/banner_studio_dark_1795956801909.jpg';

interface AuthProps {
  onAuthSuccess: (profile: UserProfile) => void;
}

export default function Auth({ onAuthSuccess }: AuthProps) {
  const [darkUi, setDarkUi] = useState<boolean>(() => {
    const saved = localStorage.getItem('konnect_auth_dark');
    return saved !== null ? saved === 'true' : true;
  });
  const [winterEnabled] = useState<boolean>(
    () => localStorage.getItem('konnect_winter_effects') !== 'false'
  );

  useEffect(() => {
    localStorage.setItem('konnect_auth_dark', String(darkUi));
    if (darkUi) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkUi]);

  // First-time Google profile setup state
  const [onboarding, setOnboarding] = useState(false);
  const [tempProfile, setTempProfile] = useState<{ uid: string; email?: string }>({ uid: '' });
  const [username, setUsername] = useState('');
  const [profileName, setProfileName] = useState('');
  const [selectedPfp, setSelectedPfp] = useState<string>(avatarPresetOne);
  const [selectedBanner, setSelectedBanner] = useState<string>(darkUi ? bannerStudioDark : bannerStudioLight);
  const [bio, setBio] = useState('Hey there! I am using Konnect.');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const avatarPresets = [avatarPresetOne, avatarPresetTwo, oxaStudiosLogo];
  const bannerPresets = [bannerStudioDark, bannerStudioLight];

  const checkUserProfile = async (uid: string) => {
    try {
      const docRef = doc(db, 'profiles', uid);
      let docSnap;
      try {
        docSnap = await getDoc(docRef);
      } catch (e) {
        handleFirestoreError(e, OperationType.GET, `profiles/${uid}`);
      }
      if (docSnap && docSnap.exists()) {
        const data = docSnap.data() as UserProfile;
        onAuthSuccess(data);
        return;
      }

      const user = auth.currentUser;
      setTempProfile({
        uid,
        email: user?.email || '',
      });
      setProfileName(user?.displayName || 'New User');
      setBio('Hey there! I am using Konnect.');
      const baseHandle = user?.email ? user.email.split('@')[0] : `user_${uid.slice(0, 6)}`;
      setUsername(baseHandle.toLowerCase().replace(/[^a-z0-9_]/g, '') || `user_${uid.slice(0, 6)}`);
      if (user?.photoURL) {
        setSelectedPfp(user.photoURL);
      }
      setOnboarding(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to load user profile.');
    }
  };

  const handleGoogleAuth = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setGoogleAccessToken(credential.accessToken);
      }
      await checkUserProfile(result.user.uid);
    } catch (err: any) {
      const code = err?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in was closed before completing.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(`Authorize "${host}" in Authentication settings to sign in from this preview URL.`);
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/disallowed-useragent' ||
        err?.message?.includes('popup')
      ) {
        setError('Popups were blocked by your browser. Allow popups for this site and try again.');
      } else {
        setError(err?.message || 'Google Sign-In failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const checkUsernameAvailability = async (uname: string): Promise<boolean> => {
    const targetUid = tempProfile.uid || auth.currentUser?.uid;
    if (!targetUid) return true;
    try {
      const q = query(collection(db, 'profiles'), where('username', '==', uname.trim().toLowerCase()));
      const querySnap = await getDocs(q);
      if (querySnap.empty) return true;
      let available = true;
      querySnap.forEach((docSnap) => {
        if (docSnap.id !== targetUid) available = false;
      });
      return available;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'profiles (username check)');
      return false;
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (cleanUsername.length < 3) {
      setError('Handle must be at least 3 characters.');
      setLoading(false);
      return;
    }
    if (!profileName.trim()) {
      setError('Please enter your display name.');
      setLoading(false);
      return;
    }

    const activeUid = tempProfile.uid || auth.currentUser?.uid;
    if (!activeUid) {
      setError('Session expired. Please sign in again.');
      setLoading(false);
      return;
    }

    try {
      const isAvailable = await checkUsernameAvailability(cleanUsername);
      if (!isAvailable) {
        throw new Error('This handle is already taken. Try adding a number or initial.');
      }

      const newProfile: UserProfile = {
        uid: activeUid,
        displayName: profileName.trim(),
        username: cleanUsername,
        email: tempProfile.email || auth.currentUser?.email || '',
        phoneNumber: '',
        photoURL: selectedPfp,
        bannerURL: selectedBanner,
        bio: bio.trim() || 'Hey there! I am using Konnect.',
        authMethod: 'google',
        blockedUsers: [],
        closeFriends: [],
        customList: [],
        theme: darkUi ? 'black-blue' : 'white-blue',
        stealthMode: false,
        readReceipts: true,
        notificationSounds: {},
        winterEffects: true,
        status: 'online',
        lastSeen: new Date(),
      };

      try {
        await setDoc(doc(db, 'profiles', activeUid), newProfile);
      } catch (writeErr) {
        handleFirestoreError(writeErr, OperationType.CREATE, `profiles/${activeUid}`);
      }
      onAuthSuccess(newProfile);
    } catch (err: any) {
      setError(err?.message || 'Could not save your profile.');
    } finally {
      setLoading(false);
    }
  };

  const handlePfpUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.8);
      setSelectedPfp(compressed);
    } catch (err: any) {
      setError(err?.message || 'Failed to process profile picture.');
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1080, 0.78);
      setSelectedBanner(compressed);
    } catch (err: any) {
      setError(err?.message || 'Failed to process cover banner.');
    }
  };

  return (
    <div className="relative min-h-screen h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4 overflow-y-auto transition-colors duration-300">
      <WinterSnowBackdrop enabled={winterEnabled} isLight={!darkUi} />
      <WinterOverlay enabled={winterEnabled} isLight={!darkUi} />

      {/* Subtle Ambient Light Blue Glow Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-[1]">
        <div
          className={`absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] h-[340px] rounded-full blur-3xl transition-opacity duration-500 ${
            darkUi ? 'bg-sky-400/20 opacity-100' : 'bg-sky-200/35 opacity-80'
          }`}
        />
        <div
          className={`absolute -bottom-40 right-1/4 w-[420px] h-[280px] rounded-full blur-3xl transition-opacity duration-500 ${
            darkUi ? 'bg-cyan-400/12 opacity-100' : 'bg-white/60 opacity-80'
          }`}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-3xl p-6 sm:p-8 shadow-xl shadow-sky-950/10 my-auto overflow-hidden"
      >
        {winterEnabled && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-sky-300 via-white to-sky-400 opacity-90" />
        )}

        {/* Top Brand + Theme Toggle Bar */}
        <div className="flex items-center justify-between gap-3 mb-6 pt-3">
          <div className="min-w-0">
            <AppLogo variant="wordmark" festiveHat={winterEnabled} className="h-8 sm:h-9 w-auto" />
            <p className="text-[11px] font-medium text-[var(--text-secondary)] mt-1 tracking-wide flex items-center gap-1.5">
              <span>{winterEnabled ? 'KONNECT WINTER · oxa studios' : 'konnect · oxa studios'}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {winterEnabled && (
              <WinterSnowmanIllustration className="w-10 h-10 hidden min-[360px]:block" />
            )}

          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.93 }}
            onClick={() => setDarkUi((d) => !d)}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-sky-500 dark:text-sky-400 hover:border-sky-400/70 transition cursor-pointer shrink-0"
            title={darkUi ? 'Switch to White & Light Blue' : 'Switch to Black & Light Blue'}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={darkUi ? 'sun' : 'moon'}
                initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                {darkUi ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-medium"
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {onboarding ? (
            <motion.form
              key="onboarding"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              onSubmit={handleCompleteOnboarding}
              className="space-y-5"
            >
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Set Up Your Profile</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  Choose your display name, handle, and profile picture.
                </p>
              </div>

              {/* Cover & Avatar Editor */}
              <div className="relative mb-8">
                <div className="w-full h-24 rounded-2xl overflow-hidden relative group bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                  <img src={selectedBanner} alt="Banner" className="w-full h-full object-cover" />
                  <label className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition cursor-pointer text-xs font-semibold text-white gap-1.5">
                    <Upload className="w-3.5 h-3.5" /> Change Cover
                    <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
                  </label>
                </div>

                <div className="flex items-center justify-between mt-2 pl-24">
                  <div className="flex gap-1.5">
                    {bannerPresets.map((b, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedBanner(b)}
                        className={`w-9 h-5 rounded border overflow-hidden cursor-pointer transition ${
                          selectedBanner === b ? 'border-sky-400 ring-1 ring-sky-400' : 'border-[var(--border-hairline)]'
                        }`}
                      >
                        <img src={b} alt="Banner preset" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)]">Tap photo to upload</span>
                </div>

                <div className="absolute -bottom-6 left-4">
                  <label className="relative block w-16 h-16 rounded-full border-2 border-[var(--bg-surface)] overflow-hidden group bg-[var(--bg-elevated)] shadow-md cursor-pointer">
                    <img src={selectedPfp} alt="Profile avatar" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition">
                      <Upload className="w-4 h-4 text-white" />
                    </div>
                    <input type="file" accept="image/*" className="hidden" onChange={handlePfpUpload} />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Presets:</span>
                {avatarPresets.map((av, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedPfp(av)}
                    className={`w-8 h-8 rounded-full overflow-hidden border-2 transition cursor-pointer ${
                      selectedPfp === av ? 'border-sky-400 scale-105' : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    <img src={av} alt="Avatar preset" className="w-full h-full object-cover" />
                  </button>
                ))}
                <label className="ml-auto px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:opacity-85 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>Upload PFP</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handlePfpUpload} />
                </label>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Display Name</label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Your name as Konnections see it"
                    className="w-full px-3.5 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-xl text-sm text-[var(--text-primary)] focus:outline-none focus:border-sky-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Konnect Handle</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-3.5 flex items-center text-[var(--text-secondary)] text-sm font-mono">@</span>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                      placeholder="your_handle"
                      className="w-full pl-8 pr-3.5 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-xl text-sm text-[var(--text-primary)] focus:outline-none focus:border-sky-400 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Bio</label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={2}
                    placeholder="Hey there! I am using Konnect."
                    className="w-full px-3.5 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-xl text-sm text-[var(--text-primary)] focus:outline-none focus:border-sky-400 resize-none transition"
                  />
                </div>
              </div>

              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 shadow-lg shadow-sky-400/25"
              >
                <span>
                  <KonnectText text={loading ? 'Creating Profile...' : 'Continue to Konnect'} onBlueBubble />
                </span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </motion.form>
          ) : (
            <motion.div
              key="signin"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5"
            >
              <div className="space-y-1.5">
                {winterEnabled && (
                  <p className="text-xs font-bold text-sky-500 dark:text-sky-400 flex items-center gap-1.5">
                    <Snowflake className="w-3.5 h-3.5" />
                    <span>KONNECT WINTER</span>
                  </p>
                )}
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Connect without clutter.
                </h1>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Real-time messaging, interactive polls, ephemeral Stories, built-in Neurox AI, and HD voice & video calls synced across mobile and desktop.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { icon: <MessageSquare className="w-4 h-4 text-sky-500 dark:text-sky-400" />, label: 'Live Chat' },
                  { icon: <Video className="w-4 h-4 text-sky-500 dark:text-sky-400" />, label: 'HD Calls' },
                  { icon: <Film className="w-4 h-4 text-sky-500 dark:text-sky-400" />, label: '24h Stories' },
                ].map((item, idx) => (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 + idx * 0.05, duration: 0.28 }}
                    className="p-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] flex flex-col items-center gap-1.5 text-center"
                  >
                    {item.icon}
                    <span className="text-[11px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {item.label}
                    </span>
                  </motion.div>
                ))}
              </div>

              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.985 }}
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="w-full py-3.5 px-4 bg-sky-400 hover:bg-sky-300 text-slate-950 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 transition disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-lg shadow-sky-400/25"
              >
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#EA4335" d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.47 14.97 1 12 1 7.35 1 3.39 3.65 1.5 7.5l3.8 2.95C6.2 7.37 8.9 5.04 12 5.04z"/>
                    <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.2-2.36H12v4.47h6.44c-.28 1.47-1.11 2.72-2.36 3.56l3.66 2.84c2.14-1.97 3.38-4.87 3.38-8.51z"/>
                    <path fill="#FBBC05" d="M5.3 14.95c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29L1.5 7.42C.54 9.34 0 11.48 0 13.73s.54 4.39 1.5 6.31l3.8-3.09z"/>
                    <path fill="#34A853" d="M12 23c3.24 0 5.97-1.07 7.96-2.92l-3.66-2.84c-1.01.68-2.3 1.08-4.3 1.08-3.1 0-5.8-2.33-6.7-5.41L1.5 15.96C3.39 19.81 7.35 23 12 23z"/>
                  </svg>
                </span>
                <span>{loading ? 'Connecting to konnect-oxastudios...' : 'Continue with Google'}</span>
              </motion.button>

              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
                <ShieldCheck className="w-4 h-4 text-sky-500 dark:text-sky-400 shrink-0" />
                <span>
                  <KonnectText text="Authenticated with Google for Konnect · Oxa Studios." />
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-7 pt-4 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-[var(--text-secondary)] text-center">
          <span>konnect-oxastudios</span>
          <span className="font-medium text-sky-500 dark:text-sky-400">Powered by & made in SPARK™ ENGINE By Oxa Studios</span>
        </div>
      </motion.div>
    </div>
  );
}

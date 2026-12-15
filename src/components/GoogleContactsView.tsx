import React, { useState, useEffect } from 'react';
import {
  Search,
  Share2,
  Sparkles,
  Check,
  Phone,
  Mail,
  ArrowRight,
  Smartphone,
  AlertCircle,
  RefreshCw,
  Copy,
  MessageCircle,
  Link2,
} from 'lucide-react';
import {
  authenticateGoogleForContacts,
  fetchGoogleContacts,
  getGoogleAccessToken,
  GoogleContact,
} from '../googleTokenStore';
import { KonnectText } from './AppLogo';

interface GoogleContactsViewProps {
  isLight: boolean;
  activeThemeObj: any;
}

export default function GoogleContactsView({ isLight }: GoogleContactsViewProps) {
  const [loading, setLoading] = useState(false);
  const [contacts, setContacts] = useState<GoogleContact[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [hasToken, setHasToken] = useState(!!getGoogleAccessToken());

  const inviteUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteMessage = `Join me on Konnect by Oxa Studios! Message and call securely here: ${inviteUrl}`;

  useEffect(() => {
    if (hasToken) {
      loadContacts();
    }
  }, [hasToken]);

  const loadContacts = async () => {
    const token = getGoogleAccessToken();
    if (!token) {
      setHasToken(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const list = await fetchGoogleContacts(token);
      setContacts(list);
    } catch (err: any) {
      if (err.message === 'UNAUTHORIZED') {
        setHasToken(false);
        setError('Your Google session expired. Please reconnect.');
      } else {
        setError('Failed to load Google Kontacts.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    setLoading(true);
    setError('');
    try {
      await authenticateGoogleForContacts();
      setHasToken(true);
    } catch (err: any) {
      setError(err.message || 'Failed to authenticate with Google Kontacts.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteMessage);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {}
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Konnect by Oxa Studios',
          text: 'Join me on Konnect by Oxa Studios for free messaging, Stories, and calling.',
          url: inviteUrl,
        });
        return;
      } catch {}
    }
    handleCopyInviteLink();
  };

  const handleInvite = (contact: GoogleContact, index: number) => {
    const phone = contact.phoneNumber.replace(/[^0-9+]/g, '');

    try {
      navigator.clipboard.writeText(inviteMessage);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 3000);
    } catch {}

    if (phone) {
      window.location.href = `sms:${phone}?body=${encodeURIComponent(inviteMessage)}`;
    } else if (contact.email) {
      window.location.href = `mailto:${contact.email}?subject=${encodeURIComponent('Join Konnect by Oxa Studios')}&body=${encodeURIComponent(inviteMessage)}`;
    }
  };

  const filteredContacts = contacts.filter(
    (contact) =>
      contact.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      contact.phoneNumber.includes(searchQuery) ||
      contact.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {/* Free Direct Share Card (works anywhere with zero APIs) */}
      <div
        className={`p-4 rounded-2xl border space-y-3 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Invite Konnections Anywhere
            </h4>
            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              <KonnectText text="Share your live Konnect link directly — no extra accounts or APIs required." />
            </p>
          </div>
          <Link2 className="w-4 h-4 text-sky-400 flex-shrink-0" />
        </div>

        <div
          className={`px-3 py-2 rounded-xl border text-[11px] font-mono truncate ${
            isLight ? 'bg-white border-sky-200 text-slate-600' : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-slate-300'
          }`}
        >
          {inviteUrl}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="px-3 py-2 bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedInvite ? 'Copied Link' : 'Copy Invite'}</span>
          </button>

          <button
            type="button"
            onClick={handleNativeShare}
            className={`px-3 py-2 border text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              isLight
                ? 'bg-white hover:bg-sky-50 border-sky-200 text-slate-700'
                : 'bg-[var(--bg-surface)] hover:opacity-85 border-[var(--border-hairline)] text-slate-200'
            }`}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Sheet</span>
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(inviteMessage)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Send on WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Optional Google Contacts Sync */}
      {!hasToken ? (
        <div
          className={`p-5 text-center border rounded-2xl flex flex-col items-center justify-center space-y-3 ${
            isLight ? 'bg-white border-sky-200' : 'bg-[var(--bg-surface)] border-[var(--border-hairline)]'
          }`}
        >
          <div className="p-2.5 bg-sky-400/15 text-sky-500 dark:text-sky-400 rounded-full">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="max-w-sm">
            <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Optional: Sync Google Kontacts
            </h4>
            <p className={`text-[11px] mt-1 leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              If you use Google, optionally import your address book to message Konnections via SMS or email.
            </p>
          </div>

          <button
            onClick={handleConnect}
            disabled={loading}
            className={`px-4 py-2 border text-xs font-semibold rounded-xl transition flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-slate-800'
                : 'bg-[var(--bg-elevated)] hover:opacity-90 border-[var(--border-hairline)] text-slate-100'
            }`}
          >
            {loading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Connecting...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>Sync Google Kontacts</span>
              </>
            )}
          </button>

          {error && (
            <p className="text-xs text-rose-500 flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" /> {error}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search synced Kontacts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full pl-10 pr-4 py-2 text-xs rounded-xl border focus:outline-none focus:border-sky-400 transition ${
                  isLight
                    ? 'bg-white border-sky-200 text-slate-900'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-white'
                }`}
              />
            </div>

            <button
              onClick={loadContacts}
              disabled={loading}
              className={`px-3.5 py-2 border text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-slate-700'
                  : 'bg-[var(--bg-elevated)] hover:opacity-85 border-[var(--border-hairline)] text-slate-200'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-500 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && contacts.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin text-sky-400" />
              <span className="text-xs text-slate-500">Loading Kontacts...</span>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {searchQuery ? 'No Kontacts matched your search.' : 'No Kontacts found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 max-h-[280px] overflow-y-auto pr-1 custom-scrollbar">
              {filteredContacts.map((contact, idx) => {
                const initials = contact.name
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase();
                const hasPhone = !!contact.phoneNumber;

                return (
                  <div
                    key={contact.resourceName || idx}
                    className={`flex items-center justify-between p-3 rounded-xl border transition ${
                      isLight
                        ? 'bg-sky-50/50 hover:bg-sky-50 border-sky-200'
                        : 'bg-[var(--bg-elevated)] hover:opacity-95 border-[var(--border-hairline)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {contact.photoUrl ? (
                        <img
                          src={contact.photoUrl}
                          alt={contact.name}
                          className="w-9 h-9 rounded-full object-cover border border-[var(--border-hairline)]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                            isLight ? 'bg-sky-200 text-slate-900' : 'bg-sky-400/20 text-sky-300'
                          }`}
                        >
                          {initials || '?'}
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                          <KonnectText text={contact.name} />
                        </p>
                        <div className="flex flex-col gap-0.5 mt-0.5 text-[11px] text-slate-500 font-mono">
                          {contact.phoneNumber && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {contact.phoneNumber}
                            </span>
                          )}
                          {contact.email && (
                            <span className="flex items-center gap-1 truncate">
                              <Mail className="w-3 h-3" /> {contact.email}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleInvite(contact, idx)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                        copiedIndex === idx
                          ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                          : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                      }`}
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          {hasPhone ? <Smartphone className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                          <span>{hasPhone ? 'Invite' : 'Share'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import React from 'react';
import { Snowflake } from 'lucide-react';

// Static SVG crystal pattern data URLs (zero JS, 1 GPU tile per layer)
const DARK_CRYSTAL_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360" fill="none">
    <g stroke="#E0F2FE" stroke-width="1.6" stroke-linecap="round" opacity="0.65">
      <path d="M54 32v18M45 41h18M48 35l12 12M60 35L48 47"/>
      <path d="M235 108v20M225 118h20M228 111l14 14M242 111l-14 14"/>
      <path d="M128 228v16M120 236h16M122 230l12 12M134 230l-12 12"/>
      <path d="M308 282v18M299 291h18M302 285l12 12M314 285l-12 12"/>
    </g>
    <g fill="#FFFFFF" opacity="0.72">
      <circle cx="152" cy="58" r="2.2"/>
      <circle cx="316" cy="86" r="1.8"/>
      <circle cx="38" cy="176" r="2.4"/>
      <circle cx="204" cy="204" r="1.7"/>
      <circle cx="284" cy="172" r="2.2"/>
      <circle cx="88" cy="312" r="2.1"/>
      <circle cx="212" cy="336" r="2.5"/>
    </g>
  </svg>`
);

const LIGHT_CRYSTAL_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" viewBox="0 0 360 360" fill="none">
    <g stroke="#38BDF8" stroke-width="1.6" stroke-linecap="round" opacity="0.52">
      <path d="M54 32v18M45 41h18M48 35l12 12M60 35L48 47"/>
      <path d="M235 108v20M225 118h20M228 111l14 14M242 111l-14 14"/>
      <path d="M128 228v16M120 236h16M122 230l12 12M134 230l-12 12"/>
      <path d="M308 282v18M299 291h18M302 285l12 12M314 285l-12 12"/>
    </g>
    <g fill="#7DD3FC" opacity="0.65">
      <circle cx="152" cy="58" r="2.4"/>
      <circle cx="316" cy="86" r="2"/>
      <circle cx="38" cy="176" r="2.5"/>
      <circle cx="204" cy="204" r="1.9"/>
      <circle cx="284" cy="172" r="2.4"/>
      <circle cx="88" cy="312" r="2.3"/>
      <circle cx="212" cy="336" r="2.6"/>
    </g>
  </svg>`
);

/**
 * Ultra-low-power snowfall overlay:
 * Uses only 3 tiled GPU-composited layers animating strictly on transform: translate3d().
 * Zero JS loops, zero canvas redraws, zero blur/drop-shadow shaders, auto-paused on reduced motion.
 */
export function WinterOverlay({
  enabled,
  isLight = false,
}: {
  enabled: boolean;
  isLight?: boolean;
}) {
  if (!enabled) return null;

  const farDots = isLight
    ? [
        'radial-gradient(2px 2px at 18px 28px, rgba(56,189,248,0.52) 55%, transparent 60%)',
        'radial-gradient(1.5px 1.5px at 74px 96px, rgba(125,211,252,0.68) 55%, transparent 60%)',
        'radial-gradient(2px 2px at 136px 42px, rgba(56,189,248,0.48) 55%, transparent 60%)',
        'radial-gradient(1.5px 1.5px at 198px 148px, rgba(14,165,233,0.45) 55%, transparent 60%)',
        'radial-gradient(2px 2px at 56px 192px, rgba(125,211,252,0.62) 55%, transparent 60%)',
        'radial-gradient(1.5px 1.5px at 164px 218px, rgba(56,189,248,0.5) 55%, transparent 60%)',
        'radial-gradient(2px 2px at 222px 66px, rgba(125,211,252,0.55) 55%, transparent 60%)',
      ].join(',')
    : [
        'radial-gradient(2px 2px at 18px 28px, rgba(255,255,255,0.72) 55%, transparent 60%)',
        'radial-gradient(1.5px 1.5px at 74px 96px, rgba(224,242,254,0.62) 55%, transparent 60%)',
        'radial-gradient(2px 2px at 136px 42px, rgba(255,255,255,0.68) 55%, transparent 60%)',
        'radial-gradient(1.5px 1.5px at 198px 148px, rgba(186,230,253,0.58) 55%, transparent 60%)',
        'radial-gradient(2px 2px at 56px 192px, rgba(255,255,255,0.65) 55%, transparent 60%)',
        'radial-gradient(1.5px 1.5px at 164px 218px, rgba(224,242,254,0.55) 55%, transparent 60%)',
        'radial-gradient(2px 2px at 222px 66px, rgba(255,255,255,0.62) 55%, transparent 60%)',
      ].join(',');

  const midDots = isLight
    ? [
        'radial-gradient(3.5px 3.5px at 42px 64px, rgba(125,211,252,0.72) 50%, rgba(255,255,255,0.9) 52%, transparent 65%)',
        'radial-gradient(3px 3px at 142px 128px, rgba(56,189,248,0.58) 55%, transparent 65%)',
        'radial-gradient(3.5px 3.5px at 246px 44px, rgba(125,211,252,0.66) 55%, transparent 65%)',
        'radial-gradient(3px 3px at 96px 248px, rgba(56,189,248,0.55) 55%, transparent 65%)',
        'radial-gradient(3.5px 3.5px at 274px 224px, rgba(125,211,252,0.64) 55%, transparent 65%)',
        'radial-gradient(2.5px 2.5px at 194px 294px, rgba(14,165,233,0.48) 55%, transparent 65%)',
      ].join(',')
    : [
        'radial-gradient(3.5px 3.5px at 42px 64px, rgba(255,255,255,0.88) 55%, transparent 66%)',
        'radial-gradient(3px 3px at 142px 128px, rgba(224,242,254,0.78) 55%, transparent 66%)',
        'radial-gradient(3.5px 3.5px at 246px 44px, rgba(255,255,255,0.84) 55%, transparent 66%)',
        'radial-gradient(3px 3px at 96px 248px, rgba(186,230,253,0.74) 55%, transparent 66%)',
        'radial-gradient(3.5px 3.5px at 274px 224px, rgba(255,255,255,0.8) 55%, transparent 66%)',
        'radial-gradient(2.5px 2.5px at 194px 294px, rgba(224,242,254,0.7) 55%, transparent 66%)',
      ].join(',');

  const crystalUrl = `url("data:image/svg+xml,${isLight ? LIGHT_CRYSTAL_SVG : DARK_CRYSTAL_SVG}")`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] overflow-hidden select-none"
    >
      {/* Subtle static frost glaze along top edge (0% GPU animation cost) */}
      <div
        className={`absolute inset-x-0 top-0 h-24 ${
          isLight
            ? 'bg-gradient-to-b from-sky-200/35 via-white/25 to-transparent'
            : 'bg-gradient-to-b from-sky-300/15 via-sky-200/5 to-transparent'
        }`}
      />

      {/* Layer 1: Dense far snowfall (240x240 tile) */}
      <div
        className="animate-snow-tile-slow absolute -top-[240px] -left-10 -right-10 bottom-0"
        style={{
          backgroundImage: farDots,
          backgroundSize: '240px 240px',
          backgroundRepeat: 'repeat',
        }}
      />

      {/* Layer 2: Soft mid snowfall (320x320 tile) */}
      <div
        className="animate-snow-tile-med absolute -top-[320px] -left-10 -right-10 bottom-0"
        style={{
          backgroundImage: midDots,
          backgroundSize: '320px 320px',
          backgroundRepeat: 'repeat',
        }}
      />

      {/* Layer 3: Crisp 6-point SVG crystal flakes (360x360 tile) */}
      <div
        className="animate-snow-tile-crystal absolute -top-[360px] -left-10 -right-10 bottom-0"
        style={{
          backgroundImage: crystalUrl,
          backgroundSize: '360px 360px',
          backgroundRepeat: 'repeat',
        }}
      />
    </div>
  );
}

export function WinterSnowmanIllustration({
  className = 'w-14 h-14',
  variant = 'classic',
}: {
  className?: string;
  variant?: 'classic' | 'beanie';
}) {
  return (
    <svg viewBox="0 0 88 88" fill="none" aria-hidden="true" className={className}>
      {/* White snow mound */}
      <ellipse cx="44" cy="79" rx="34" ry="6" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1" />

      {/* Snow-dusted pine trees */}
      <path d="M16 74 L24 52 L32 74 Z" fill="#0284C7" fillOpacity="0.45" />
      <path d="M18 66 L24 50 L30 66 Z" fill="#FFFFFF" fillOpacity="0.92" />
      <path d="M60 74 L68 50 L76 74 Z" fill="#0284C7" fillOpacity="0.45" />
      <path d="M62 65 L68 48 L74 65 Z" fill="#FFFFFF" fillOpacity="0.92" />

      {/* Stick arms */}
      <path d="M31 50 L18 41 M21 43 L17 38" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M57 50 L70 40 M66 43 L71 44" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" />

      {/* Snowman body */}
      <circle cx="44" cy="63" r="15" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="1.5" />
      <circle cx="44" cy="45" r="11" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="1.5" />
      <circle cx="44" cy="29" r="8.5" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="1.5" />

      {/* Scarf */}
      <rect
        x="35"
        y="35.5"
        width="18"
        height="4.5"
        rx="2.2"
        fill={variant === 'classic' ? '#E11D48' : '#38BDF8'}
      />
      <path
        d="M47 39 L51 49 L46.5 50 L44 40 Z"
        fill={variant === 'classic' ? '#BE123C' : '#0EA5E9'}
      />

      {/* Hat */}
      {variant === 'classic' ? (
        <>
          <rect x="33" y="21" width="22" height="3.2" rx="1.6" fill="#0F172A" />
          <rect x="37" y="12" width="14" height="9.5" rx="2" fill="#0F172A" />
          <rect x="37" y="18.5" width="14" height="2.4" fill="#38BDF8" />
        </>
      ) : (
        <>
          <path d="M36 24 C36 16 52 16 52 24 Z" fill="#38BDF8" />
          <rect x="34.5" y="22.5" width="19" height="4" rx="2" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="0.9" />
          <circle cx="44" cy="15.5" r="3" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="1" />
        </>
      )}

      {/* Face */}
      <circle cx="41" cy="28" r="1.15" fill="#0F172A" />
      <circle cx="47" cy="28" r="1.15" fill="#0F172A" />
      <path d="M44 30 L51 31.5 L44 32.5 Z" fill="#F97316" />
      <path d="M40.5 33.2 Q44 35.4 47.5 33.2" stroke="#0F172A" strokeWidth="1.1" strokeLinecap="round" />

      {/* Coal buttons */}
      <circle cx="44" cy="44" r="1.3" fill="#0284C7" />
      <circle cx="44" cy="49" r="1.3" fill="#0284C7" />
      <circle cx="44" cy="60" r="1.4" fill="#0284C7" />
      <circle cx="44" cy="66" r="1.4" fill="#0284C7" />
    </svg>
  );
}

/**
 * Static (0% CPU) white snow background landscape with snowbanks, pines, and snowmen.
 * Rendered at z-0 behind main app content and Auth card.
 */
export function WinterSnowBackdrop({
  enabled,
  isLight = false,
}: {
  enabled: boolean;
  isLight?: boolean;
}) {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${
        isLight
          ? 'bg-gradient-to-b from-white via-[#F6FBFF] to-white'
          : 'bg-gradient-to-b from-black via-[#020814] to-[#061529]'
      }`}
    >
      {/* Static gentle snowfield backdrop texture in light mode */}
      {isLight && (
        <div
          className="absolute inset-0 opacity-75"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 22%, rgba(224,242,254,0.75) 0%, transparent 45%), radial-gradient(circle at 82% 18%, rgba(186,230,253,0.45) 0%, transparent 42%)',
          }}
        />
      )}

      {/* White snow ground hills + pine trees + two snowmen anchored at bottom */}
      <svg
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 w-full h-36 sm:h-48 md:h-56"
      >
        {/* Distant soft white snow ridge */}
        <path
          d="M0 165 Q240 110 520 155 T1040 148 T1440 162 L1440 240 L0 240 Z"
          fill={isLight ? '#E0F2FE' : '#BAE6FD'}
          fillOpacity={isLight ? '0.85' : '0.32'}
        />
        {/* Mid white snow hill */}
        <path
          d="M0 185 Q320 135 680 182 T1240 164 T1440 184 L1440 240 L0 240 Z"
          fill="#F0F9FF"
          fillOpacity={isLight ? '0.95' : '0.85'}
        />
        {/* Pure white foreground snowbank */}
        <path
          d="M0 202 Q360 168 740 198 T1440 192 L1440 240 L0 240 Z"
          fill="#FFFFFF"
        />

        {/* Pine silhouettes dusted with white snow */}
        <g opacity={isLight ? '0.75' : '0.88'}>
          <path d="M52 192 L76 116 L100 192 Z" fill="#0369A1" />
          <path d="M60 164 L76 114 L92 164 Z" fill="#FFFFFF" />
          <path d="M108 196 L128 134 L148 196 Z" fill="#0284C7" />
          <path d="M114 172 L128 132 L142 172 Z" fill="#FFFFFF" />

          <path d="M1286 196 L1308 128 L1330 196 Z" fill="#0284C7" />
          <path d="M1293 170 L1308 126 L1323 170 Z" fill="#FFFFFF" />
          <path d="M1344 192 L1370 112 L1396 192 Z" fill="#0369A1" />
          <path d="M1353 162 L1370 110 L1387 162 Z" fill="#FFFFFF" />
        </g>
      </svg>

      {/* Left & Right static SVG snowmen standing cleanly on the white snowbank */}
      <div className="absolute bottom-16 md:bottom-2 left-3 sm:left-10 opacity-95">
        <WinterSnowmanIllustration variant="classic" className="w-16 h-16 sm:w-24 sm:h-24" />
      </div>
      <div className="absolute bottom-16 md:bottom-2 right-3 sm:right-12 opacity-95">
        <WinterSnowmanIllustration variant="beanie" className="w-16 h-16 sm:w-24 sm:h-24" />
      </div>
    </div>
  );
}

export function WinterFrostStrip({
  isLight,
  compact = false,
}: {
  isLight: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border px-3.5 ${
        compact ? 'py-2.5' : 'py-3'
      } flex items-center justify-between gap-3 ${
        isLight
          ? 'bg-gradient-to-b from-white via-[#F6FBFF] to-white border-sky-200 text-slate-900 shadow-sm shadow-sky-900/5'
          : 'bg-gradient-to-b from-white via-[#F0F9FF] to-[#E0F2FE] border-sky-300/80 text-slate-900 shadow-md shadow-sky-950/30'
      }`}
    >
      {/* Snowy white hill accent at bottom of banner */}
      <svg
        viewBox="0 0 600 40"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-5 w-full opacity-90"
      >
        <path d="M0 24 Q150 6 320 22 T600 18 L600 40 L0 40 Z" fill="#FFFFFF" />
      </svg>

      <div className="relative z-10 flex items-center gap-2.5 min-w-0">
        <WinterSnowmanIllustration
          variant="classic"
          className={compact ? 'w-10 h-10 flex-shrink-0' : 'w-12 h-12 flex-shrink-0'}
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Snowflake className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />
            <span className="font-display text-xs font-extrabold tracking-wide text-sky-600 truncate">
              KONNECT WINTER
            </span>
          </div>
          <p className="text-[11px] truncate mt-0.5 text-slate-600">
            Snowy white backdrop &amp; snowmen · Toggle off anytime in Settings
          </p>
        </div>
      </div>

      <div className="relative z-10 hidden min-[360px]:flex items-center shrink-0">
        <WinterSnowmanIllustration
          variant="beanie"
          className={compact ? 'w-9 h-9 flex-shrink-0' : 'w-11 h-11 flex-shrink-0'}
        />
      </div>
    </div>
  );
}

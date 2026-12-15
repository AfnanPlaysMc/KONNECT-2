import React from 'react';

interface AppLogoProps {
  className?: string;
  variant?: 'wordmark' | 'mark';
  festiveHat?: boolean;
}

export function AppLogo({ className, variant = 'wordmark', festiveHat = false }: AppLogoProps) {
  if (variant === 'mark') {
    return (
      <img
        src="/konnect-mark.png"
        alt="Konnect"
        draggable={false}
        className={`object-contain select-none ${className || 'w-8 h-8'}`}
      />
    );
  }

  if (festiveHat) {
    return (
      <span className="relative inline-flex items-center select-none overflow-visible">
        <img
          src="/konnect-logo.png"
          alt="Konnect"
          draggable={false}
          className={`object-contain select-none ${className || 'h-7 w-auto'}`}
        />
        <svg
          viewBox="0 0 64 48"
          aria-hidden="true"
          className="pointer-events-none absolute h-[66%] w-auto"
          style={{
            left: '5.06%',
            top: '-48%',
            transform: 'translateX(-37.5%) rotate(-6deg)',
            transformOrigin: '37.5% 88%',
          }}
        >
          <path
            d="M10 34 C13 15 26 6 44 10 C50 11.5 53 16 50 20.5 C43 19 37 22 34 34 Z"
            fill="#E11D48"
          />
          <path
            d="M18 26 C23 16 32 11 45 13"
            stroke="#FB7185"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
            opacity="0.72"
          />
          <rect
            x="7"
            y="32"
            width="34"
            height="10"
            rx="5"
            fill="#FFFFFF"
            stroke="#BAE6FD"
            strokeWidth="1.2"
          />
          <circle
            cx="52.5"
            cy="19"
            r="6"
            fill="#FFFFFF"
            stroke="#BAE6FD"
            strokeWidth="1.2"
          />
        </svg>
      </span>
    );
  }

  return (
    <img
      src="/konnect-logo.png"
      alt="Konnect"
      draggable={false}
      className={`object-contain select-none ${className || 'h-7 w-auto'}`}
    />
  );
}

export function KonnectInlineLogo({
  onBlueBubble = false,
  className = '',
}: {
  onBlueBubble?: boolean;
  className?: string;
}) {
  return (
    <img
      src="/konnect-logo.png"
      alt="Konnect"
      draggable={false}
      className={`inline-block h-[1.15em] w-auto align-[-0.2em] mx-0.5 object-contain select-none ${
        onBlueBubble ? 'drop-shadow-[0_1px_2px_rgba(2,6,23,0.48)]' : ''
      } ${className}`}
    />
  );
}

export function splitKonnectTokens(
  text: string
): Array<{ type: 'text' | 'konnect'; value: string }> {
  if (!text) return [];
  const regex = /konnect/gi;
  const tokens: Array<{ type: 'text' | 'konnect'; value: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const idx = match.index;
    const word = match[0];
    const after = text.slice(idx + word.length);

    // Keep "Konnection" / "Konnections" intact
    if (/^ions?\b/i.test(after)) {
      continue;
    }

    if (idx > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, idx) });
    }
    tokens.push({ type: 'konnect', value: word });
    lastIndex = idx + word.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ type: 'text', value: text }];
}

export function KonnectText({
  text,
  onBlueBubble = false,
}: {
  text: string;
  onBlueBubble?: boolean;
}) {
  const tokens = splitKonnectTokens(text);
  return (
    <>
      {tokens.map((tok, i) =>
        tok.type === 'konnect' ? (
          <React.Fragment key={i}>
            <KonnectInlineLogo onBlueBubble={onBlueBubble} />
          </React.Fragment>
        ) : (
          <React.Fragment key={i}>{tok.value}</React.Fragment>
        )
      )}
    </>
  );
}


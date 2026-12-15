import React from 'react';

interface AppLogoProps {
  className?: string;
  variant?: 'wordmark' | 'mark';
}

export function AppLogo({ className, variant = 'wordmark' }: AppLogoProps) {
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


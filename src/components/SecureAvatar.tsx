import React from 'react';
import avatarFallback from '../assets/images/avatar_preset_one_1795956801740.jpg';

interface SecureAvatarProps {
  src?: string;
  alt: string;
  className?: string;
}

export function SecureAvatar({ src, alt, className = 'w-10 h-10 rounded-full' }: SecureAvatarProps) {
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className={`relative select-none overflow-hidden flex-shrink-0 bg-slate-200 dark:bg-slate-800 ${className}`}
      onContextMenu={handleContextMenu}
    >
      <img
        src={src || avatarFallback}
        alt={alt}
        draggable="false"
        referrerPolicy="no-referrer"
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src !== avatarFallback) {
            img.src = avatarFallback;
          }
        }}
        className="w-full h-full object-cover select-none pointer-events-none no-screenshot-css"
      />
      <div className="absolute inset-0 bg-transparent cursor-default select-none" />
    </div>
  );
}

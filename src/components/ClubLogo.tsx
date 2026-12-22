import { useState } from 'react';
import { Waves } from 'lucide-react';
import { CLUB_LOGO_PATH } from '../types/pos';

interface ClubLogoProps {
  className?: string;
  alt?: string;
  grayscale?: boolean;
}

export function ClubLogo({
  className = 'w-10 h-10 object-contain rounded-lg',
  alt = 'Logo Bojong Sporting Club',
  grayscale = false,
}: ClubLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#E0F2FE] text-[#1B2A6B] rounded-lg ${className}`}
        aria-label={alt}
      >
        <Waves className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      src={CLUB_LOGO_PATH}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${grayscale ? 'grayscale contrast-125' : ''}`}
    />
  );
}

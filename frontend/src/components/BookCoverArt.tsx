import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverArtProps {
  title: string;
  author: string;
  departmentCode?: string | null;
  subject?: string;
  semester?: number;
  coverImageUrl?: string | null;
  accentColor?: string;
  compact?: boolean;
}

export const BookCoverArt: React.FC<BookCoverArtProps> = ({
  title,
  author,
  departmentCode,
  subject,
  semester,
  coverImageUrl,
  accentColor = '#064E3B',
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);

  if (coverImageUrl && !imgError) {
    return (
      <div
        className="relative w-full h-full overflow-hidden flex items-center justify-center p-2"
        style={{
          background: `linear-gradient(155deg, ${accentColor} 0%, #032B20 100%)`,
        }}
      >
        <img
          src={coverImageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-35 pointer-events-none"
        />
        <img
          src={coverImageUrl}
          alt={title}
          onError={() => setImgError(true)}
          className="relative z-10 max-h-full max-w-full object-contain rounded shadow-md"
        />
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full flex flex-col justify-between overflow-hidden select-none"
      style={{
        background: `linear-gradient(155deg, ${accentColor} 0%, #032B20 100%)`,
      }}
    >
      {/* Subtle architectural book spine + gold foil lines */}
      <div className="absolute left-0 top-0 bottom-0 w-3 bg-black/25 border-r border-[#C89B3C]/35" />
      <div className="absolute inset-0 opacity-10 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#F6EBD0 1px, transparent 1px)',
          backgroundSize: '14px 14px',
        }}
      />
      <div className={`relative pl-5 pr-3.5 ${compact ? 'pt-3 pb-3' : 'pt-4 pb-4'} flex flex-col justify-between h-full text-white`}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#C89B3C]/20 border border-[#C89B3C]/40 text-[#F6EBD0] font-tabular text-[10px] tracking-wider uppercase">
            {departmentCode || 'ENG'} {semester ? `• S${semester}` : ''}
          </span>
          <BookOpen className="w-3.5 h-3.5 text-[#C89B3C]/80 shrink-0" />
        </div>

        <div className="my-auto py-2">
          <div className="w-7 h-[1.5px] bg-[#C89B3C]/80 mb-2" />
          <h4
            className={`font-editorial font-semibold leading-snug text-[#FAF7F2] line-clamp-3 ${
              compact ? 'text-sm' : 'text-base'
            }`}
          >
            {title}
          </h4>
          {subject && !compact && (
            <p className="mt-1.5 text-[11px] text-[#B9DDD0] line-clamp-1">{subject}</p>
          )}
        </div>

        <div className="pt-2 border-t border-white/10">
          <p className="text-[11px] text-[#E6DFD1] font-medium truncate">{author}</p>
        </div>
      </div>
    </div>
  );
};

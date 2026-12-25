import React, { useState } from 'react';
import { getProjectInitials, normalizeProjectLogoUrl } from '@/lib/project-logo-utils';

export function ProjectLogo({ name, url, className = '' }: { name: string; url?: string; className?: string }) {
  const src = normalizeProjectLogoUrl(url);
  const [failed, setFailed] = useState('');
  return (
    <span className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#C9BDAD] bg-[#FFFDF8] p-2 text-[#49433C] ${className}`} aria-hidden="true">
      {src && failed !== src ? <img src={src} alt="" className="h-full w-full object-contain" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(src)} /> : <span className="text-sm font-bold tracking-tight">{getProjectInitials(name)}</span>}
    </span>
  );
}

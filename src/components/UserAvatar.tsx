import { useState } from 'react';
import type { User } from '../types';
import { cn } from '../lib/utils';

export function UserAvatar({ user, className }: { user?: User | null; className?: string }) {
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const photo = user?.profilePhoto;
  const initials = (user?.name.trim() || '?').split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1E4A5C]/10 font-semibold text-[#1E4A5C]', className)}>
      {photo?.startsWith('data:image/jpeg;base64,') && photo !== failedPhoto
        ? <img src={photo} alt="" className="h-full w-full object-cover" onError={() => setFailedPhoto(photo)} />
        : <span aria-hidden="true">{initials}</span>}
    </div>
  );
}

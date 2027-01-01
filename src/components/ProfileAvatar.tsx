import { useEffect, useState } from 'react';

interface ProfileAvatarProps {
  src: string | null | undefined;
  name: string;
  sizeClass?: string;
  textSizeClass?: string;
  className?: string;
}

export function ProfileAvatar({
  src,
  name,
  sizeClass = 'h-8 w-8',
  textSizeClass = 'text-xs',
  className = '',
}: ProfileAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initial = (name.replace(/^@+/, '').trim()[0] || 'F').toUpperCase();

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-gradient-to-br from-[#00e054] to-teal-600 flex items-center justify-center shrink-0 ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className={`font-['Syne'] ${textSizeClass} font-bold text-[#051209]`}>
          {initial}
        </span>
      )}
    </div>
  );
}

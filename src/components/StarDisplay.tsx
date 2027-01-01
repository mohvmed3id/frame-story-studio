interface StarDisplayProps {
  rating: number | null;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  showNumeric?: boolean;
}

export function StarDisplay({
  rating,
  size = 'md',
  color = '#00e054',
  showNumeric = false,
}: StarDisplayProps) {
  if (rating === null || rating <= 0) {
    return <span className="text-xs text-slate-500 italic">Unrated</span>;
  }

  const dim = size === 'sm' ? 14 : size === 'lg' ? 20 : 16;
  const full = Math.floor(rating);
  const hasHalf = rating - full >= 0.5;
  const empty = 5 - full - (hasHalf ? 1 : 0);

  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`Rated ${rating} out of 5 stars`}>
      {Array.from({ length: full }).map((_, idx) => (
        <svg key={`f-${idx}`} width={dim} height={dim} viewBox="0 0 24 24" fill={color}>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      ))}
      {hasHalf && (
        <svg width={dim} height={dim} viewBox="0 0 24 24">
          <defs>
            <clipPath id={`half-clip-${rating}-${dim}`}>
              <rect x="0" y="0" width="12" height="24" />
            </clipPath>
          </defs>
          <path
            d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
            fill="#283548"
          />
          <path
            d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
            fill={color}
            clipPath={`url(#half-clip-${rating}-${dim})`}
          />
        </svg>
      )}
      {Array.from({ length: empty }).map((_, idx) => (
        <svg key={`e-${idx}`} width={dim} height={dim} viewBox="0 0 24 24" fill="#283548">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      ))}
      {showNumeric && (
        <span className="ml-1.5 text-xs font-mono font-medium text-slate-300">
          {rating.toFixed(1)}
        </span>
      )}
    </div>
  );
}

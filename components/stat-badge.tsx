export function StatBadge({
  label,
  count,
  color,
  highlight,
}: {
  label: string;
  count: number;
  color: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      <div>
        <span className="text-xs tracking-wider mr-1.5" style={{ color: '#7a6f5f' }}>
          {label}
        </span>
        <span
          className={`text-base ${highlight ? 'font-medium' : ''}`}
          style={{ color: highlight ? color : '#f5f0e8' }}
        >
          {count}
        </span>
      </div>
    </div>
  );
}

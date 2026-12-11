// Generic loading placeholder: grey blocks shaped like a form or list.
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex animate-pulse flex-col gap-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="h-4 w-24 rounded bg-muted" />
          <div className="h-9 w-full rounded-lg bg-muted" />
        </div>
      ))}
    </div>
  );
}

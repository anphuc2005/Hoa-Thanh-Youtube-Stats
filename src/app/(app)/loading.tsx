/**
 * Instant skeleton shown while a page segment streams in, so navigation
 * feels immediate instead of freezing on the previous screen.
 */
export default function Loading() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Đang tải">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded bg-slate-200" />
          <div className="h-3 w-80 max-w-full rounded bg-slate-200/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-24 rounded-lg bg-slate-200" />
          <div className="h-9 w-36 rounded-lg bg-slate-200" />
        </div>
      </div>
      <div className="h-14 rounded-xl border border-slate-200 bg-white" />
      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="h-9 w-9 rounded-full bg-slate-200" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-1/3 rounded bg-slate-200" />
              <div className="h-2.5 w-1/5 rounded bg-slate-200/70" />
            </div>
            <div className="h-6 w-24 rounded bg-slate-200/70" />
            <div className="h-6 w-16 rounded bg-slate-200/70" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Loading() {
  return (
    <div className="animate-pulse space-y-8">
      <div className="h-8 w-64 rounded bg-gray-200" />
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-20 rounded-xl border border-gray-200 bg-white" />
        ))}
      </div>
      <div className="h-56 rounded-2xl border border-gray-200 bg-white" />
    </div>
  );
}

export function BrandBackground({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-screen bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
      >
        <div className="absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
        <div className="absolute inset-0 bg-radial-fade" />
        <div className="absolute -top-32 -left-28 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -top-20 right-0 h-80 w-80 rounded-full bg-primary-soft/25 blur-3xl" />
      </div>

      <div className="relative z-10 min-h-screen">{children}</div>
    </div>
  );
}

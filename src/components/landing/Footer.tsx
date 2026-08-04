import { CondoSyncLogo } from "./CondoSyncLogo";

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface/40">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <CondoSyncLogo className="h-7 w-7 text-primary" />
            CondoSync
          </div>
          <nav className="flex flex-wrap gap-6 text-sm text-muted-foreground">
            <a href="#features" className="transition-colors hover:text-foreground">Producto</a>
            <a href="#pricing" className="transition-colors hover:text-foreground">Precio</a>
            <a href="#faq" className="transition-colors hover:text-foreground">Preguntas</a>
            <a href="#demo" className="transition-colors hover:text-foreground">Demo</a>
          </nav>
        </div>
        <div className="mt-8 border-t border-border pt-6 text-xs text-muted-foreground">
          © {new Date().getFullYear()} CondoSync — Gestión de gastos comunes para condominios en Chile.
        </div>
      </div>
    </footer>
  );
}

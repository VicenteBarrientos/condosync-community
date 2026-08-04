import Link from "next/link";
import { LogIn } from "lucide-react";
import { CondoSyncLogo } from "./CondoSyncLogo";

const links = [
  { href: "#features", label: "Producto" },
  { href: "#how", label: "Cómo funciona" },
  { href: "#pricing", label: "Precio" },
  { href: "#faq", label: "Preguntas" },
];

export function Nav() {
  return (
    <header className="landing-nav sticky top-0 z-50 w-full border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight text-foreground">
          <span className="relative">
            <span className="absolute inset-0 rounded-xl bg-primary/25 opacity-0 blur-md transition-opacity duration-500 group-hover:opacity-100" />
            <CondoSyncLogo className="relative h-7 w-7 text-primary transition-transform duration-500 group-hover:rotate-[-6deg] group-hover:scale-105" />
          </span>
          <span>CondoSync</span>
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="relative text-sm text-muted-foreground transition-colors hover:text-foreground after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3 sm:gap-4">
          <Link
            href="/login"
            aria-label="Iniciar sesión"
            className="inline-flex h-9 items-center justify-center text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <LogIn className="h-4 w-4 sm:hidden" />
            <span className="hidden sm:inline">Iniciar sesión</span>
          </Link>
          <a
            href="#demo"
            className="shimmer-overlay inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-elegant"
          >
            Probar demo
          </a>
        </div>
      </div>
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px overflow-hidden">
        <div className="landing-scroll-progress h-full bg-gradient-to-r from-primary via-primary-soft to-primary" />
      </div>
    </header>
  );
}

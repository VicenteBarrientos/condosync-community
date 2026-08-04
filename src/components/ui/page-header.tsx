import Link from "next/link";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: ReactNode;
  subtitle?: string;
  /** Contenido al lado del título (p. ej. selector de edificio). */
  titleAside?: ReactNode;
  action?: ReactNode;
  backHref?: string;
  backLabel?: string;
};

/** Encabezado de página: título, subtítulo, acción a la derecha y enlace de volver opcional. */
export function PageHeader({ title, subtitle, titleAside, action, backHref, backLabel }: PageHeaderProps) {
  return (
    <div className="mb-6">
      {backHref && (
        <Link
          href={backHref}
          className="mb-2 inline-flex items-center gap-1 text-sm text-gray-400 transition hover:text-gray-600"
        >
          ← {backLabel ?? "Volver"}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
            {titleAside}
          </div>
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </div>
  );
}

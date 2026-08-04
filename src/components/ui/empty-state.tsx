import type { ReactNode } from "react";

type EmptyStateProps = {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
};

/** Estado vacío accionable: ícono, título, descripción y un botón/enlace de acción. */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-white px-6 py-14 text-center">
      {icon && (
        <div
          aria-hidden="true"
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-2xl"
        >
          {icon}
        </div>
      )}
      <p className="font-medium text-gray-700">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-gray-400">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

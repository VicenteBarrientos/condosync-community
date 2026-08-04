import { cn } from "@/lib/utils";
import type { InputHTMLAttributes, ReactNode } from "react";

const fieldClasses =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-50";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  error?: string;
  hint?: string;
};

/** Input con label asociado (accesible) y texto de error/ayuda opcional. */
export function Input({ label, error, hint, id, name, className, ...props }: InputProps) {
  const fieldId = id ?? name;
  return (
    <div>
      {label && (
        <label htmlFor={fieldId} className="mb-1 block text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <input
        id={fieldId}
        name={name}
        className={cn(fieldClasses, error && "border-red-400 focus:border-red-500 focus:ring-red-100", className)}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {hint && !error && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

export { fieldClasses };

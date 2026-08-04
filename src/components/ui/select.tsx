import { cn } from "@/lib/utils";
import { fieldClasses } from "./input";
import type { SelectHTMLAttributes, ReactNode } from "react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode;
};

/** Select con label asociado (accesible). */
export function Select({ label, id, name, className, children, ...props }: SelectProps) {
  const fieldId = id ?? name;
  return (
    <div>
      {label && (
        <label htmlFor={fieldId} className="mb-1 block text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <select id={fieldId} name={name} className={cn(fieldClasses, "bg-white", className)} {...props}>
        {children}
      </select>
    </div>
  );
}

import { cn } from "@/lib/utils";
import { fieldClasses } from "./input";
import type { TextareaHTMLAttributes, ReactNode } from "react";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: ReactNode;
  hint?: string;
};

/** Textarea con label asociado (accesible), mismo estilo visual que Input. */
export function Textarea({ label, hint, id, name, className, ...props }: TextareaProps) {
  const fieldId = id ?? name;
  return (
    <div>
      {label && (
        <label htmlFor={fieldId} className="mb-1 block text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <textarea id={fieldId} name={name} className={cn(fieldClasses, "resize-y", className)} {...props} />
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

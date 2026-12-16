import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Native form controls styled to match Input (fast, accessible, no extra deps). */
export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-xs font-medium text-muted-foreground", className)} {...props} />;
}

const control =
  "w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-50 dark:bg-input/20";

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(control, "h-9 pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 py-2 leading-relaxed", className)} {...props} />;
}

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor?: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  // Ties the label to a single native control (input, select, textarea) so
  // screen readers announce it and clicking the label focuses the control.
  const autoId = React.useId();
  let control = children;
  let target = htmlFor;
  if (!target && React.isValidElement<{ id?: string }>(children) && LABELLABLE.has(children.type)) {
    target = children.props.id ?? autoId;
    if (!children.props.id) control = React.cloneElement(children, { id: target });
  }
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={target}>{label}</Label>
      {control}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Checkbox({ className, ...props }: React.ComponentProps<"input">) {
  return <input type="checkbox" className={cn("size-4 rounded border-input accent-[var(--foreground)]", className)} {...props} />;
}

// Native controls Field can label by id.
const LABELLABLE = new Set<unknown>(["input", "select", "textarea", Input, Select, Textarea]);

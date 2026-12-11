"use client";

import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { X } from "lucide-react";
import { asset } from "./paths";

export function cx(...c: Array<string | false | null | undefined>): string {
  return c.filter(Boolean).join(" ");
}

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-petrol text-white hover:bg-petrol-dark border border-petrol",
  secondary: "bg-white text-graphite border border-line hover:border-petrol hover:text-petrol-dark",
  ghost: "bg-transparent text-petrol-dark border border-transparent hover:bg-petrol-soft",
  danger: "bg-white text-err border border-line hover:border-err",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }>(
  function Button({ variant = "secondary", size = "md", className, type = "button", ...p }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={cx(
          "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "min-h-8 px-2.5 text-sm" : size === "lg" ? "min-h-12 px-5 text-base" : "min-h-10 px-3.5 text-sm",
          BTN[variant],
          className,
        )}
        {...p}
      />
    );
  },
);

export type Tone = "ok" | "warn" | "err" | "info" | "neutral" | "demo" | "petrol";
const TONE: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok border-ok/30",
  warn: "bg-warn-soft text-warn border-warn/30",
  err: "bg-err-soft text-err border-err/30",
  info: "bg-petrol-soft text-petrol-dark border-petrol/30",
  petrol: "bg-petrol text-white border-petrol",
  neutral: "bg-paper text-muted border-line",
  demo: "bg-demo-soft text-demo border-demo/30",
};

export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-medium leading-tight whitespace-nowrap", TONE[tone], className)}>
      {children}
    </span>
  );
}

export function Card({ children, className, as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "article" | "div"; "aria-label"?: string; "data-testid"?: string; onClick?: () => void }) {
  return (
    <As className={cx("rounded-lg border border-line bg-white", className)} {...rest}>
      {children}
    </As>
  );
}

export function Notice({ tone = "info", title, children, className }: { tone?: Tone; title?: string; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "err" ? "alert" : "status"} className={cx("rounded-md border px-3 py-2 text-sm", TONE[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      <div>{children}</div>
    </div>
  );
}

const fieldCls = "w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-graphite placeholder:text-muted/70 focus:border-petrol focus:outline-none aria-[invalid=true]:border-err";

export function Field({ label, hint, error, children, className, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-graphite">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs text-err">{error}</p>}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cx(fieldCls, className)} {...p} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...p }, ref) {
  return <select ref={ref} className={cx(fieldCls, "pr-8", className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cx(fieldCls, className)} {...p} />;
});

export function Checkbox({ label, checked, onChange, id, description }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; id?: string; description?: ReactNode }) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <div className="flex items-start gap-2">
      <input id={cid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-petrol" />
      <label htmlFor={cid} className="text-sm">
        {label}
        {description && <span className="block text-xs text-muted">{description}</span>}
      </label>
    </div>
  );
}

/** Zugängliche Tabs (Pfeiltasten). */
export function Tabs<T extends string>({ value, onChange, items, label, className }: { value: T; onChange: (v: T) => void; items: Array<{ value: T; label: ReactNode; disabled?: boolean }>; label: string; className?: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  return (
    <div role="tablist" aria-label={label} className={cx("inline-flex flex-wrap gap-1 rounded-md border border-line bg-white p-1", className)}>
      {items.map((it, i) => (
        <button
          key={it.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          type="button"
          aria-selected={value === it.value}
          tabIndex={value === it.value ? 0 : -1}
          disabled={it.disabled}
          onClick={() => onChange(it.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const enabled = items.map((x, j) => (x.disabled ? -1 : j)).filter((j) => j >= 0);
            const pos = enabled.indexOf(i);
            const next = enabled[(pos + (e.key === "ArrowRight" ? 1 : enabled.length - 1)) % enabled.length]!;
            refs.current[next]?.focus();
            onChange(items[next]!.value);
          }}
          className={cx(
            "min-h-9 rounded px-3 text-sm font-medium transition-colors disabled:opacity-40",
            value === it.value ? "bg-petrol text-white" : "text-graphite hover:bg-petrol-soft",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** Modaler Dialog auf Basis von <dialog> (Fokusfalle und Escape nativ). */
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className={cx("m-auto w-[calc(100%-1rem)] rounded-lg border border-line bg-white p-0 text-graphite shadow-xl", wide ? "max-w-3xl" : "max-w-xl")}
    >
      {open && (
        <div className="flex max-h-[90vh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-base font-semibold">{title}</h2>
            <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:bg-paper" aria-label="Dialog schließen">
              <X size={18} aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto px-4 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Icon aus public/assets/icons (färbbar über currentColor). */
export function AssetIcon({ name, size = 20, className, label }: { name: string; size?: number; className?: string; label?: string }) {
  const url = `url(${asset(`/assets/icons/${name}.svg`)})`;
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx("mp-icon", className)}
      style={{ width: size, height: size, maskImage: url, WebkitMaskImage: url }}
    />
  );
}

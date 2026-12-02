import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "echo";
type Size = "sm" | "md" | "lg";
const variants: Record<Variant, string> = {
  primary: "bg-brand-amber text-text-on-amber hover:bg-brand-amber-hover active:bg-brand-amber-press",
  secondary: "border border-border-strong text-text-primary hover:bg-bg-raised",
  danger: "border border-status-incident text-status-incident hover:bg-bg-raised",
  ghost: "text-text-primary hover:bg-bg-raised",
  echo: "border border-echo-violet text-echo-violet hover:bg-bg-raised",
};
const sizes: Record<Size, string> = { sm: "h-8 px-3 text-small", md: "h-10 px-4 text-body", lg: "h-[52px] px-6 text-[16px]" };

export const buttonClass = (variant: Variant = "primary", size: Size = "md", extra?: string) =>
  cx(
    "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap select-none",
    "transition-[background-color,transform,opacity] duration-[var(--uh-duration-fast)] ease-[var(--ease-ui)] active:scale-[0.97]",
    "disabled:pointer-events-none disabled:opacity-40",
    variants[variant],
    sizes[size],
    extra,
  );

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  ({ variant, size, className, type = "button", ...p }, ref) => <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...p} />,
);
Button.displayName = "Button";

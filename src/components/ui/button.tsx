import Link from "next/link";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "dark"
  | "outline"
  | "ghost"
  | "light"
  | "outline-light";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const baseClasses =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold leading-none transition-[transform,box-shadow,background-color,color,border-color] duration-150 disabled:pointer-events-none disabled:translate-y-0 disabled:opacity-55 disabled:shadow-none";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-ink bg-signal text-ink shadow-[3px_3px_0_0_var(--color-ink)] hover:-translate-y-0.5 hover:bg-signal-deep hover:text-white hover:shadow-[4px_4px_0_0_var(--color-ink)] active:translate-y-0 active:shadow-[1px_1px_0_0_var(--color-ink)]",
  dark: "border border-ink bg-ink text-paper shadow-[3px_3px_0_0_var(--color-signal)] hover:-translate-y-0.5 hover:bg-forest hover:shadow-[4px_4px_0_0_var(--color-signal)] active:translate-y-0 active:shadow-[1px_1px_0_0_var(--color-signal)]",
  outline:
    "border border-ink bg-paper-raised text-ink shadow-[3px_3px_0_0_var(--color-ink)] hover:-translate-y-0.5 hover:bg-white hover:shadow-[4px_4px_0_0_var(--color-ink)] active:translate-y-0 active:shadow-[1px_1px_0_0_var(--color-ink)]",
  ghost: "border border-transparent bg-transparent text-ink hover:bg-ink/5",
  light:
    "border border-paper bg-paper text-ink shadow-[3px_3px_0_0_rgba(243,239,230,0.22)] hover:-translate-y-0.5 hover:bg-white active:translate-y-0",
  "outline-light":
    "border border-paper/30 bg-transparent text-paper hover:border-paper hover:bg-paper/10",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[0.95rem]",
  icon: "size-11 p-0",
};

export function buttonVariants({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(baseClasses, variantClasses[variant], sizeClasses[size], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
}

type ButtonLinkProps = React.ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
}

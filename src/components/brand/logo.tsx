import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  href?: string | null;
  inverted?: boolean;
  wordmark?: boolean;
};

export function Logo({
  className,
  href = "/",
  inverted = false,
  wordmark = true,
}: LogoProps) {
  const content = (
    <>
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-[11px]",
          inverted
            ? "bg-paper shadow-[0_0_0_1px_rgba(243,239,230,0.2)]"
            : "bg-ink shadow-[0_0_0_1px_rgba(22,33,27,0.08)]",
        )}
      >
        <svg
          viewBox="0 0 32 32"
          className="size-8"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M7 10.5h8.2c5.6 0 5.2 11.5 10.4 11.5"
            fill="none"
            stroke={inverted ? "#16211b" : "#f3efe6"}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="7" cy="10.5" r="2.9" fill="#f25a2b" />
          <circle
            cx="25.6"
            cy="22"
            r="2.9"
            fill={inverted ? "#1c3a2f" : "#c9f16c"}
          />
        </svg>
      </span>
      {wordmark ? (
        <span
          className={cn(
            "font-display text-[1.45rem] leading-none font-bold tracking-[-0.045em]",
            inverted ? "text-paper" : "text-ink",
          )}
        >
          Relay
        </span>
      ) : null}
    </>
  );

  const classes = cn("inline-flex items-center gap-2.5 rounded-lg", className);

  if (!href) {
    return <span className={classes}>{content}</span>;
  }

  return (
    <Link href={href} className={classes} aria-label="Relay home">
      {content}
    </Link>
  );
}

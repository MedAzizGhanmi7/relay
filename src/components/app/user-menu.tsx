"use client";

import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import { cn, getInitials } from "@/lib/utils";

export function UserMenu({
  slug,
  user,
  variant,
}: {
  slug: string;
  user: {
    name: string;
    email: string;
  };
  variant: "sidebar" | "mobile";
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const initials = getInitials(user.name);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {variant === "sidebar" ? (
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-haspopup="true"
          aria-expanded={open}
          className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-2 py-2 text-left transition-colors hover:border-line hover:bg-paper"
        >
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-forest text-xs font-bold text-paper"
            aria-hidden="true"
          >
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm leading-tight font-bold">
              {user.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-ink-muted">
              {user.email}
            </span>
          </span>
          <span className="sr-only">Account menu</span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-ink-muted transition-transform",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-haspopup="true"
          aria-expanded={open}
          className="inline-flex size-10 items-center justify-center rounded-full bg-forest text-xs font-bold text-paper"
        >
          <span aria-hidden="true">{initials}</span>
          <span className="sr-only">Account menu</span>
        </button>
      )}

      {open ? (
        <div
          className={cn(
            "absolute z-50 w-64 overflow-hidden rounded-2xl border border-ink bg-paper-raised shadow-[6px_6px_0_0_var(--color-ink)]",
            variant === "sidebar"
              ? "bottom-full left-0 mb-2"
              : "top-full right-0 mt-2",
          )}
        >
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-bold text-ink">{user.name}</p>
            <p className="mt-0.5 truncate text-xs text-ink-muted">
              {user.email}
            </p>
          </div>
          <div className="p-1.5">
            <Link
              href="/account"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <UserRound className="size-4" aria-hidden="true" />
              Account
            </Link>
            <Link
              href={`/app/${slug}/settings`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <Settings className="size-4" aria-hidden="true" />
              Settings
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

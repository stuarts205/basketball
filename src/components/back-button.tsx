"use client";
import { BracketIcon, ChevronLeftIcon } from "@/lib/icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React from "react";

// Returns to the bracket this page was opened from, or to `fallbackHref`
// when it was opened directly. Drawn as a chevron and the bracket icon;
// `label` names it for screen readers and on hover.
export function BackButton({
  fallbackHref,
  label,
}: {
  fallbackHref: string;
  label: string;
}) {
  const router = useRouter();
  return (
    <Link
      href={fallbackHref}
      onClick={(event) => {
        if (window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
      aria-label={label}
      title={label}
      className="mb-4 inline-flex items-center gap-1 self-start rounded-md bg-transparent px-3 py-2.5 text-white hover:bg-white/10"
    >
      <ChevronLeftIcon />
      <BracketIcon />
    </Link>
  );
}

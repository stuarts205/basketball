"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React from "react";

// Returns to the page this one was opened from, or to `fallbackHref` when it
// was opened directly.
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
      className="mb-4 inline-flex items-center gap-1.5 self-start rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
    >
      <span aria-hidden>&larr;</span>
      {label}
    </Link>
  );
}

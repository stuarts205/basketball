"use client";
import React, { useSyncExternalStore } from "react";

const format = (iso: string, timeZone?: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

// The viewer's time zone never changes while the page is open.
const subscribe = () => () => {};

// A date and time in the viewer's own time zone, like "Jan 1, 2:00 PM".
// The server doesn't know the viewer's zone, so it renders Eastern time,
// which the browser replaces with local time.
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => format(iso),
    () => format(iso, "America/New_York"),
  );
  return <time dateTime={iso}>{text}</time>;
}

"use client";
import React, { useState } from "react";
import { LoadBracketButton } from "./load-bracket-button";

// Shown over a Live Bracket page's empty mock bracket until the tournament or
// playoff is loaded. The super admin can load it from here; anyone can close
// the message and look at the empty bracket.
export const NoBracketModal = ({
  title,
  description,
  loadEndpoint,
  loadLabel,
  canLoad,
}: {
  title: string;
  description: string;
  // Where the load button posts, e.g. /api/admin/bracket.
  loadEndpoint: string;
  loadLabel: string;
  // Only the super admin can load a bracket.
  canLoad: boolean;
}) => {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="no-bracket-title"
        className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-center shadow-lg"
      >
        <h2 id="no-bracket-title" className="mb-1 text-2xl font-bold text-gray-800">
          {title}
        </h2>
        <p className="mb-6 text-sm text-gray-500">{description}</p>
        <div className="flex flex-col items-center gap-3">
          {canLoad && (
            <LoadBracketButton endpoint={loadEndpoint} label={loadLabel} />
          )}
          <button
            type="button"
            autoFocus={!canLoad}
            onClick={() => setOpen(false)}
            className="rounded border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

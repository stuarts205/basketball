"use client";
import { ResetIcon } from "@/lib/icons";
import { BracketSummary } from "@/lib/types";
import React, { useState } from "react";
import { BracketConfirmModal } from "./bracket-confirm-modal";

// Clears every pick in the playoff bracket on screen, after confirming.
// Disabled once the playoff's first game has started.
export const CfpResetPicksButton = ({
  groupId,
  groupName,
  bracket,
  disabled = false,
}: {
  groupId: string;
  groupName: string;
  bracket: BracketSummary;
  disabled?: boolean;
}) => {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        disabled={disabled}
        title={
          disabled
            ? "Picks can't be reset once the playoff has started"
            : undefined
        }
        className="flex items-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white"
      >
        <ResetIcon />
        Reset picks
      </button>
      {confirming && (
        <BracketConfirmModal
          sport="cfp"
          action="reset"
          groupId={groupId}
          groupName={groupName}
          bracket={bracket}
          viewingNumber={bracket.number}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
};

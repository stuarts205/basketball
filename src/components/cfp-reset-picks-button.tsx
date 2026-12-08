"use client";
import { ResetIcon } from "@/lib/icons";
import { BracketSummary } from "@/lib/types";
import React, { useState } from "react";
import { BracketConfirmModal } from "./bracket-confirm-modal";

// Clears every pick in the playoff bracket on screen, after confirming.
export const CfpResetPicksButton = ({
  groupId,
  groupName,
  bracket,
}: {
  groupId: string;
  groupName: string;
  bracket: BracketSummary;
}) => {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="flex items-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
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

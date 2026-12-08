"use client";
import { CfpBracketState } from "@/lib/cfp-bracket";
import React from "react";
import { CfpBracketView } from "./cfp-bracket-view";

// The playoff's real games and results; nothing here can be picked. A client
// component so the server page needn't pass a click handler, like
// LiveBracketView for basketball.
export const CfpLiveBracketView = ({ state }: { state: CfpBracketState }) => (
  <fieldset
    disabled
    className="flex min-w-0 flex-1 flex-col lg:justify-center [&_button]:pointer-events-none"
  >
    <CfpBracketView state={state} onSelectTeam={() => {}} />
  </fieldset>
);

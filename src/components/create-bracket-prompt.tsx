import { PlusIcon } from "@/lib/icons";

// Shown on a My Bracket page until the user creates their first bracket in
// the group, which they do with the + next to My Bracket in the sidebar.
// Centered in the space left under the page header, so its parent should be
// a full-height flex column.
export const CreateBracketPrompt = ({ groupName }: { groupName: string }) => (
  <div className="flex flex-1 items-center justify-center pb-16">
    <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
      <h2 className="mb-1 text-2xl font-bold text-gray-800">No bracket yet</h2>
      <p className="text-sm text-gray-500">
        To start picking for {groupName}, click{" "}
        <span className="inline-flex translate-y-0.5 items-center rounded bg-sideline-900 p-0.5 text-white">
          <PlusIcon />
        </span>{" "}
        next to My Bracket in the menu to create your bracket.
      </p>
    </div>
  </div>
);

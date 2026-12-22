// TEMPORARY mock preview: BYU vs Georgia live. Delete this folder after
// review.
import { mockBracket } from "./mock";
import { PreviewView } from "./view";

export const dynamic = "force-dynamic";

export default function PreviewPage() {
  return <PreviewView state={mockBracket()} />;
}

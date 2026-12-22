import { AuthForm } from "@/components/auth-form";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { seasonHome } from "@/lib/seasons";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() });
  // Signed-in users start on the live bracket of the sport in season.
  if (session) redirect(seasonHome());

  return (
    <div className="flex min-h-screen items-center justify-center bg-lobby p-6">
      <AuthForm />
    </div>
  );
}

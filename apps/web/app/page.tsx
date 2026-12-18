"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Spinner } from "@/components/ui";
import { needsOnboarding, useMe } from "@/lib/session";

/** Entry: route to onboarding or the dashboard depending on the session. */
export default function Index() {
  const router = useRouter();
  const me = useMe();
  useEffect(() => {
    if (me.error) router.replace("/onboarding");
    else if (me.data) router.replace(needsOnboarding(me.data) ? "/onboarding" : "/home");
  }, [me.data, me.error, router]);
  return (
    <main className="grid min-h-dvh place-items-center text-muted" role="status" aria-label="Loading">
      <Spinner className="size-6" />
    </main>
  );
}

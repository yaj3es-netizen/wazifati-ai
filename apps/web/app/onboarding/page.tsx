import type { Metadata } from "next";
import { Suspense } from "react";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = { title: "ابدأ · Get started" };

export default function Page() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}

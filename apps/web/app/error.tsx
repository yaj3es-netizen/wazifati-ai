"use client";
import { ErrorState } from "@/components/ui";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <main className="grid min-h-dvh place-items-center"><ErrorState error={error} onRetry={reset} /></main>;
}

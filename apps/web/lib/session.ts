"use client";
import { api } from "./api";
import { useQuery } from "./query";

export function useMe() {
  return useQuery("me", api.me);
}

export function useConfig() {
  return useQuery("config", api.config);
}

/** Onboarding is complete once the two required inputs exist (CV + location); connections are optional. */
export function needsOnboarding(me: { onboarding: { has_cv: boolean; has_location: boolean }; search_status: string }) {
  return !(me.onboarding.has_cv && me.onboarding.has_location) || me.search_status === "idle";
}

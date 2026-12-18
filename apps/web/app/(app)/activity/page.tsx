"use client";
import { ActivityFeed } from "@/components/activity";
import { Card, PageHeader } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/session";

export default function ActivityPage() {
  const { t } = useI18n();
  const me = useMe();
  return (
    <div>
      <PageHeader title={t("act.title")} desc={t("act.emptyDesc")} />
      <Card aria-label={t("act.title")}><ActivityFeed limit={30} live={me.data?.search_status === "running"} paged /></Card>
    </div>
  );
}

"use client";
import { ApprovalList, ApproveAllButton, useApprovals } from "@/components/approvals";
import { Card, PageHeader } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export default function ApprovalsPage() {
  const { t, num } = useI18n();
  const q = useApprovals();
  const d = q.data;
  return (
    <div>
      <PageHeader title={t("appr.title")} desc={t("appr.desc")} action={d ? <ApproveAllButton data={d} size="lg" /> : undefined} />
      {d && d.items.length > 0 && (
        <p className="mb-3 text-sm text-muted" data-testid="approvals-cap">{t("appr.cap", { sent: num(d.sent_today), cap: num(d.daily_cap), remaining: num(d.remaining) })}</p>
      )}
      <Card aria-label={t("appr.title")}><ApprovalList bordered={false} /></Card>
    </div>
  );
}

"use client";
import { useState } from "react";
import { ContactList } from "@/components/contacts";
import { Card, PageHeader, Switch } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export default function ContactsPage() {
  const { t } = useI18n();
  const [verified, setVerified] = useState(false);
  return (
    <div>
      <PageHeader title={t("contacts.title")} desc={t("contacts.desc")} />
      <Card aria-label={t("contacts.title")}>
        <div className="px-5"><Switch checked={verified} onChange={setVerified} label={t("contacts.verifiedOnly")} /></div>
        <ContactList limit={100} verified={verified} />
      </Card>
    </div>
  );
}

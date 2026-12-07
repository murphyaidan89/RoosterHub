import type { Metadata } from "next";

import { InboxView } from "@/components/inbox/inbox-view";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { lookups, staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage() {
  const hub = await staffHub();
  const names = await lookups(hub);
  const threads = (await hub.load("emailThreads")).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return (
    <PageBody wide>
      <PageHeader title="Inbox" description="Your mail and the shared mailboxes, linked to clients and projects. Replies are drafted for you and only go out once someone approves them." />
      <InboxView
        threads={threads.map((row) => ({
          id: row.id,
          subject: row.subject,
          fromName: row.fromName,
          fromEmail: row.fromEmail,
          mailbox: row.mailbox,
          snippet: row.snippet,
          body: row.body,
          receivedAt: row.receivedAt,
          clientId: row.clientId,
          projectId: row.projectId,
          unread: row.unread,
          needsReply: row.needsReply,
          summary: row.summary,
          draftReply: row.draftReply,
          status: row.status,
        }))}
        clients={names.clients}
        projects={names.projects}
        canMakeLeads={hub.isLeadership}
      />
    </PageBody>
  );
}

import type { Metadata } from "next";

import { draftEstimate } from "@/app/actions/agents";
import { winLead } from "@/app/actions/sales";
import { Panel } from "@/components/dashboard/parts";
import { ActionButton } from "@/components/data/action-button";
import { TableBlock } from "@/components/data/table-block";
import { guardSection } from "@/components/page/no-access";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { f, inForm } from "@/lib/fields";
import { optionLabel } from "@/lib/labels";
import { lookups, plain, staffHub } from "@/lib/hub";
import { formatMoneyWhole } from "@/lib/money";

export const metadata: Metadata = { title: "Clients & sales" };

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const blocked = guardSection(hub, "sales");
  if (blocked) return blocked;
  const { tab = "pipeline" } = await searchParams;
  const names = await lookups(hub);
  const [leads, clients, estimates, rateCard, packages, prices, caseStudies, pitches, feedback] = await Promise.all([
    hub.load("leads"),
    hub.load("clients"),
    hub.load("estimates"),
    hub.load("rateCard"),
    hub.load("packages"),
    hub.load("packagePrices"),
    hub.load("caseStudies"),
    hub.load("pitches"),
    hub.load("clientFeedback"),
  ]);
  const open = leads.filter((row) => row.stage !== "won" && row.stage !== "lost");
  const weighted = open.reduce((sum, row) => sum + (row.value.currency === "EUR" ? row.value.amountCents * (row.probability / 100) : 0), 0);
  const needEstimate = open.filter((row) => (row.stage === "qualified" || row.stage === "brief_received") && !estimates.some((est) => est.leadId === row.id));
  const priceFor = new Map(prices.map((row) => [row.packageId, row.price]));
  // Leads close to a yes (or marked won without a project yet): one press makes the project.
  const readyToWin = leads.filter(
    (row) => !row.projectId && row.stage !== "lost" && (row.stage === "won" || row.stage === "negotiating" || row.stage === "estimate_sent" || estimates.some((est) => est.leadId === row.id && est.status === "approved")),
  );

  return (
    <PageBody wide>
      <PageHeader title="Clients & sales" description={`Clients, the pipeline from first enquiry to won work, estimates and the rate card. Weighted pipeline: ${formatMoneyWhole(weighted, "EUR")}.`}>
        <Tabs
          base="/sales"
          active={tab}
          tabs={[
            { id: "pipeline", label: "Pipeline", count: open.length },
            { id: "clients", label: "Clients", count: clients.length },
            { id: "estimates", label: "Estimates", count: estimates.filter((row) => row.status === "draft" || row.status === "sent").length },
            { id: "packages", label: "Packages" },
            { id: "ratecard", label: "Rate card" },
            { id: "casestudies", label: "Case studies" },
            { id: "pitches", label: "Pitches" },
            { id: "feedback", label: "Feedback" },
          ]}
        />
      </PageHeader>

      {tab === "pipeline" && (
        <div className="flex flex-col gap-4">
          {readyToWin.length > 0 && (
            <Panel title="Ready to win" description="When the client says yes, press Won: it makes the project with the client, brief, shoot dates and price from the estimate, puts the estimate's lines on the Budget tab and sets up the deposit and final invoices to raise.">
              <ul className="flex flex-col divide-y" data-testid="ready-to-win">
                {readyToWin.map((lead) => {
                  const approved = estimates.some((est) => est.leadId === lead.id && est.status === "approved");
                  return (
                    <li key={lead.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        <span className="font-medium">{lead.name}</span> <span className="text-muted-foreground">· {lead.company} · {lead.stage === "won" ? "marked won, no project yet" : approved ? "estimate approved" : optionLabel("leadStage", lead.stage)}</span>
                      </span>
                      <ActionButton action={winLead.bind(null, lead.id)} label={lead.stage === "won" ? "Make the project" : "Won: make the project"} variant="default" then="/projects/{id}" confirm={lead.stage === "won" ? undefined : `Mark ${lead.name} as won and make its project?`} />
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          {needEstimate.length > 0 && (
            <Panel title="Ready for an estimate" description="The estimate builder drafts one from the closest package and the rate card. You check the lines before anything is sent.">
              <ul className="flex flex-col divide-y">
                {needEstimate.map((lead) => (
                  <li key={lead.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      <span className="font-medium">{lead.name}</span> <span className="text-muted-foreground">· {lead.company}</span>
                    </span>
                    <ActionButton action={draftEstimate.bind(null, lead.id)} label="Draft estimate" ai then="/sales/estimates/{id}" />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <TableBlock
            hub={hub}
            table="leads"
            tableKey="leads"
            rows={plain(leads)}
            fields={inForm(
              [
                f.text("name", "Opportunity", { width: "18rem" }),
                f.text("company", "Company"),
                f.ref("clientId", "Client", names.clients),
                f.sel("stage", "Stage", "leadStage"),
                f.money("value", "Value"),
                f.num("probability", "Chance %"),
                f.text("source", "Source"),
                f.date("expectedStart", "Expected start"),
                f.ref("ownerId", "Owner", names.people),
                f.sel("template", "Template", "template", { hidden: true }),
                f.sel("tier", "Tier", "tier", { hidden: true }),
                f.long("brief", "Brief"),
                f.ref("projectId", "Project", names.projects, "/projects/{id}", { hidden: true }),
              ],
              ["name", "company", "clientId", "stage", "value", "probability", "source", "expectedStart", "template", "tier", "brief"],
              ["name", "company"],
            )}
            titleField="name"
            views={["kanban", "grid", "calendar", "form"]}
            kanbanField="stage"
            dateField="expectedStart"
            canCreate
            createLabel="New lead"
            createDefaults={{ stage: "new", probability: 20, source: "Referral", ownerId: hub.user.id, value: { amountCents: 0, currency: "EUR" } }}
          />
        </div>
      )}

      {tab === "clients" && (
        <TableBlock
          hub={hub}
          table="clients"
          tableKey="clients"
          rows={plain(clients)}
          fields={inForm(
            [
              f.text("name", "Client", { width: "16rem" }),
              f.sel("kind", "Kind", "clientKind"),
              f.tags("brands", "Brands"),
              f.ref("ownerId", "Account owner", names.people),
              f.text("currency", "Currency"),
              f.num("paymentTermsDays", "Payment terms (days)"),
              f.num("seasonMonth", "Season starts (month)", { hidden: true }),
              f.text("billingAddress", "Billing address", { hidden: true }),
              f.text("accountingId", "Xero contact", { hidden: true }),
              f.url("website", "Website"),
            ],
            ["name", "kind", "brands", "ownerId", "currency", "paymentTermsDays", "billingAddress", "website"],
            ["name", "kind"],
          )}
          titleField="name"
          views={["grid", "gallery", "form"]}
          galleryFields={["kind", "brands", "ownerId"]}
          canCreate
          createLabel="Add client"
          createDefaults={{ currency: "EUR", paymentTermsDays: 30, brands: [], billingAddress: "" }}
          clientComments={false}
        />
      )}

      {tab === "estimates" && (
        <TableBlock
          hub={hub}
          table="estimates"
          tableKey="estimates"
          rows={plain(estimates)}
          fields={[
            f.text("number", "Estimate", { width: "7rem" }),
            f.text("title", "Title", { width: "18rem" }),
            f.ref("clientId", "Client", names.clients),
            f.sel("status", "Status", "estimateStatus"),
            f.money("subtotal", "Before VAT", { editable: false }),
            f.money("total", "Total", { editable: false }),
            f.num("version", "Version", { editable: false }),
            f.date("sentOn", "Sent"),
            f.date("validUntil", "Valid until"),
          ]}
          titleField="title"
          views={["grid", "kanban"]}
          kanbanField="status"
          href="/sales/estimates/{id}"
        />
      )}

      {tab === "packages" && (
        <TableBlock
          hub={hub}
          table="packages"
          tableKey="packages"
          rows={plain(packages.map((row) => ({ ...row, price: priceFor.get(row.id) ?? null, deliverableCount: row.deliverables.reduce((sum, d) => sum + d.count, 0) })))}
          fields={[
            f.text("name", "Package", { width: "16rem" }),
            f.sel("template", "Template", "template", { editable: false }),
            f.sel("tier", "Tier", "tier", { editable: false }),
            f.money("price", "Price", { editable: false }),
            f.num("shootDays", "Shoot days"),
            f.num("deliverableCount", "Deliverables", { editable: false }),
            f.num("reviewRounds", "Review rounds"),
            f.num("turnaroundDays", "Turnaround (days)"),
            f.tags("crewRoles", "Crew"),
            f.tags("formats", "Formats", { hidden: true }),
            f.tags("extras", "Extras", { hidden: true }),
            f.long("positioning", "Positioning"),
          ]}
          titleField="name"
          views={["grid", "gallery"]}
          galleryFields={["template", "tier", "price", "positioning"]}
          presets={[{ name: "By template", config: { groupBy: "template" } }]}
        />
      )}

      {tab === "ratecard" && (
        <TableBlock
          hub={hub}
          table="rateCard"
          tableKey="rateCard"
          rows={plain(rateCard)}
          fields={inForm(
            [f.text("item", "Item", { width: "18rem" }), f.sel("category", "Category", "rateCategory"), f.text("unit", "Unit"), f.money("cost", "Our cost"), f.money("sell", "We charge"), f.bool("active", "Active")],
            ["item", "category", "unit", "cost", "sell", "active"],
            ["item", "category", "unit"],
          )}
          titleField="item"
          views={["grid", "form"]}
          canCreate
          createLabel="Add rate"
          createDefaults={{ active: true, unit: "day" }}
          presets={[{ name: "By category", config: { groupBy: "category" } }]}
        />
      )}

      {tab === "casestudies" && (
        <TableBlock
          hub={hub}
          table="caseStudies"
          tableKey="caseStudies"
          rows={plain(caseStudies)}
          fields={inForm(
            [f.text("title", "Case study", { width: "18rem" }), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.sel("status", "Status", "caseStudyStatus"), f.long("summary", "Summary"), f.long("results", "Results"), f.url("publishedUrl", "Published at")],
            ["title", "projectId", "summary", "results"],
            ["title", "projectId"],
          )}
          titleField="title"
          views={["kanban", "grid", "form"]}
          kanbanField="status"
          canCreate
          createLabel="New case study"
          createDefaults={{ status: "draft", results: "", summary: "" }}
        />
      )}

      {tab === "pitches" && (
        <TableBlock
          hub={hub}
          table="pitches"
          tableKey="pitches"
          rows={plain(pitches)}
          fields={inForm(
            [f.text("prospect", "Prospect", { width: "16rem" }), f.sel("kind", "Kind", "pitchKind"), f.date("due", "Due"), f.sel("status", "Status", "pitchStatus"), f.url("deckUrl", "Deck"), f.ref("leadId", "Lead", Object.fromEntries(leads.map((row) => [row.id, row.name])))],
            ["prospect", "kind", "due", "deckUrl"],
            ["prospect", "due"],
          )}
          titleField="prospect"
          views={["grid", "kanban", "calendar", "form"]}
          kanbanField="status"
          dateField="due"
          canCreate
          createLabel="New pitch"
          createDefaults={{ status: "drafting", kind: "credentials" }}
        />
      )}

      {tab === "feedback" && (
        <TableBlock
          hub={hub}
          table="clientFeedback"
          tableKey="clientFeedback"
          rows={plain(feedback)}
          fields={[f.ref("clientId", "Client", names.clients), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.date("date", "Date"), f.num("score", "Score (0–10)"), f.text("comment", "Comment", { width: "24rem" })]}
          titleField="comment"
          views={["grid"]}
        />
      )}
    </PageBody>
  );
}

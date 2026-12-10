import type { Metadata } from "next";

import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader } from "@/components/page/page-header";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Knowledge & templates" };

export default async function KnowledgePage() {
  const hub = await staffHub();
  const names = await lookups(hub);
  const docs = await hub.load("knowledgeDocs");
  return (
    <PageBody wide>
      <PageHeader title="Knowledge & templates" description="SOPs, templates, retros and specs. Agents read these to write the way we do; anything marked for crew also shows in the crew portal." />
      <TableBlock
        hub={hub}
        table="knowledgeDocs"
        tableKey="knowledgeDocs"
        rows={plain(docs)}
        fields={inForm(
          [
            f.text("title", "Title", { width: "20rem" }),
            f.sel("kind", "Kind", "knowledgeKind"),
            f.tags("tags", "Tags"),
            f.ref("ownerId", "Owner", names.people),
            f.bool("crewVisible", "Crew can see"),
            f.long("body", "Content"),
          ],
          ["title", "kind", "tags", "body", "crewVisible"],
          ["title", "kind", "body"],
        )}
        titleField="title"
        views={["gallery", "grid", "form"]}
        galleryFields={["kind", "tags", "ownerId"]}
        canCreate
        createLabel="New document"
        createDefaults={{ ownerId: hub.user.id, crewVisible: false, tags: [] }}
        presets={[{ name: "By kind", config: { view: "grid", groupBy: "kind" } }]}
      />
    </PageBody>
  );
}

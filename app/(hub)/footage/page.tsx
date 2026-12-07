import type { Metadata } from "next";

import { TableBlock } from "@/components/data/table-block";
import { PageBody, PageHeader, Tabs } from "@/components/page/page-header";
import { f, inForm } from "@/lib/fields";
import { lookups, plain, staffHub } from "@/lib/hub";

export const metadata: Metadata = { title: "Footage library" };

export default async function FootagePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const hub = await staffHub();
  const { tab = "clips" } = await searchParams;
  const names = await lookups(hub);
  const [clips, licences] = await Promise.all([hub.load("footageClips"), hub.load("licences")]);
  const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);

  return (
    <PageBody wide>
      <PageHeader title="Footage library" description="Search past footage across every project. Files stay in Drive or Frame.io; the hub keeps the link and the usage rights for each clip.">
        <Tabs
          base="/footage"
          active={tab}
          tabs={[
            { id: "clips", label: "Clips", count: clips.length },
            { id: "licences", label: "Music & stock licences", count: licences.filter((row) => row.expires && row.expires <= soon).length },
          ]}
        />
      </PageHeader>
      {tab === "clips" && (
        <TableBlock
          hub={hub}
          table="footageClips"
          tableKey="footageClips"
          rows={plain(clips)}
          fields={inForm(
            [
              f.text("title", "Clip", { width: "18rem" }),
              f.ref("projectId", "Project", names.projects, "/projects/{id}"),
              f.tags("tags", "Tags"),
              f.text("shotType", "Shot type"),
              f.text("timeOfDay", "Time of day"),
              f.text("season", "Season"),
              f.sel("owner", "Rights", "clipOwner"),
              f.text("usage", "Usage"),
              f.date("expires", "Rights expire"),
              f.bool("reusable", "Reusable"),
              f.bool("aiTagged", "AI-tagged", { hidden: true }),
              f.url("url", "Link"),
            ],
            ["title", "projectId", "url", "tags", "shotType", "timeOfDay", "season", "owner", "usage", "expires", "reusable"],
            ["title", "projectId", "url"],
          )}
          titleField="title"
          views={["gallery", "grid", "form"]}
          galleryFields={["projectId", "tags", "owner", "expires"]}
          canCreate
          createLabel="Add clip"
          createDefaults={{ owner: "rooster", reusable: true, aiTagged: false, tags: [], usage: "All social, worldwide" }}
          presets={[
            { name: "Reusable", config: { filters: {} } },
            { name: "Aerials", config: { search: "aerial" } },
            { name: "Golden hour", config: { search: "golden" } },
          ]}
        />
      )}
      {tab === "licences" && (
        <TableBlock
          hub={hub}
          table="licences"
          tableKey="licences"
          rows={plain(licences)}
          fields={inForm(
            [f.text("asset", "Asset", { width: "16rem" }), f.text("source", "Source"), f.text("kind", "Kind"), f.ref("projectId", "Project", names.projects, "/projects/{id}"), f.text("territories", "Territories"), f.date("start", "From"), f.date("expires", "Expires")],
            ["asset", "source", "kind", "projectId", "territories", "start", "expires"],
            ["asset", "source", "start"],
          )}
          titleField="asset"
          views={["grid", "calendar", "form"]}
          dateField="expires"
          canCreate
          createLabel="Add licence"
          createDefaults={{ kind: "music", territories: "Worldwide" }}
        />
      )}
    </PageBody>
  );
}

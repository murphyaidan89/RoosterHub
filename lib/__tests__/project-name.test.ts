import { describe, expect, it } from "vitest";

import { clientShortName, projectDisplayName } from "@/lib/projects/name";

describe("project names", () => {
  it("shortens client names sensibly", () => {
    expect(clientShortName("Kilbrannagh Golf & Country Club")).toBe("Kilbrannagh");
    expect(clientShortName("The Harbour House Hotel")).toBe("Harbour House");
    expect(clientShortName("Rathcoole Castle Golf Resort")).toBe("Rathcoole Castle");
    expect(clientShortName("The K Club")).toBe("K Club");
    expect(clientShortName("Leinster Coastal Classic")).toBe("Leinster Coastal Classic");
    expect(clientShortName("Glenmara Hotel & Spa")).toBe("Glenmara");
  });

  it("leads with the client unless the name already says it", () => {
    expect(projectDisplayName("Kilbrannagh Golf & Country Club", "Summer film")).toBe("Kilbrannagh · Summer film");
    expect(projectDisplayName("The K Club", "The K Club")).toBe("The K Club");
    expect(projectDisplayName("The K Club", "Ryder Cup reels")).toBe("K Club · Ryder Cup reels");
  });
});

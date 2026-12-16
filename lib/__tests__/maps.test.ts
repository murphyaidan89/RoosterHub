import { describe, expect, it } from "vitest";

import { fromPhoton, getMapsAdapter, mockMaps } from "@/integrations/maps";

describe("place search", () => {
  it("turns a Photon result into a place with a readable address", () => {
    const place = fromPhoton({
      geometry: { coordinates: [-6.1198956, 53.4081786] },
      properties: { name: "Portmarnock Golf Club", street: "Golf Links Road", city: "Fingal", county: "County Dublin", country: "Ireland", countrycode: "IE" },
    });
    expect(place).toEqual({ name: "Portmarnock Golf Club", address: "Portmarnock Golf Club, Golf Links Road, Fingal, County Dublin, Ireland", lat: 53.4081786, lng: -6.1198956 });
  });

  it("names a street or town result when there's no place name", () => {
    expect(fromPhoton({ geometry: { coordinates: [-9.05, 53.27] }, properties: { city: "Galway", county: "County Galway", country: "Ireland" } })?.name).toBe("Galway");
  });

  it("puts the hub's saved locations first and keeps their ids", async () => {
    const results = await mockMaps.search("adare", [{ id: "loc-1", name: "Adare Manor", address: "Adare, Co. Limerick", lat: 52.56, lng: -8.79 }]);
    expect(results[0]).toMatchObject({ id: "loc-1", name: "Adare Manor" });
  });

  it("uses the built-in places under test", () => {
    expect(getMapsAdapter().provider).toBe("mock");
  });
});

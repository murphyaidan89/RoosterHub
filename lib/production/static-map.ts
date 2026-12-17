import { PNG } from "pngjs";

/**
 * A picture of the shoot location for the call sheet, as PNG bytes.
 * Google Static Maps when GOOGLE_MAPS_API_KEY is set (the Maps Static API
 * must be enabled on that key), otherwise OpenStreetMap tiles stitched
 * together with a pin. Returns null if neither answers, so the template's
 * placeholder picture stays and the directions link still works.
 */
export const MAP_WIDTH = 1200;
export const MAP_HEIGHT = 560;
const ZOOM = 15;
const TILE = 256;
const USER_AGENT = "RoosterProductionHub/1.0 (call sheets)";

type Fetch = typeof fetch;

async function googleStatic(lat: number, lng: number, key: string, fetchImpl: Fetch): Promise<Uint8Array | null> {
  const params = new URLSearchParams({
    center: `${lat},${lng}`,
    zoom: String(ZOOM),
    size: `${MAP_WIDTH / 2}x${MAP_HEIGHT / 2}`,
    scale: "2",
    format: "png",
    maptype: "roadmap",
    markers: `color:0x1c1b19|${lat},${lng}`,
    key,
  });
  const response = await fetchImpl(`https://maps.googleapis.com/maps/api/staticmap?${params}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("png")) return null;
  return new Uint8Array(await response.arrayBuffer());
}

/** World pixel position of a point at a zoom level (Web Mercator). */
export function worldPixel(lat: number, lng: number, zoom = ZOOM): { x: number; y: number } {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

function drawPin(png: PNG, cx: number, cy: number) {
  const ink = [0x1c, 0x1b, 0x19];
  const cream = [0xef, 0xe7, 0xd6];
  const set = (x: number, y: number, rgb: number[]) => {
    if (x < 0 || y < 0 || x >= png.width || y >= png.height) return;
    const i = (png.width * y + x) << 2;
    png.data[i] = rgb[0]; png.data[i + 1] = rgb[1]; png.data[i + 2] = rgb[2]; png.data[i + 3] = 255;
  };
  // A teardrop: circle above, point at (cx, cy).
  const r = 16;
  const top = cy - 2.4 * r;
  for (let y = Math.floor(top - r); y <= cy; y++) {
    for (let x = cx - r - 2; x <= cx + r + 2; x++) {
      const inCircle = (x - cx) ** 2 + (y - top) ** 2 <= (r + 2) ** 2;
      const t = (y - top) / (cy - top);
      const inPoint = y >= top && Math.abs(x - cx) <= (r + 2) * (1 - t);
      if (inCircle || inPoint) set(x, y, (x - cx) ** 2 + (y - top) ** 2 <= (r * 0.4) ** 2 ? cream : ink);
    }
  }
}

async function osmTiles(lat: number, lng: number, fetchImpl: Fetch): Promise<Uint8Array | null> {
  const centre = worldPixel(lat, lng);
  const left = Math.round(centre.x - MAP_WIDTH / 2);
  const top = Math.round(centre.y - MAP_HEIGHT / 2);
  const out = new PNG({ width: MAP_WIDTH, height: MAP_HEIGHT });
  out.data.fill(0xee);
  const jobs: Promise<void>[] = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + MAP_HEIGHT - 1) / TILE); ty++) {
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + MAP_WIDTH - 1) / TILE); tx++) {
      jobs.push(
        (async () => {
          const response = await fetchImpl(`https://tile.openstreetmap.org/${ZOOM}/${tx}/${ty}.png`, {
            headers: { "User-Agent": USER_AGENT },
            signal: AbortSignal.timeout(8000),
          });
          if (!response.ok) throw new Error(`tile ${response.status}`);
          const tile = PNG.sync.read(Buffer.from(await response.arrayBuffer()));
          const dx = tx * TILE - left;
          const dy = ty * TILE - top;
          for (let y = 0; y < tile.height; y++) {
            const oy = dy + y;
            if (oy < 0 || oy >= MAP_HEIGHT) continue;
            for (let x = 0; x < tile.width; x++) {
              const ox = dx + x;
              if (ox < 0 || ox >= MAP_WIDTH) continue;
              const si = (tile.width * y + x) << 2;
              const di = (MAP_WIDTH * oy + ox) << 2;
              out.data[di] = tile.data[si]; out.data[di + 1] = tile.data[si + 1]; out.data[di + 2] = tile.data[si + 2]; out.data[di + 3] = 255;
            }
          }
        })(),
      );
    }
  }
  await Promise.all(jobs);
  drawPin(out, Math.round(centre.x - left), Math.round(centre.y - top));
  return new Uint8Array(PNG.sync.write(out));
}

export async function locationMap(lat: number | null | undefined, lng: number | null | undefined, fetchImpl: Fetch = fetch): Promise<{ png: Uint8Array; source: "google" | "osm" } | null> {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (key) {
    const png = await googleStatic(lat, lng, key, fetchImpl).catch(() => null);
    if (png) return { png, source: "google" };
  }
  const png = await osmTiles(lat, lng, fetchImpl).catch((error) => {
    console.error("Map tiles unavailable", error);
    return null;
  });
  return png ? { png, source: "osm" } : null;
}

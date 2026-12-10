/**
 * Weather behind an adapter (CLAUDE.md rule 4). Live forecasts come from
 * Open-Meteo, which is free and needs no key (WEATHER_PROVIDER=mock turns it
 * off). If Open-Meteo can't be reached the mock answers instead. The mock gives a stable,
 * believable forecast per place and date, so the calendar, the 72h/24h
 * checks and the call sheet work with no key. Beyond 14 days it returns
 * typical weather for the date and place, clearly labelled.
 */
export type DayForecast = {
  date: string;
  kind: "forecast" | "typical";
  summary: string;
  icon: "sun" | "cloud-sun" | "cloud" | "rain" | "wind";
  tempC: number;
  rainPct: number;
  windMph: number;
  sunrise: string;
  sunset: string;
  goldenHour: string;
};

export interface WeatherAdapter {
  readonly live: boolean;
  forecast(place: { lat: number; lng: number; name: string }, date: string, today: string): Promise<DayForecast>;
}

/** Overrides so the starting records tell their story (a bad day this week). */
const SCRIPTED: Record<string, Partial<DayForecast>> = {};
export function scriptForecast(key: string, forecast: Partial<DayForecast>) {
  SCRIPTED[key] = forecast;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return Math.abs(h);
}

function sun(date: string, lat: number) {
  const day = Math.floor((Date.parse(date) - Date.parse(`${date.slice(0, 4)}-01-01`)) / 86400000);
  const season = Math.cos(((day - 172) / 365) * 2 * Math.PI); // 1 at midsummer
  const half = 6 + season * (lat > 54 ? 3.4 : 3) + 0.2; // hours from solar noon
  const noon = 13.4; // Irish summer/winter offset approximated
  const fmt = (hours: number) => `${String(Math.floor(hours)).padStart(2, "0")}:${String(Math.round((hours % 1) * 60)).padStart(2, "0")}`;
  return { sunrise: fmt(noon - half), sunset: fmt(noon + half), golden: fmt(noon + half - 1) };
}

export const mockWeather: WeatherAdapter = {
  live: false,
  async forecast(place, date, today) {
    const days = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
    const seed = hash(`${place.name}|${date}`);
    const month = Number(date.slice(5, 7));
    const winter = month <= 2 || month >= 11;
    const rainPct = Math.min(95, (seed % 55) + (winter ? 20 : 5));
    const windMph = 6 + (seed % 17) + (winter ? 4 : 0);
    const tempC = (winter ? 5 : 13) + (seed % 6);
    const { sunrise, sunset, golden } = sun(date, place.lat);
    const icon: DayForecast["icon"] = rainPct > 60 ? "rain" : windMph > 20 ? "wind" : rainPct > 35 ? "cloud" : rainPct > 20 ? "cloud-sun" : "sun";
    const summary = rainPct > 60 ? "Showers, heavy at times" : windMph > 20 ? "Breezy with bright spells" : rainPct > 35 ? "Cloudy, a few light showers" : rainPct > 20 ? "Sunny spells" : "Dry and bright";
    const base: DayForecast = { date, kind: days > 14 ? "typical" : "forecast", summary: days > 14 ? `Typically: ${summary.toLowerCase()}` : summary, icon, tempC, rainPct, windMph, sunrise, sunset, goldenHour: `${golden}–${sunset}` };
    return { ...base, ...(SCRIPTED[`${place.name}|${date}`] ?? {}) };
  },
};

const WMO: Record<number, { summary: string; icon: DayForecast["icon"] }> = {
  0: { summary: "Clear and bright", icon: "sun" },
  1: { summary: "Mainly clear", icon: "sun" },
  2: { summary: "Sunny spells", icon: "cloud-sun" },
  3: { summary: "Overcast", icon: "cloud" },
  45: { summary: "Fog", icon: "cloud" },
  48: { summary: "Freezing fog", icon: "cloud" },
  51: { summary: "Light drizzle", icon: "rain" },
  53: { summary: "Drizzle", icon: "rain" },
  55: { summary: "Heavy drizzle", icon: "rain" },
  56: { summary: "Freezing drizzle", icon: "rain" },
  57: { summary: "Freezing drizzle", icon: "rain" },
  61: { summary: "Light rain", icon: "rain" },
  63: { summary: "Rain", icon: "rain" },
  65: { summary: "Heavy rain", icon: "rain" },
  66: { summary: "Freezing rain", icon: "rain" },
  67: { summary: "Freezing rain", icon: "rain" },
  71: { summary: "Light snow", icon: "cloud" },
  73: { summary: "Snow", icon: "cloud" },
  75: { summary: "Heavy snow", icon: "cloud" },
  77: { summary: "Snow grains", icon: "cloud" },
  80: { summary: "Light showers", icon: "rain" },
  81: { summary: "Showers", icon: "rain" },
  82: { summary: "Heavy showers", icon: "rain" },
  85: { summary: "Snow showers", icon: "cloud" },
  86: { summary: "Heavy snow showers", icon: "cloud" },
  95: { summary: "Thunderstorms", icon: "rain" },
  96: { summary: "Thunderstorms with hail", icon: "rain" },
  99: { summary: "Thunderstorms with hail", icon: "rain" },
};

type OpenMeteoDaily = {
  time: string[];
  weather_code?: (number | null)[];
  temperature_2m_max?: (number | null)[];
  precipitation_probability_max?: (number | null)[];
  precipitation_sum?: (number | null)[];
  wind_speed_10m_max?: (number | null)[];
  sunrise?: (string | null)[];
  sunset?: (string | null)[];
};

const hhmm = (iso: string | null | undefined) => (iso ? iso.slice(11, 16) : "");
const minus = (time: string, minutes: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m - minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/** Turns one day of Open-Meteo data into the hub's forecast shape (exported for tests). */
export function fromOpenMeteo(daily: OpenMeteoDaily, date: string, kind: DayForecast["kind"]): DayForecast | null {
  const i = daily.time.indexOf(date);
  if (i < 0) return null;
  const code = daily.weather_code?.[i] ?? 3;
  const wmo = WMO[code] ?? { summary: "Mixed", icon: "cloud" as const };
  const windMph = Math.round(daily.wind_speed_10m_max?.[i] ?? 0);
  // Past days have rainfall, not a probability: treat a wet day (1 mm+) as likely rain.
  const rainPct =
    daily.precipitation_probability_max?.[i] != null
      ? Math.round(daily.precipitation_probability_max[i]!)
      : (daily.precipitation_sum?.[i] ?? 0) >= 5 ? 80 : (daily.precipitation_sum?.[i] ?? 0) >= 1 ? 55 : (daily.precipitation_sum?.[i] ?? 0) > 0 ? 25 : 5;
  const sunrise = hhmm(daily.sunrise?.[i]);
  const sunset = hhmm(daily.sunset?.[i]);
  const icon = windMph > 20 && wmo.icon !== "rain" ? "wind" : wmo.icon;
  const summary = windMph > 20 && wmo.icon !== "rain" ? `${wmo.summary}, windy` : wmo.summary;
  return {
    date,
    kind,
    summary: kind === "typical" ? `Typically: ${summary.toLowerCase()} (same date last year)` : summary,
    icon,
    tempC: Math.round(daily.temperature_2m_max?.[i] ?? 0),
    rainPct,
    windMph,
    sunrise,
    sunset,
    goldenHour: sunset ? `${minus(sunset, 60)}–${sunset}` : "",
  };
}

const DAILY = "weather_code,temperature_2m_max,wind_speed_10m_max,sunrise,sunset";

async function getJson(url: string): Promise<{ daily?: OpenMeteoDaily } | null> {
  const response = await fetch(url, { signal: AbortSignal.timeout(4000), next: { revalidate: 60 * 60 } } as RequestInit);
  if (!response.ok) return null;
  return (await response.json()) as { daily?: OpenMeteoDaily };
}

export const openMeteoWeather: WeatherAdapter = {
  live: true,
  async forecast(place, date, today) {
    const days = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
    const where = `latitude=${place.lat.toFixed(4)}&longitude=${place.lng.toFixed(4)}&wind_speed_unit=mph&timezone=Europe%2FDublin`;
    try {
      if (days >= 0 && days <= 15) {
        const data = await getJson(`https://api.open-meteo.com/v1/forecast?${where}&daily=${DAILY},precipitation_probability_max&start_date=${date}&end_date=${date}`);
        const day = data?.daily && fromOpenMeteo(data.daily, date, "forecast");
        if (day) return day;
      } else {
        // Too far out (or in the past) for a forecast: what the same date was like last year.
        const lastYear = `${Number(date.slice(0, 4)) - (days > 15 ? 1 : 0)}${date.slice(4)}`;
        const data = await getJson(`https://archive-api.open-meteo.com/v1/archive?${where}&daily=${DAILY},precipitation_sum&start_date=${lastYear}&end_date=${lastYear}`);
        const day = data?.daily && fromOpenMeteo(data.daily, lastYear, days > 15 ? "typical" : "forecast");
        if (day) return { ...day, date };
      }
    } catch (error) {
      console.error("Open-Meteo unavailable; using the built-in forecast", error);
    }
    return mockWeather.forecast(place, date, today);
  },
};

export function getWeatherAdapter(): WeatherAdapter {
  const provider = (process.env.WEATHER_PROVIDER ?? "open-meteo").trim().toLowerCase();
  if (provider === "mock" || process.env.NODE_ENV === "test") return mockWeather;
  return openMeteoWeather;
}

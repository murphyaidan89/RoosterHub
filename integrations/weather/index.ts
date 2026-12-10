/**
 * Weather behind an adapter (CLAUDE.md rule 4). The mock gives a stable,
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

export function getWeatherAdapter(): WeatherAdapter {
  // A live provider (e.g. Met Éireann or OpenWeather) plugs in here when WEATHER_API_KEY is set.
  return mockWeather;
}

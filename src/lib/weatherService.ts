import type { ResolvedWikiExtension, WikiExtensionSettings } from '../types/wiki.ts';

export type WeatherTemperatureUnit = 'celsius' | 'fahrenheit';

export interface ResolvedWeatherExtensionConfig {
  enabled: boolean;
  defaultCity: string;
  defaultLat: number;
  defaultLon: number;
  unit: WeatherTemperatureUnit;
  forecastDays: number;
  showInSidebar: boolean;
  showWindAndHumidity: boolean;
  autoRefreshMinutes: number;
}

export const DEFAULT_WEATHER_CONFIG: ResolvedWeatherExtensionConfig = {
  enabled: true,
  defaultCity: 'São Paulo',
  defaultLat: -23.5505,
  defaultLon: -46.6333,
  unit: 'celsius',
  forecastDays: 7,
  showInSidebar: true,
  showWindAndHumidity: true,
  autoRefreshMinutes: 30,
};

export interface WeatherCitySuggestion {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface WeatherHourlyPoint {
  timeIso: string;
  temperature: number;
  weatherCode: number;
  precipitationProbability: number;
}

export interface WeatherDailyPoint {
  dateIso: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitationProbabilityMax: number;
  windSpeedMax: number;
  uvIndexMax: number;
}

export interface WeatherForecastData {
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  unit: WeatherTemperatureUnit;
  fetchedAtMs: number;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    precipitation: number;
    windSpeed: number;
    weatherCode: number;
    isDay: boolean;
    uvIndex: number;
  };
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
}

export type WeatherIconKind =
  | 'sun'
  | 'moon'
  | 'partly-cloudy'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export function resolveWeatherSettings(
  raw?: WikiExtensionSettings | null,
  enabled = true
): ResolvedWeatherExtensionConfig {
  const src = raw ?? {};
  const rawCity =
    typeof src.weatherDefaultCity === 'string'
      ? src.weatherDefaultCity.replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
  const lat =
    typeof src.weatherDefaultLat === 'number' &&
    Number.isFinite(src.weatherDefaultLat) &&
    src.weatherDefaultLat >= -90 &&
    src.weatherDefaultLat <= 90
      ? src.weatherDefaultLat
      : DEFAULT_WEATHER_CONFIG.defaultLat;
  const lon =
    typeof src.weatherDefaultLon === 'number' &&
    Number.isFinite(src.weatherDefaultLon) &&
    src.weatherDefaultLon >= -180 &&
    src.weatherDefaultLon <= 180
      ? src.weatherDefaultLon
      : DEFAULT_WEATHER_CONFIG.defaultLon;
  const unit: WeatherTemperatureUnit =
    src.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const rawDays =
    typeof src.weatherForecastDays === 'number' && Number.isFinite(src.weatherForecastDays)
      ? Math.round(src.weatherForecastDays)
      : DEFAULT_WEATHER_CONFIG.forecastDays;
  const rawRefresh =
    typeof src.weatherAutoRefreshMinutes === 'number' &&
    Number.isFinite(src.weatherAutoRefreshMinutes)
      ? Math.round(src.weatherAutoRefreshMinutes)
      : DEFAULT_WEATHER_CONFIG.autoRefreshMinutes;

  return {
    enabled,
    defaultCity: rawCity || DEFAULT_WEATHER_CONFIG.defaultCity,
    defaultLat: Number(lat.toFixed(4)),
    defaultLon: Number(lon.toFixed(4)),
    unit,
    forecastDays: Math.max(3, Math.min(7, rawDays)),
    showInSidebar:
      typeof src.weatherShowInSidebar === 'boolean'
        ? src.weatherShowInSidebar
        : DEFAULT_WEATHER_CONFIG.showInSidebar,
    showWindAndHumidity:
      typeof src.weatherShowWindAndHumidity === 'boolean'
        ? src.weatherShowWindAndHumidity
        : DEFAULT_WEATHER_CONFIG.showWindAndHumidity,
    autoRefreshMinutes: Math.max(0, Math.min(120, rawRefresh)),
  };
}

export function resolveWeatherFromExtension(
  ext?: ResolvedWikiExtension | null
): ResolvedWeatherExtensionConfig {
  if (!ext) return { ...DEFAULT_WEATHER_CONFIG };
  return resolveWeatherSettings(ext.settings, ext.enabled);
}

export function describeWmoWeatherCode(
  code: number,
  isDay = true
): { label: string; icon: WeatherIconKind } {
  if (code === 0) return { label: isDay ? 'Céu limpo' : 'Noite limpa', icon: isDay ? 'sun' : 'moon' };
  if (code === 1 || code === 2) {
    return { label: 'Parcialmente nublado', icon: 'partly-cloudy' };
  }
  if (code === 3) return { label: 'Nublado', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Nevoeiro', icon: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Garoa', icon: 'drizzle' };
  if (code >= 61 && code <= 67) return { label: 'Chuva', icon: 'rain' };
  if (code >= 71 && code <= 77) return { label: 'Neve', icon: 'snow' };
  if (code >= 80 && code <= 82) return { label: 'Pancadas de chuva', icon: 'rain' };
  if (code === 85 || code === 86) return { label: 'Pancadas de neve', icon: 'snow' };
  if (code >= 95 && code <= 99) return { label: 'Tempestade', icon: 'storm' };
  return { label: 'Condição variável', icon: 'cloud' };
}

export function formatTemperature(value: number, unit: WeatherTemperatureUnit): string {
  const rounded = Math.round(value);
  return `${rounded}°${unit === 'fahrenheit' ? 'F' : 'C'}`;
}

export function formatWindSpeed(value: number, unit: WeatherTemperatureUnit): string {
  const rounded = Math.round(value);
  return `${rounded} ${unit === 'fahrenheit' ? 'mph' : 'km/h'}`;
}

const forecastCache = new Map<string, WeatherForecastData>();
const CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchJsonWithTimeout(url: string, timeoutMs = 10_000): Promise<unknown> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Serviço meteorológico retornou HTTP ${res.status}.`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('Resposta inválida recebida do serviço de previsão do tempo.');
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tempo limite esgotado ao consultar a previsão do tempo.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function searchWeatherCities(query: string): Promise<WeatherCitySuggestion[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const params = new URLSearchParams({
    name: clean,
    count: '6',
    language: 'pt',
    format: 'json',
  });
  const raw = await fetchJsonWithTimeout(
    `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`
  );
  if (!raw || typeof raw !== 'object' || !('results' in raw)) return [];
  const results = (raw as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];
  const out: WeatherCitySuggestion[] = [];
  for (const item of results) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.name !== 'string' ||
      typeof rec.latitude !== 'number' ||
      typeof rec.longitude !== 'number'
    ) {
      continue;
    }
    out.push({
      id: typeof rec.id === 'number' ? rec.id : out.length + 1,
      name: rec.name.slice(0, 80),
      admin1: typeof rec.admin1 === 'string' ? rec.admin1.slice(0, 60) : undefined,
      country: typeof rec.country === 'string' ? rec.country.slice(0, 60) : undefined,
      latitude: Number(rec.latitude.toFixed(4)),
      longitude: Number(rec.longitude.toFixed(4)),
      timezone: typeof rec.timezone === 'string' ? rec.timezone : undefined,
    });
  }
  return out;
}

export async function fetchWeatherForecast(input: {
  city: string;
  latitude: number;
  longitude: number;
  unit: WeatherTemperatureUnit;
  forecastDays: number;
  forceRefresh?: boolean;
}): Promise<WeatherForecastData> {
  const days = Math.max(3, Math.min(7, Math.round(input.forecastDays)));
  const cacheKey = `${input.latitude.toFixed(3)},${input.longitude.toFixed(3)}:${input.unit}:${days}`;
  if (!input.forceRefresh) {
    const cached = forecastCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
      return { ...cached, city: input.city || cached.city };
    }
  }

  const params = new URLSearchParams({
    latitude: String(input.latitude),
    longitude: String(input.longitude),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m',
    hourly: 'temperature_2m,weather_code,precipitation_probability,uv_index',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max',
    temperature_unit: input.unit,
    wind_speed_unit: input.unit === 'fahrenheit' ? 'mph' : 'kmh',
    forecast_days: String(days),
    timezone: 'auto',
  });

  const raw = await fetchJsonWithTimeout(
    `https://api.open-meteo.com/v1/forecast?${params.toString()}`
  );
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dados de previsão do tempo indisponíveis.');
  }
  const data = raw as {
    timezone?: string;
    current?: Record<string, number | string>;
    hourly?: Record<string, Array<number | string>>;
    daily?: Record<string, Array<number | string>>;
  };

  if (!data.current || !data.daily) {
    throw new Error('Resposta meteorológica incompleta.');
  }

  const curTime = typeof data.current.time === 'string' ? data.current.time : '';
  const hourlyTimes = Array.isArray(data.hourly?.time) ? data.hourly.time.map(String) : [];
  const hourlyTemps = Array.isArray(data.hourly?.temperature_2m)
    ? data.hourly.temperature_2m.map(Number)
    : [];
  const hourlyCodes = Array.isArray(data.hourly?.weather_code)
    ? data.hourly.weather_code.map(Number)
    : [];
  const hourlyPrecip = Array.isArray(data.hourly?.precipitation_probability)
    ? data.hourly.precipitation_probability.map(Number)
    : [];
  const hourlyUv = Array.isArray(data.hourly?.uv_index) ? data.hourly.uv_index.map(Number) : [];

  const curHourKey = curTime.slice(0, 13);
  const startIdx = Math.max(
    0,
    hourlyTimes.findIndex((t) => t.startsWith(curHourKey))
  );
  const hourly: WeatherHourlyPoint[] = [];
  for (let i = startIdx; i < Math.min(hourlyTimes.length, startIdx + 12); i++) {
    hourly.push({
      timeIso: hourlyTimes[i],
      temperature: Number.isFinite(hourlyTemps[i]) ? hourlyTemps[i] : 0,
      weatherCode: Number.isFinite(hourlyCodes[i]) ? hourlyCodes[i] : 0,
      precipitationProbability: Number.isFinite(hourlyPrecip[i]) ? hourlyPrecip[i] : 0,
    });
  }

  const dailyTimes = Array.isArray(data.daily.time) ? data.daily.time.map(String) : [];
  const dailyCodes = Array.isArray(data.daily.weather_code)
    ? data.daily.weather_code.map(Number)
    : [];
  const dailyMax = Array.isArray(data.daily.temperature_2m_max)
    ? data.daily.temperature_2m_max.map(Number)
    : [];
  const dailyMin = Array.isArray(data.daily.temperature_2m_min)
    ? data.daily.temperature_2m_min.map(Number)
    : [];
  const dailyPrecip = Array.isArray(data.daily.precipitation_probability_max)
    ? data.daily.precipitation_probability_max.map(Number)
    : [];
  const dailyWind = Array.isArray(data.daily.wind_speed_10m_max)
    ? data.daily.wind_speed_10m_max.map(Number)
    : [];
  const dailyUv = Array.isArray(data.daily.uv_index_max)
    ? data.daily.uv_index_max.map(Number)
    : [];

  const daily: WeatherDailyPoint[] = dailyTimes.map((dateIso, idx) => ({
    dateIso,
    weatherCode: Number.isFinite(dailyCodes[idx]) ? dailyCodes[idx] : 0,
    tempMax: Number.isFinite(dailyMax[idx]) ? dailyMax[idx] : 0,
    tempMin: Number.isFinite(dailyMin[idx]) ? dailyMin[idx] : 0,
    precipitationProbabilityMax: Number.isFinite(dailyPrecip[idx]) ? dailyPrecip[idx] : 0,
    windSpeedMax: Number.isFinite(dailyWind[idx]) ? dailyWind[idx] : 0,
    uvIndexMax: Number.isFinite(dailyUv[idx]) ? dailyUv[idx] : 0,
  }));

  const currentUv = Number.isFinite(hourlyUv[startIdx])
    ? hourlyUv[startIdx]
    : daily[0]?.uvIndexMax ?? 0;

  const result: WeatherForecastData = {
    city: input.city || 'Localidade',
    latitude: input.latitude,
    longitude: input.longitude,
    timezone: typeof data.timezone === 'string' ? data.timezone : 'auto',
    unit: input.unit,
    fetchedAtMs: Date.now(),
    current: {
      temperature: Number(data.current.temperature_2m) || 0,
      apparentTemperature: Number(data.current.apparent_temperature) || 0,
      humidity: Number(data.current.relative_humidity_2m) || 0,
      precipitation: Number(data.current.precipitation) || 0,
      windSpeed: Number(data.current.wind_speed_10m) || 0,
      weatherCode: Number(data.current.weather_code) || 0,
      isDay: Number(data.current.is_day) !== 0,
      uvIndex: currentUv,
    },
    hourly,
    daily,
  };

  forecastCache.set(cacheKey, result);
  return result;
}

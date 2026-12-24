import React from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Loader2,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import {
  describeWmoWeatherCode,
  fetchWeatherForecast,
  formatTemperature,
  formatWindSpeed,
  type ResolvedWeatherExtensionConfig,
  searchWeatherCities,
  type WeatherCitySuggestion,
  type WeatherForecastData,
  type WeatherIconKind,
} from '../lib/weatherService';

const STORAGE_KEY = 'wazzimagiygg-weather-city';

interface StoredWeatherLocation {
  city: string;
  latitude: number;
  longitude: number;
}

function readSavedLocation(): StoredWeatherLocation | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWeatherLocation>;
    if (
      typeof parsed.city === 'string' &&
      parsed.city.trim() &&
      typeof parsed.latitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      typeof parsed.longitude === 'number' &&
      Number.isFinite(parsed.longitude)
    ) {
      return {
        city: parsed.city.trim().slice(0, 80),
        latitude: parsed.latitude,
        longitude: parsed.longitude,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function saveLocation(loc: StoredWeatherLocation | null): void {
  try {
    if (!loc) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota/iframe restrictions
  }
}

export const WeatherIcon: React.FC<{ kind: WeatherIconKind; className?: string }> = ({
  kind,
  className = 'w-5 h-5',
}) => {
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-amber-500`} />;
    case 'moon':
      return <Moon className={`${className} text-indigo-400`} />;
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-amber-500`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-500`} />;
    case 'rain':
      return <CloudRain className={`${className} text-blue-600 dark:text-blue-400`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-cyan-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-amber-600 dark:text-amber-400`} />;
    default:
      return <Cloud className={`${className} text-slate-500 dark:text-slate-400`} />;
  }
};

function formatDayShort(dateIso: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (dateIso === today) return 'Hoje';
  const parsed = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return parsed.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

function formatHourShort(timeIso: string): string {
  const match = /T(\d{2}:\d{2})/.exec(timeIso);
  return match ? match[1] : timeIso.slice(-5);
}

interface WeatherForecastWidgetProps {
  config: ResolvedWeatherExtensionConfig;
  variant?: 'sidebar' | 'panel';
  allowPickDefaultCity?: boolean;
  onSelectDefaultCity?: (city: WeatherCitySuggestion) => void;
}

export const WeatherForecastWidget: React.FC<WeatherForecastWidgetProps> = ({
  config,
  variant = 'panel',
  allowPickDefaultCity = false,
  onSelectDefaultCity,
}) => {
  const [customLoc, setCustomLoc] = React.useState<StoredWeatherLocation | null>(() =>
    variant === 'sidebar' ? readSavedLocation() : null
  );
  const activeCity = customLoc?.city || config.defaultCity;
  const activeLat = customLoc?.latitude ?? config.defaultLat;
  const activeLon = customLoc?.longitude ?? config.defaultLon;

  const [data, setData] = React.useState<WeatherForecastData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [searchOpen, setSearchOpen] = React.useState(false);
  const [cityQuery, setCityQuery] = React.useState('');
  const [cityResults, setCityResults] = React.useState<WeatherCitySuggestion[]>([]);
  const [searchingCities, setSearchingCities] = React.useState(false);

  const loadForecast = React.useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchWeatherForecast({
          city: activeCity,
          latitude: activeLat,
          longitude: activeLon,
          unit: config.unit,
          forecastDays: config.forecastDays,
          forceRefresh,
        });
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Não foi possível carregar a previsão do tempo.'
        );
      } finally {
        setLoading(false);
      }
    },
    [activeCity, activeLat, activeLon, config.unit, config.forecastDays]
  );

  React.useEffect(() => {
    void loadForecast(false);
  }, [loadForecast]);

  React.useEffect(() => {
    if (config.autoRefreshMinutes <= 0) return;
    const id = window.setInterval(() => {
      void loadForecast(true);
    }, config.autoRefreshMinutes * 60_000);
    return () => window.clearInterval(id);
  }, [config.autoRefreshMinutes, loadForecast]);

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) return;
    setSearchingCities(true);
    try {
      const results = await searchWeatherCities(trimmed);
      setCityResults(results);
    } catch {
      setCityResults([]);
    } finally {
      setSearchingCities(false);
    }
  };

  const handleChooseCity = (item: WeatherCitySuggestion) => {
    const label = [item.name, item.admin1].filter(Boolean).join(', ');
    if (allowPickDefaultCity && onSelectDefaultCity) {
      onSelectDefaultCity({ ...item, name: label });
    } else {
      const next: StoredWeatherLocation = {
        city: label,
        latitude: item.latitude,
        longitude: item.longitude,
      };
      setCustomLoc(next);
      saveLocation(next);
    }
    setCityResults([]);
    setCityQuery('');
    setSearchOpen(false);
  };

  const currentDesc = data
    ? describeWmoWeatherCode(data.current.weatherCode, data.current.isDay)
    : null;

  const renderFullPanel = (compact = false) => (
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] ${
        compact ? 'p-3 space-y-3' : 'p-4 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <MapPin className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
            <span className="truncate">{activeCity}</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            {activeLat.toFixed(2)}, {activeLon.toFixed(2)} · Open-Meteo
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Search className="w-3 h-3" />
            <span>{allowPickDefaultCity ? 'Definir cidade' : 'Trocar cidade'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadForecast(true)}
            disabled={loading}
            title="Atualizar previsão"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0b0f17] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="space-y-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b0f17]">
          <form onSubmit={(e) => void handleSearchCity(e)} className="flex gap-1.5">
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Buscar cidade (ex: Rio de Janeiro, Lisboa)"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-700"
            />
            <button
              type="submit"
              disabled={searchingCities}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {searchingCities ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Buscar'}
            </button>
          </form>
          {cityResults.length > 0 && (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
              {cityResults.map((item) => (
                <li key={`${item.id}-${item.latitude}`}>
                  <button
                    type="button"
                    onClick={() => handleChooseCity(item)}
                    className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {[item.name, item.admin1, item.country].filter(Boolean).join(', ')}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {customLoc && !allowPickDefaultCity && (
            <button
              type="button"
              onClick={() => {
                setCustomLoc(null);
                saveLocation(null);
                setSearchOpen(false);
              }}
              className="text-[11px] text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Voltar para cidade padrão ({config.defaultCity})
            </button>
          )}
        </div>
      )}

      {loading && !data ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Carregando previsão do tempo...</span>
        </div>
      ) : error && !data ? (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : data && currentDesc ? (
        <>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <WeatherIcon kind={currentDesc.icon} className="w-9 h-9 shrink-0" />
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 leading-none">
                  {formatTemperature(data.current.temperature, data.unit)}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {currentDesc.label} · Sensação{' '}
                  <span className="font-mono">
                    {formatTemperature(data.current.apparentTemperature, data.unit)}
                  </span>
                </p>
              </div>
            </div>

            {config.showWindAndHumidity && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-500" />
                  <span className="font-mono">{Math.round(data.current.humidity)}%</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono">
                    {formatWindSpeed(data.current.windSpeed, data.unit)}
                  </span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  UV <strong className="font-mono">{data.current.uvIndex.toFixed(1)}</strong>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Chuva{' '}
                  <strong className="font-mono">{data.current.precipitation.toFixed(1)}mm</strong>
                </span>
              </div>
            )}
          </div>

          {data.hourly.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Próximas horas
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {data.hourly.slice(0, 8).map((point) => {
                  const hDesc = describeWmoWeatherCode(point.weatherCode, true);
                  return (
                    <div
                      key={point.timeIso}
                      className="shrink-0 w-14 py-1.5 px-1 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b0f17] text-center space-y-1"
                    >
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {formatHourShort(point.timeIso)}
                      </div>
                      <WeatherIcon kind={hDesc.icon} className="w-4 h-4 mx-auto" />
                      <div className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-100">
                        {formatTemperature(point.temperature, data.unit)}
                      </div>
                      <div className="text-[9px] font-mono text-sky-600 dark:text-sky-400">
                        {Math.round(point.precipitationProbability)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {data.daily.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Próximos {data.daily.length} dias
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-lg border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                {data.daily.map((day) => {
                  const dDesc = describeWmoWeatherCode(day.weatherCode, true);
                  return (
                    <div
                      key={day.dateIso}
                      className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#0b0f17]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <WeatherIcon kind={dDesc.icon} className="w-4 h-4 shrink-0" />
                        <span className="font-medium text-slate-800 dark:text-slate-200 w-24 truncate">
                          {formatDayShort(day.dateIso)}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                          {dDesc.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                        <span className="text-sky-600 dark:text-sky-400">
                          {Math.round(day.precipitationProbabilityMax)}%
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatTemperature(day.tempMin, data.unit)}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatTemperature(day.tempMax, data.unit)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );

  if (variant === 'panel') {
    return renderFullPanel(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0b0f17] hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        title="Abrir previsão do tempo completa"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {loading && !data ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" />
            ) : currentDesc ? (
              <WeatherIcon kind={currentDesc.icon} className="w-5 h-5 shrink-0" />
            ) : (
              <Cloud className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                {activeCity}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {error && !data
                  ? 'Previsão indisponível'
                  : currentDesc
                    ? currentDesc.label
                    : 'Carregando...'}
              </div>
            </div>
          </div>
          {data && (
            <div className="text-right shrink-0">
              <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 leading-none">
                {formatTemperature(data.current.temperature, data.unit)}
              </div>
              {config.showWindAndHumidity && (
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {Math.round(data.current.humidity)}%
                </div>
              )}
            </div>
          )}
        </div>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b0f17] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Previsão do Tempo
              </span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[80vh] overflow-y-auto">{renderFullPanel(true)}</div>
          </div>
        </div>
      )}
    </>
  );
};

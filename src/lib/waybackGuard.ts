export type WaybackBlockReason =
  | 'user-agent'
  | 'header'
  | 'referrer'
  | 'archive-host'
  | 'replay-path'
  | 'wombat-runtime'
  | 'query-source';

export interface WaybackDetectionInput {
  userAgent?: string | null;
  referer?: string | null;
  origin?: string | null;
  host?: string | null;
  url?: string | null;
  headers?: Record<string, string | string[] | undefined>;
}

export interface WaybackDetectionResult {
  blocked: boolean;
  reason: WaybackBlockReason | null;
  matchedRule: string | null;
  detail: string | null;
}

export interface WaybackSignatureRule {
  id: string;
  label: string;
  provider: string;
  pattern: RegExp;
}

const PLATFORM_HEALTH_PROBE_PATTERN =
  /^(?:GoogleHC|kube-probe|CloudRun|GoogleStackdriverMonitoring|UptimeChecks?)\b/i;

const ALLOWED_PREVIEW_HOSTS = [
  'aistudio.google.com',
  'ai.studio',
  'makersuite.google.com',
];

export const WAYBACK_USER_AGENT_RULES: WaybackSignatureRule[] = [
  { id: 'ia-archiver', label: 'ia_archiver', provider: 'Internet Archive / Wayback Machine', pattern: /ia_archiver/i },
  { id: 'archive-org-bot', label: 'archive.org_bot', provider: 'Internet Archive', pattern: /archive\.org_bot/i },
  { id: 'heritrix', label: 'Heritrix Crawler', provider: 'Internet Archive', pattern: /\bheritrix\b/i },
  { id: 'special-archiver', label: 'special_archiver', provider: 'Internet Archive', pattern: /special_archiver/i },
  { id: 'wayback-machine', label: 'Wayback Machine', provider: 'Internet Archive', pattern: /Wayback(?:\s|-|_)?Machine|WaybackBot|\bwayback\b/i },
  { id: 'save-page-now', label: 'SavePageNow', provider: 'Wayback Machine SPN', pattern: /SavePageNow/i },
  { id: 'archive-it', label: 'Archive-It', provider: 'Internet Archive', pattern: /Archive-It/i },
  { id: 'archive-today', label: 'archive.today / archive.ph', provider: 'Web Archive', pattern: /archive\.(?:today|is|ph|md|vn|li|fo)/i },
  { id: 'arquivo-pt', label: 'Arquivo.pt', provider: 'Arquivo Web Crawler', pattern: /Arquivo-web-crawler/i },
  { id: 'memento', label: 'Memento Client', provider: 'Memento Archive', pattern: /\bMemento(?:\/|\b)|mementoweb/i },
];

export const WAYBACK_ARCHIVE_DOMAINS: string[] = [
  'web.archive.org',
  'web-beta.archive.org',
  'wayback.archive-it.org',
  'archive.org',
  'archive.ph',
  'archive.today',
  'archive.is',
  'archive.md',
  'archive.vn',
  'archive.li',
  'archive.fo',
  'arquivo.pt',
  'webcache.googleusercontent.com',
  'timetravel.mementoweb.org',
];

const WAYBACK_REPLAY_PATH_PATTERN = /^\/web\/(?:\d{4,14}(?:[a-z_]{0,6})?|\*)\/(?:https?:|\/)/i;

function isHostMatch(hostname: string, targetDomain: string): boolean {
  const cleanHost = hostname.toLowerCase();
  const cleanTarget = targetDomain.toLowerCase();
  return cleanHost === cleanTarget || cleanHost.endsWith(`.${cleanTarget}`);
}

function extractHostname(rawUrl: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  try {
    const withScheme = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  targetName: string
): string {
  if (!headers) return '';
  const lower = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower && value !== undefined) {
      return Array.isArray(value) ? value.join(', ') : value;
    }
  }
  return '';
}

function hasWaybackProxyHeader(
  headers: Record<string, string | string[] | undefined> | undefined
): string | null {
  if (!headers) return null;
  const blockedPrefixes = ['x-archive-', 'x-wayback-'];
  const blockedExact = ['memento-datetime', 'accept-datetime'];
  for (const key of Object.keys(headers)) {
    const lowerKey = key.toLowerCase();
    if (
      blockedExact.includes(lowerKey) ||
      blockedPrefixes.some((prefix) => lowerKey.startsWith(prefix))
    ) {
      return key;
    }
  }
  return null;
}

function matchArchiveHost(rawUrlOrHost: string | null | undefined): string | null {
  if (!rawUrlOrHost) return null;
  const hostname = extractHostname(rawUrlOrHost);
  if (!hostname) return null;
  if (ALLOWED_PREVIEW_HOSTS.some((allowed) => isHostMatch(hostname, allowed))) {
    return null;
  }
  for (const domain of WAYBACK_ARCHIVE_DOMAINS) {
    if (isHostMatch(hostname, domain)) {
      return domain;
    }
  }
  return null;
}

function matchWaybackQuerySource(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl, 'https://wikimaker.wazzimagiygg.com');
    const sourceParams = ['wb_url', 'wayback_url', 'archive_url', 'memento_url', 'utm_source', 'ref', 'referrer'];
    for (const param of sourceParams) {
      const value = (parsed.searchParams.get(param) || '').trim().toLowerCase();
      if (!value) continue;
      const parsedHost = extractHostname(value);
      for (const domain of WAYBACK_ARCHIVE_DOMAINS) {
        if (parsedHost && isHostMatch(parsedHost, domain)) {
          return `${param}=${domain}`;
        }
        const escaped = domain.replace(/\./g, '\\.');
        if (new RegExp(`(^|[^a-z0-9-])${escaped}([^a-z0-9-]|$)`).test(value)) {
          return `${param}=${domain}`;
        }
      }
      if (
        (param === 'wb_url' || param === 'wayback_url' || param === 'archive_url' || param === 'memento_url') &&
        value.length > 0
      ) {
        return `${param}=present`;
      }
      if (value === 'wayback' || value === 'ia_archiver') {
        return `${param}=${value}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function detectWaybackRequest(input: WaybackDetectionInput): WaybackDetectionResult {
  const ua = (input.userAgent || getHeaderValue(input.headers, 'user-agent') || '').trim();

  if (ua && PLATFORM_HEALTH_PROBE_PATTERN.test(ua)) {
    return { blocked: false, reason: null, matchedRule: null, detail: null };
  }

  if (ua) {
    for (const rule of WAYBACK_USER_AGENT_RULES) {
      if (rule.pattern.test(ua)) {
        return {
          blocked: true,
          reason: 'user-agent',
          matchedRule: rule.id,
          detail: `${rule.label} (${rule.provider})`,
        };
      }
    }
  }

  const fromHeader = getHeaderValue(input.headers, 'from');
  if (
    fromHeader &&
    /(archive\.org|ia_archiver|heritrix|wayback|archive-it|arquivo\.pt)/i.test(fromHeader)
  ) {
    return {
      blocked: true,
      reason: 'header',
      matchedRule: 'from-wayback-crawler',
      detail: 'Archive crawler contact header',
    };
  }

  const waybackHeader = hasWaybackProxyHeader(input.headers);
  if (waybackHeader) {
    return {
      blocked: true,
      reason: 'header',
      matchedRule: `header:${waybackHeader.toLowerCase()}`,
      detail: `Archive proxy header (${waybackHeader})`,
    };
  }

  const viaHeader = `${getHeaderValue(input.headers, 'via')} ${getHeaderValue(input.headers, 'forwarded')}`.trim();
  if (viaHeader && /(web\.archive\.org|archive\.org|wayback)/i.test(viaHeader)) {
    return {
      blocked: true,
      reason: 'header',
      matchedRule: 'via-archive-proxy',
      detail: 'Archive proxy Via/Forwarded header',
    };
  }

  const hostHeader =
    input.host ||
    getHeaderValue(input.headers, 'x-forwarded-host') ||
    getHeaderValue(input.headers, 'host');
  const matchedHost = matchArchiveHost(hostHeader);
  if (matchedHost) {
    return {
      blocked: true,
      reason: 'archive-host',
      matchedRule: `host:${matchedHost}`,
      detail: `Served through archive host (${matchedHost})`,
    };
  }

  const referer = input.referer || getHeaderValue(input.headers, 'referer');
  const origin = input.origin || getHeaderValue(input.headers, 'origin');
  const matchedReferer = matchArchiveHost(referer) || matchArchiveHost(origin);
  if (matchedReferer) {
    return {
      blocked: true,
      reason: 'referrer',
      matchedRule: `referrer:${matchedReferer}`,
      detail: `Archive origin (${matchedReferer})`,
    };
  }

  if (input.url) {
    try {
      const parsed = new URL(input.url, 'https://wikimaker.wazzimagiygg.com');
      if (WAYBACK_REPLAY_PATH_PATTERN.test(parsed.pathname)) {
        return {
          blocked: true,
          reason: 'replay-path',
          matchedRule: 'wayback-replay-path',
          detail: 'Wayback Machine snapshot replay path (/web/...)',
        };
      }
    } catch {
      if (WAYBACK_REPLAY_PATH_PATTERN.test(input.url)) {
        return {
          blocked: true,
          reason: 'replay-path',
          matchedRule: 'wayback-replay-path',
          detail: 'Wayback Machine snapshot replay path (/web/...)',
        };
      }
    }
  }

  const matchedQuery = matchWaybackQuerySource(input.url);
  if (matchedQuery) {
    return {
      blocked: true,
      reason: 'query-source',
      matchedRule: `query:${matchedQuery}`,
      detail: `Wayback referral parameter (${matchedQuery})`,
    };
  }

  return { blocked: false, reason: null, matchedRule: null, detail: null };
}

export function evaluateWaybackClientContext(): WaybackDetectionResult {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { blocked: false, reason: null, matchedRule: null, detail: null };
  }

  const earlyWindow = window as unknown as {
    __WAZZIMA_WAYBACK_BLOCKED__?: WaybackDetectionResult;
    __wb_init?: unknown;
    __WB_pmw?: unknown;
    WB_wombat_location?: unknown;
    WB_wombat_top?: unknown;
    _wb_wombat?: unknown;
    wbinfo?: unknown;
    __wb_replay_prefix?: unknown;
  };

  if (earlyWindow.__WAZZIMA_WAYBACK_BLOCKED__?.blocked) {
    return earlyWindow.__WAZZIMA_WAYBACK_BLOCKED__;
  }

  const earlyDoc = document as unknown as {
    __wb_orig_location?: unknown;
  };

  if (
    earlyWindow.__wb_init ||
    earlyWindow.__WB_pmw ||
    earlyWindow.WB_wombat_location ||
    earlyWindow.WB_wombat_top ||
    earlyWindow._wb_wombat ||
    earlyWindow.wbinfo ||
    earlyWindow.__wb_replay_prefix ||
    earlyDoc.__wb_orig_location
  ) {
    return {
      blocked: true,
      reason: 'wombat-runtime',
      matchedRule: 'wayback-wombat-runtime',
      detail: 'Wayback Machine Wombat replay runtime detected',
    };
  }

  if (
    document.getElementById('wm-ipp-base') ||
    document.getElementById('wm-ipp') ||
    document.querySelector('script[src*="archive.org/includes/"], script[src*="/_static/js/wombat"]')
  ) {
    return {
      blocked: true,
      reason: 'wombat-runtime',
      matchedRule: 'wayback-dom-injector',
      detail: 'Wayback Machine toolbar or Wombat script detected',
    };
  }

  const requestResult = detectWaybackRequest({
    userAgent: navigator.userAgent,
    referer: document.referrer,
    host: window.location.hostname,
    url: window.location.href,
  });
  if (requestResult.blocked) {
    return requestResult;
  }

  const ancestorOrigins = window.location.ancestorOrigins;
  if (ancestorOrigins && ancestorOrigins.length > 0) {
    for (let i = 0; i < ancestorOrigins.length; i += 1) {
      const matchedAncestor = matchArchiveHost(ancestorOrigins[i]);
      if (matchedAncestor) {
        return {
          blocked: true,
          reason: 'referrer',
          matchedRule: `ancestor:${matchedAncestor}`,
          detail: `Embedded inside archive host (${matchedAncestor})`,
        };
      }
    }
  }

  return { blocked: false, reason: null, matchedRule: null, detail: null };
}

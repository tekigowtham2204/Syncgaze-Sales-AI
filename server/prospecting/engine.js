import dns from 'node:dns/promises';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Sellbird junk/directory domain filter (including Indian directories & marketplaces)
const JUNK_DOMAIN_PATTERNS = [
  /(^|\.)(yelp|yellowpages|superpages|manta|bbb|angi|justdial|indiamart|tradeindia|exportersindia|sulekha|urbanpro|yet5)\./i,
  /(^|\.)(olx|quikr|flipkart|snapdeal|myntra|shopclues|amazon|etsy|ebay|alibaba|aliexpress)\./i,
  /(^|\.)(facebook|instagram|twitter|x|linkedin|youtube|tiktok|pinterest|reddit|quora|medium|substack)\./i,
  /(^|\.)(naukri|foundit|timesjobs|shine|indeed|glassdoor|ziprecruiter|upwork|freelancer)\./i,
  /(^|\.)(wikipedia|wikimapia|openstreetmap|google|bing|yahoo|duckduckgo|apple|microsoft)\./i,
  /(^|\.)(ycombinator|crunchbase|techcrunch|tracxn|pitchbook|wellfound|angel|producthunt|github)\./i,
  /(^|\.)(boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|workable\.com|zohorecruit|keka|freshteam)\./i,
  /(wordpress|wix|squarespace|shopify|godaddy|weebly|webflow|blogspot|netlify|vercel)\.(com|app)$/i,
  /\.(gov|nic)\.(in|uk|us)$/i,
];

const INDIAN_CITY_COORDS = {
  bengaluru: { lat: 12.9716, lon: 77.5946, label: 'Bengaluru' },
  bangalore: { lat: 12.9716, lon: 77.5946, label: 'Bengaluru' },
  hyderabad: { lat: 17.385, lon: 78.4867, label: 'Hyderabad' },
  mumbai: { lat: 19.076, lon: 72.8777, label: 'Mumbai' },
  pune: { lat: 18.5204, lon: 73.8567, label: 'Pune' },
  delhi: { lat: 28.6139, lon: 77.209, label: 'Delhi NCR' },
  gurugram: { lat: 28.4595, lon: 77.0266, label: 'Gurugram' },
  noida: { lat: 28.5355, lon: 77.391, label: 'Noida' },
  chennai: { lat: 13.0827, lon: 80.2707, label: 'Chennai' },
  ahmedabad: { lat: 23.0225, lon: 72.5714, label: 'Ahmedabad' },
  jaipur: { lat: 26.9124, lon: 75.7873, label: 'Jaipur' },
  kolkata: { lat: 22.5726, lon: 88.3639, label: 'Kolkata' },
  jalandhar: { lat: 31.326, lon: 75.5762, label: 'Jalandhar' },
  chandigarh: { lat: 30.7333, lon: 76.7794, label: 'Chandigarh' },
  kochi: { lat: 9.9312, lon: 76.2673, label: 'Kochi' },
  indore: { lat: 22.7196, lon: 75.8577, label: 'Indore' },
};

export const VERTICAL_OSM_FILTERS = {
  it_software: {
    label: 'IT, SaaS & Software Companies',
    keywords: ['software', 'technologies', 'IT company'],
    overpassClauses: ['nwr["office"]["website"]'],
  },
  agencies_consulting: {
    label: 'Agencies, Consulting & B2B Services',
    keywords: ['consulting', 'digital marketing', 'agency'],
    overpassClauses: [
      'nwr["office"~"^(consulting|advertising_agency|accountant|financial|lawyer|company)$"]["website"]',
    ],
  },
  clinics_healthcare: {
    label: 'Clinics, Dental & Healthcare',
    keywords: ['hospital', 'dental', 'clinic'],
    overpassClauses: [
      'nwr["amenity"~"^(clinic|dentist|hospital)$"]["website"]',
    ],
  },
  education_institutes: {
    label: 'Colleges, Coaching & EdTech Institutes',
    keywords: ['college', 'institute', 'academy'],
    overpassClauses: [
      'nwr["amenity"~"^(college|university|training|school)$"]["website"]',
    ],
  },
  coworking_startups: {
    label: 'Coworking Hubs & Startup Offices',
    keywords: ['coworking', 'startup', 'incubator'],
    overpassClauses: [
      'nwr["amenity"="coworking_space"]["website"]',
      'nwr["office"~"^(coworking|research|company)$"]["website"]',
    ],
  },
  real_estate_hospitality: {
    label: 'Real Estate, Travel & Hospitality',
    keywords: ['real estate', 'hotel', 'builders'],
    overpassClauses: [
      'nwr["office"~"^(estate_agent|travel_agent)$"]["website"]',
      'nwr["tourism"="hotel"]["website"]',
    ],
  },
};

export function normalizeDomain(urlOrDomain) {
  if (!urlOrDomain) return '';
  let raw = String(urlOrDomain).trim().toLowerCase();
  if (!raw) return '';
  if (!raw.includes('://')) raw = `https://${raw}`;
  try {
    const host = new URL(raw).hostname.replace(/\.+$/, '');
    return host.startsWith('www.') ? host.slice(4) : host;
  } catch {
    return '';
  }
}

export function isJunkDomain(domain) {
  if (!domain || !domain.includes('.')) return true;
  return JUNK_DOMAIN_PATTERNS.some((re) => re.test(domain));
}

function isPrivateHost(hostname) {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h.startsWith('169.254.')
  ) {
    return true;
  }
  return false;
}

async function fetchPublicText(url, timeoutMs = 8000) {
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (isPrivateHost(parsed.hostname)) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
      });
      const finalUrl = res.url || url;
      const finalHost = new URL(finalUrl).hostname;
      if (isPrivateHost(finalHost)) return null;
      if (!res.ok) return null;
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (
        ctype &&
        !ctype.includes('text/') &&
        !ctype.includes('html') &&
        !ctype.includes('json') &&
        !ctype.includes('xml')
      ) {
        return null;
      }
      const text = await res.text();
      return { status: res.status, url: finalUrl, text: text.slice(0, 350000) };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function fetchNominatimJson(url, timeoutMs = 8000) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SyncGaze-Sellbird-CRM/1.0 (https://syncgaze.in)',
          Accept: 'application/json',
        },
      });
      if (!res.ok) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function geocodeIndianCity(city) {
  const key = (city || '').trim().toLowerCase();
  if (INDIAN_CITY_COORDS[key]) return INDIAN_CITY_COORDS[key];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
    `${city}, India`
  )}`;
  const arr = await fetchNominatimJson(url, 8000);
  if (Array.isArray(arr) && arr[0]) {
    return {
      lat: Number(arr[0].lat),
      lon: Number(arr[0].lon),
      label: city.trim(),
    };
  }
  return INDIAN_CITY_COORDS.bengaluru;
}

async function discoverViaNominatim(cityLabel, keywords, limit) {
  const results = [];
  for (let i = 0; i < keywords.length; i++) {
    if (results.length >= limit * 2) break;
    if (i > 0) await new Promise((r) => setTimeout(r, 1100));
    const kw = keywords[i];
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&extratags=1&limit=40&q=${encodeURIComponent(
      `${kw} ${cityLabel} India`
    )}`;
    const arr = await fetchNominatimJson(url, 8000);
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      const extra = item.extratags || {};
      const name = (item.name || '').trim();
      const rawSite = (extra.website || extra['contact:website'] || extra.url || '').trim();
      if (!name || !rawSite) continue;
      results.push({
        tags: {
          name,
          website: rawSite,
          phone: extra.phone || extra['contact:phone'] || '',
          email: extra.email || extra['contact:email'] || '',
          'addr:city': cityLabel,
          office: extra.office || item.type || kw,
        },
      });
    }
  }
  return results;
}

export async function discoverFromOpenStreetMap({ city, vertical, limit = 18 }) {
  const coords = await geocodeIndianCity(city);
  const preset = VERTICAL_OSM_FILTERS[vertical] || VERTICAL_OSM_FILTERS.it_software;
  const radiusMeters = 8500;

  const unionParts = preset.overpassClauses
    .map((c) => `${c}(around:${radiusMeters},${coords.lat},${coords.lon});`)
    .join('\n  ');

  const query = `[out:json][timeout:18];
(
  ${unionParts}
);
out center 40;`;

  const overpassEndpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];

  let elements = [];
  for (const endpoint of overpassEndpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'SyncGaze-Sellbird-CRM/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        if (text.trim().startsWith('{')) {
          const json = JSON.parse(text);
          if (Array.isArray(json.elements) && json.elements.length > 0) {
            elements = json.elements;
            break;
          }
        }
      } else {
        console.warn(`Overpass ${endpoint} returned ${res.status}`);
      }
    } catch (err) {
      console.warn(`Overpass ${endpoint} failed:`, err.message);
    }
  }

  // Always supplement or fallback with fast Nominatim extratags discovery
  if (elements.length < limit) {
    const nomElements = await discoverViaNominatim(coords.label, preset.keywords || ['software'], limit);
    elements = [...elements, ...nomElements];
  }

  const seenDomains = new Set();
  const candidates = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const name = (tags.name || tags['name:en'] || '').trim();
    const rawSite = (tags.website || tags['contact:website'] || tags.url || '').trim();
    if (!name || !rawSite) continue;

    const domain = normalizeDomain(rawSite);
    if (!domain || isJunkDomain(domain) || seenDomains.has(domain)) continue;
    seenDomains.add(domain);

    const phone = (tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '').trim();
    const rawEmail = (tags.email || tags['contact:email'] || '').trim();
    const cat =
      tags.office || tags.amenity || tags.healthcare || tags.tourism || preset.label;

    candidates.push({
      company_name: name,
      domain,
      website_url: rawSite.startsWith('http') ? rawSite : `https://${domain}`,
      phone,
      osm_email: rawEmail,
      city: tags['addr:city'] || coords.label,
      category: String(cat).replace(/_/g, ' '),
      discovery_source: 'Sellbird - OSM',
    });

    if (candidates.length >= limit) break;
  }

  return { cityLabel: coords.label, candidates };
}

// ── Website Profiling & SyncGaze Signal Extraction (Ported from Sellbird profile.py) ──

const TECH_FINGERPRINTS = {
  WordPress: [/wp-content\//i, /wp-includes\//i],
  Shopify: [/cdn\.shopify\.com/i, /myshopify\.com/i],
  Wix: [/static\.parastorage\.com/i],
  Squarespace: [/static1\.squarespace\.com/i],
  Webflow: [/assets\.website-files\.com/i, /data-wf-domain/i],
  GoDaddyBuilder: [/img1\.wsimg\.com/i],
  HubSpot: [/js\.hs-scripts\.com/i, /js\.hsforms\.net/i],
  Zoho: [/zoho\.(com|in)/i, /salesiq\.zoho/i],
  GoogleTagManager: [/googletagmanager\.com\/gtm\.js/i],
  GoogleAnalytics: [/googletagmanager\.com\/gtag/i, /google-analytics\.com/i],
  Intercom: [/widget\.intercom\.io/i],
  Drift: [/js\.driftt\.com/i],
  Freshchat: [/wchat\.freshchat\.com/i],
  TawkTo: [/embed\.tawk\.to/i],
  Calendly: [/assets\.calendly\.com/i, /calendly\.com/i],
  Razorpay: [/checkout\.razorpay\.com/i],
  Stripe: [/js\.stripe\.com/i],
};

const GOOGLE_ADS_RE = /googleadservices\.com|gtag\/js\?id=AW-|google_conversion/i;
const META_PIXEL_RE = /connect\.facebook\.net\/[^"']*fbevents\.js|fbq\s*\(\s*['"]init/i;
const BOOKING_RE = /calendly\.com|cal\.com|acuityscheduling|setmore|zoho\.in\/bookings|book[-_ ]?(a[-_ ]?)?(demo|call|appointment|consultation)/i;
const FORM_RE = /<form[\s>]|typeform\.com|tally\.so|docs\.google\.com\/forms|hubspot.*forms|zoho.*form/i;
const CHAT_RE = /widget\.intercom\.io|js\.driftt\.com|embed\.tawk\.to|wchat\.freshchat\.com|crisp\.chat|tidio|wa\.me\//i;
const ATS_RE = /(boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|apply\.workable\.com|zohorecruit|keka\.com|freshteam)/i;
const FREE_MAIL_RE = /[a-z0-9._%+-]+@(gmail\.com|yahoo\.com|yahoo\.co\.in|hotmail\.com|outlook\.com|rediffmail\.com)\b/gi;

function decodeCfEmail(hex) {
  try {
    const r = parseInt(hex.slice(0, 2), 16);
    let out = '';
    for (let n = 2; n < hex.length; n += 2) {
      out += String.fromCharCode(parseInt(hex.slice(n, n + 2), 16) ^ r);
    }
    return out;
  } catch {
    return '';
  }
}

function extractPublishedEmails(html, domain) {
  const found = new Set();
  if (!html) return [];

  // Cloudflare protected emails
  const cfMatches = html.matchAll(/data-cfemail=["']([0-9a-fA-F]+)["']/g);
  for (const m of cfMatches) {
    const decoded = decodeCfEmail(m[1]);
    if (decoded.includes('@')) found.add(decoded.toLowerCase());
  }

  // Standard & mailto emails
  const mailMatches = html.matchAll(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g);
  for (const m of mailMatches) {
    const email = m[1].toLowerCase();
    if (/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(email)) continue;
    if (email.includes('example.com') || email.includes('sentry.io') || email.includes('wixpress.com')) continue;
    found.add(email);
  }

  const list = Array.from(found);
  // Prefer domain-matched emails first
  list.sort((a, b) => {
    const aDomain = a.endsWith(`@${domain}`) ? 0 : 1;
    const bDomain = b.endsWith(`@${domain}`) ? 0 : 1;
    return aDomain - bDomain;
  });
  return list;
}

// ── Decision-Maker Extraction (Ported from Sellbird people.py) ──

const NON_NAME_WORDS = new Set([
  'about', 'home', 'team', 'our', 'meet', 'contact', 'services', 'solutions', 'products',
  'privacy', 'terms', 'policy', 'careers', 'jobs', 'company', 'india', 'bengaluru', 'bangalore',
  'hyderabad', 'mumbai', 'pune', 'delhi', 'chennai', 'private', 'limited', 'pvt', 'ltd', 'llp',
  'software', 'technologies', 'technology', 'digital', 'marketing', 'consulting', 'studio',
  'labs', 'clinic', 'hospital', 'dental', 'institute', 'academy', 'school', 'college', 'support',
  'customer', 'client', 'clients', 'learn', 'more', 'read', 'view', 'book', 'demo', 'request',
  'free', 'best', 'top', 'leading', 'trusted', 'welcome', 'hello', 'office', 'management',
  'discount', 'tire', 'supply', 'chain', 'retail', 'bank', 'group', 'global', 'enterprise',
  'systems', 'network', 'networks', 'media', 'press', 'news', 'case', 'study', 'customer',
]);

const DECISION_TITLE_RE =
  /\b(founder|co-founder|cofounder|ceo|chief executive|cto|chief technology|managing director|director|owner|principal|president|partner|head of (?:engineering|operations|product|growth|it))\b/i;

function cleanPersonName(raw) {
  const txt = (raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!txt || txt.length > 42 || /[@\d|\/]/.test(txt)) return null;
  const parts = txt.split(' ').filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return null;
  for (const p of parts) {
    if (!/^[A-Z][a-zA-Z.'-]{1,20}$/.test(p)) return null;
    if (NON_NAME_WORDS.has(p.toLowerCase())) return null;
  }
  return parts.join(' ');
}

function extractPeopleFromHtml(html) {
  const people = [];
  if (!html) return people;

  // 1. JSON-LD schema.org founder / employee
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const items = Array.isArray(parsed) ? parsed : [parsed, ...(parsed['@graph'] || [])];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        for (const key of ['founder', 'founders', 'employee', 'author']) {
          if (key === 'author') continue; // skip blog post authors
          const val = item[key];
          const arr = Array.isArray(val) ? val : val ? [val] : [];
          for (const person of arr) {
            const name = cleanPersonName(typeof person === 'string' ? person : person?.name);
            if (name) {
              people.push({
                name,
                title: person?.jobTitle || (key.startsWith('founder') ? 'Founder' : 'Leadership'),
                source: 'schema',
              });
            }
          }
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  // 2. Prose patterns: "Founded by Name", "Name, Founder & CEO"
  const textOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' \n ')
    .replace(/\s+/g, ' ');

  const foundedByRe = /(?:founded by|led by|co-founded by|started by|owner(?:ship)?[:\s]+)\s*([A-Z][a-z]+\s+[A-Z][a-z]+)/g;
  for (const m of textOnly.matchAll(foundedByRe)) {
    const name = cleanPersonName(m[1]);
    if (name) people.push({ name, title: 'Founder / Owner', source: 'prose' });
  }

  // 3. Card / adjacent title patterns in raw HTML
  const cardRe = /<(?:h[1-6]|strong|b|span|p|div)[^>]*>\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\s*<\/(?:h[1-6]|strong|b|span|p|div)>\s*(?:<br\s*\/?>|\s|<[^>]{1,80}>){0,4}([^<\n]{3,60})/gi;
  for (const m of html.matchAll(cardRe)) {
    const name = cleanPersonName(m[1]);
    const maybeTitle = m[2].replace(/\s+/g, ' ').trim();
    if (name && DECISION_TITLE_RE.test(maybeTitle)) {
      people.push({ name, title: maybeTitle.slice(0, 50), source: 'card' });
    }
  }

  // Deduplicate by name
  const unique = [];
  const seen = new Set();
  for (const p of people) {
    const k = p.name.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(p);
    }
  }
  return unique.slice(0, 3);
}

async function checkDomainMx(domain) {
  try {
    const records = await dns.resolveMx(domain);
    return Array.isArray(records) && records.length > 0;
  } catch {
    return false;
  }
}

export function scoreProspectForSyncGaze({
  signals = [],
  techStack = [],
  freeEmails = [],
  hasPerson = false,
  emailStatus = 'unverified',
  targetOffer = 'all',
}) {
  // 1. SyncGaze Workspace Suite (Mail, Forms, Contacts)
  let workspaceScore = 0;
  if (signals.includes('FREE_EMAIL_ON_SITE')) workspaceScore += 42;
  if (signals.includes('NO_INTAKE_FORMS')) workspaceScore += 18;
  if (signals.includes('NO_ONLINE_BOOKING')) workspaceScore += 10;
  if (signals.includes('LEGACY_CMS_SITE') && signals.includes('FREE_EMAIL_ON_SITE')) workspaceScore += 10;

  // 2. Custom SaaS, Dashboards & Web/Mobile Apps
  let customSaasScore = 0;
  if (signals.includes('STARTUP_GROWTH_SIGNAL')) customSaasScore += 35;
  if (signals.includes('ACTIVE_CAREERS_PAGE')) customSaasScore += 28;
  if (signals.includes('LEGACY_CMS_SITE')) customSaasScore += 22;
  if (signals.includes('NO_SCHEMA_MARKUP')) customSaasScore += 8;

  // 3. AI Agents & Workflow Automation
  let aiAgentScore = 0;
  const runningAds = signals.includes('RUNNING_GOOGLE_ADS') || signals.includes('RUNNING_META_ADS');
  if (runningAds) aiAgentScore += 42;
  if (signals.includes('NO_AI_OR_CHAT_WIDGET')) aiAgentScore += runningAds ? 22 : 12;
  if (signals.includes('NO_ONLINE_BOOKING')) aiAgentScore += runningAds ? 15 : 8;

  let recommendedOffer = 'Custom SaaS & Apps';
  let bestOfferScore = customSaasScore;

  if (workspaceScore > customSaasScore && workspaceScore > aiAgentScore) {
    recommendedOffer = 'SyncGaze Workspace Suite';
    bestOfferScore = workspaceScore;
  } else if (aiAgentScore > customSaasScore && aiAgentScore > workspaceScore) {
    recommendedOffer = 'AI Agents & Automation';
    bestOfferScore = aiAgentScore;
  } else if (aiAgentScore === customSaasScore && runningAds) {
    recommendedOffer = 'AI Agents & Automation';
    bestOfferScore = aiAgentScore;
  }

  if (targetOffer === 'workspace') {
    recommendedOffer = 'SyncGaze Workspace Suite';
    bestOfferScore = workspaceScore;
  } else if (targetOffer === 'saas') {
    recommendedOffer = 'Custom SaaS & Apps';
    bestOfferScore = customSaasScore;
  } else if (targetOffer === 'ai') {
    recommendedOffer = 'AI Agents & Automation';
    bestOfferScore = aiAgentScore;
  }

  const fitScore = Math.min(
    100,
    20 +
      bestOfferScore +
      (hasPerson ? 15 : 0) +
      (emailStatus === 'published' ? 15 : emailStatus === 'guess' ? 5 : 0)
  );

  const summaryParts = [];
  if (signals.includes('FREE_EMAIL_ON_SITE')) {
    summaryParts.push(freeEmails[0] ? `Uses free email (${freeEmails[0]})` : 'Uses free consumer email on site');
  }
  if (runningAds) summaryParts.push('Actively running paid ads');
  if (signals.includes('NO_ONLINE_BOOKING')) summaryParts.push('No online booking widget');
  if (signals.includes('NO_AI_OR_CHAT_WIDGET')) summaryParts.push('No live chat / AI assistant');
  if (signals.includes('ACTIVE_CAREERS_PAGE')) summaryParts.push('Active hiring / careers page');
  if (signals.includes('STARTUP_GROWTH_SIGNAL')) summaryParts.push('Startup / funding signals');
  if (techStack.length > 0) summaryParts.push(`Stack: ${techStack.slice(0, 4).join(', ')}`);

  return {
    fit_score: fitScore,
    recommended_offer: recommendedOffer,
    profile_summary: summaryParts.join(' · ') || 'Live website profiled',
  };
}

export async function profileAndEnrichCandidate(candidate, targetOffer = 'all') {
  const base = candidate.website_url.replace(/\/+$/, '');
  const home = await fetchPublicText(base, 8500);
  if (!home || !home.text) {
    return null; // Unreachable or non-HTML site
  }

  const finalDomain = normalizeDomain(home.url) || candidate.domain;
  const htmlList = [home.text];

  // Fetch up to 2 subpages (/about, /contact or /careers) in parallel for deeper signals + people
  const [aboutRes, contactRes, careersRes] = await Promise.all([
    fetchPublicText(`${base}/about`, 5500),
    fetchPublicText(`${base}/contact`, 5500),
    fetchPublicText(`${base}/careers`, 5500),
  ]);
  if (aboutRes?.text) htmlList.push(aboutRes.text);
  if (contactRes?.text) htmlList.push(contactRes.text);
  if (careersRes?.text) htmlList.push(careersRes.text);

  const combinedHtml = htmlList.join('\n');
  const lowerCombined = combinedHtml.toLowerCase();

  // Detect tech stack
  const techStack = [];
  for (const [tech, patterns] of Object.entries(TECH_FINGERPRINTS)) {
    if (patterns.some((re) => re.test(combinedHtml))) {
      techStack.push(tech);
    }
  }

  // Detect SyncGaze buying signals
  const signals = [];
  const freeEmails = Array.from(
    new Set(
      (
        `${combinedHtml}\n${candidate.osm_email || ''}`.match(FREE_MAIL_RE) || []
      ).map((e) => e.toLowerCase())
    )
  );
  if (freeEmails.length > 0) {
    signals.push('FREE_EMAIL_ON_SITE');
  }
  if (!BOOKING_RE.test(combinedHtml)) {
    signals.push('NO_ONLINE_BOOKING');
  }
  if (!FORM_RE.test(combinedHtml)) {
    signals.push('NO_INTAKE_FORMS');
  }
  if (GOOGLE_ADS_RE.test(combinedHtml)) {
    signals.push('RUNNING_GOOGLE_ADS');
  }
  if (META_PIXEL_RE.test(combinedHtml)) {
    signals.push('RUNNING_META_ADS');
  }
  if (!CHAT_RE.test(combinedHtml)) {
    signals.push('NO_AI_OR_CHAT_WIDGET');
  }
  if (['Wix', 'GoDaddyBuilder', 'WordPress'].some((t) => techStack.includes(t))) {
    signals.push('LEGACY_CMS_SITE');
  }
  if (ATS_RE.test(combinedHtml) || careersRes?.status === 200) {
    signals.push('ACTIVE_CAREERS_PAGE');
  }
  if (/y combinator|yc [sw]\d{2}|antler|techstars|seed round|series [ab]|we raised/i.test(lowerCombined)) {
    signals.push('STARTUP_GROWTH_SIGNAL');
  }
  if (!/application\/ld\+json/i.test(combinedHtml)) {
    signals.push('NO_SCHEMA_MARKUP');
  }

  // Decision-maker enrichment & email verification
  const people = extractPeopleFromHtml(combinedHtml);
  const topPerson = people[0] || null;
  const publishedEmails = extractPublishedEmails(combinedHtml, finalDomain);
  const hasMx = await checkDomainMx(finalDomain);

  let chosenEmail = candidate.osm_email || publishedEmails[0] || '';
  let emailStatus = 'unverified';

  if (chosenEmail) {
    emailStatus = hasMx ? 'published' : 'no-mx';
    if (!signals.includes('FREE_EMAIL_ON_SITE') && FREE_MAIL_RE.test(chosenEmail)) {
      signals.push('FREE_EMAIL_ON_SITE');
      freeEmails.push(chosenEmail);
    }
  } else if (topPerson && hasMx) {
    const parts = topPerson.name.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/);
    if (parts.length >= 2) {
      chosenEmail = `${parts[0]}@${finalDomain}`;
      emailStatus = 'guess';
    }
  } else if (hasMx) {
    chosenEmail = `contact@${finalDomain}`;
    emailStatus = 'guess';
  }

  const scored = scoreProspectForSyncGaze({
    signals,
    techStack,
    freeEmails,
    hasPerson: Boolean(topPerson),
    emailStatus,
    targetOffer,
  });

  return {
    company_name: candidate.company_name,
    domain: finalDomain,
    website_url: home.url || candidate.website_url,
    phone: candidate.phone || '',
    city: candidate.city || '',
    category: candidate.category || '',
    discovery_source: candidate.discovery_source || 'Sellbird - OSM',
    fit_score: scored.fit_score,
    recommended_offer: scored.recommended_offer,
    signals,
    tech_stack: techStack,
    decision_maker_name: topPerson ? topPerson.name : '',
    decision_maker_title: topPerson ? topPerson.title : '',
    email: chosenEmail,
    email_status: emailStatus,
    profile_summary: scored.profile_summary,
  };
}

export async function runSellbirdProspecting({ city, vertical, targetOffer = 'all', limit = 15 }) {
  const { cityLabel, candidates } = await discoverFromOpenStreetMap({
    city,
    vertical,
    limit: Math.min(25, Math.max(5, Number(limit) || 15)),
  });

  // Profile in bounded parallel batches of 4 so it finishes fast without overloading sockets
  const results = [];
  const batchSize = 4;
  for (let i = 0; i < candidates.length; i += batchSize) {
    const chunk = candidates.slice(i, i + batchSize);
    const profiled = await Promise.all(
      chunk.map((c) => profileAndEnrichCandidate(c, targetOffer))
    );
    for (const item of profiled) {
      if (item) results.push(item);
    }
  }

  results.sort((a, b) => b.fit_score - a.fit_score);
  return {
    cityLabel,
    discoveredCount: candidates.length,
    qualified: results,
  };
}

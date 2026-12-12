import { XMLParser } from 'fast-xml-parser';
import { cache } from './cache.js';

const DEFAULT_TIMEOUT_MS = 8500;

export const TTL = {
  weather: Number(process.env.WEATHER_CACHE_TTL_MS) || 30 * 60 * 1000, // 30 minutes
  currency: Number(process.env.CURRENCY_CACHE_TTL_MS) || 24 * 60 * 60 * 1000, // 24 hours
  news: Number(process.env.NEWS_CACHE_TTL_MS) || 15 * 60 * 1000, // 15 minutes
  laws: Number(process.env.LAWS_CACHE_TTL_MS) || 60 * 60 * 1000, // 1 hour
};

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

export const UZBEKISTAN_CITIES = {
  Toshkent: { lat: 41.2995, lon: 69.2401, region: 'Toshkent shahri' },
  Samarqand: { lat: 39.6542, lon: 66.9597, region: 'Samarqand viloyati' },
  Buxoro: { lat: 39.7747, lon: 64.4286, region: 'Buxoro viloyati' },
  Xiva: { lat: 41.3775, lon: 60.3619, region: 'Xorazm viloyati' },
  Urganch: { lat: 41.55, lon: 60.6333, region: 'Xorazm viloyati' },
  "Farg‘ona": { lat: 40.3864, lon: 71.7864, region: "Farg‘ona viloyati" },
  Andijon: { lat: 40.7821, lon: 72.3442, region: 'Andijon viloyati' },
  Namangan: { lat: 40.9983, lon: 71.6726, region: 'Namangan viloyati' },
  Nukus: { lat: 42.4619, lon: 59.6166, region: 'Qoraqalpog‘iston Respublikasi' },
  Termiz: { lat: 37.2242, lon: 67.2783, region: 'Surxondaryo viloyati' },
  Qarshi: { lat: 38.8606, lon: 65.7891, region: 'Qashqadaryo viloyati' },
  Navoiy: { lat: 40.0844, lon: 65.3792, region: 'Navoiy viloyati' },
  Jizzax: { lat: 40.1158, lon: 67.8422, region: 'Jizzax viloyati' },
  Guliston: { lat: 40.4897, lon: 68.7842, region: 'Sirdaryo viloyati' },
};

const CITY_ALIASES = {
  toshkent: 'Toshkent',
  tashkent: 'Toshkent',
  samarqand: 'Samarqand',
  samarkand: 'Samarqand',
  buxoro: 'Buxoro',
  bukhara: 'Buxoro',
  xiva: 'Xiva',
  khiva: 'Xiva',
  urganch: 'Urganch',
  urgench: 'Urganch',
  fargona: "Farg‘ona",
  fergana: "Farg‘ona",
  andijon: 'Andijon',
  andijan: 'Andijon',
  namangan: 'Namangan',
  nukus: 'Nukus',
  termiz: 'Termiz',
  termez: 'Termiz',
  qarshi: 'Qarshi',
  karshi: 'Qarshi',
  navoiy: 'Navoiy',
  navoi: 'Navoiy',
  jizzax: 'Jizzax',
  jizzakh: 'Jizzax',
  guliston: 'Guliston',
};

export function resolveCityName(rawCity) {
  if (!rawCity || typeof rawCity !== 'string') return 'Toshkent';
  const trimmed = rawCity.trim();
  if (UZBEKISTAN_CITIES[trimmed]) return trimmed;
  const normalized = trimmed.toLowerCase().replace(/['‘’`ʻʼ]/g, '');
  return CITY_ALIASES[normalized] || 'Toshkent';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Tashqi server javobi kechikdi (${Math.round(timeoutMs / 1000)}s)`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function mapWmoCodeToUz(code) {
  const c = Number(code);
  if (c === 0) return { label: 'Ochiq va quyoshli', icon: 'sun' };
  if ([1, 2].includes(c)) return { label: 'Kam bulutli', icon: 'cloud-sun' };
  if (c === 3) return { label: 'Bulutli', icon: 'cloud' };
  if ([45, 48].includes(c)) return { label: 'Tuman', icon: 'fog' };
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c)) return { label: 'Yomg‘ir', icon: 'rain' };
  if ([71, 73, 75, 77, 85, 86].includes(c)) return { label: 'Qor', icon: 'snow' };
  if ([95, 96, 99].includes(c)) return { label: 'Momaqaldiroq', icon: 'storm' };
  return { label: 'O‘zgaruvchan ob-havo', icon: 'cloud-sun' };
}

function mapOwmCodeToIcon(id) {
  const c = Number(id);
  if (c >= 200 && c < 300) return 'storm';
  if (c >= 300 && c < 600) return 'rain';
  if (c >= 600 && c < 700) return 'snow';
  if (c >= 700 && c < 800) return 'fog';
  if (c === 800) return 'sun';
  if (c === 801 || c === 802) return 'cloud-sun';
  if (c >= 803) return 'cloud';
  return 'cloud-sun';
}

function stripHtml(text = '') {
  return String(text)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseLexDescription(desc = '') {
  const clean = stripHtml(desc);
  const numMatch = clean.match(/№\s*([^\s.]+)/i);
  const adoptedMatch = clean.match(/Qabul qilingan sana\s+(\d{2}\.\d{2}\.\d{4})/i);
  const effectiveMatch = clean.match(/Kuchga kirish sanasi\s+(\d{2}\.\d{2}\.\d{4})/i);

  let approvalDate = '';
  if (adoptedMatch) {
    const [d, m, y] = adoptedMatch[1].split('.');
    approvalDate = `${y}-${m}-${d}`;
  }

  let docType = 'Qonunchilik hujjati';
  let category = 'Barcha qonunlar';
  const lower = clean.toLowerCase();
  if (lower.includes('prezidentining farmoni') || lower.includes('pf-')) {
    docType = 'Prezident farmoni';
    category = 'Prezident farmonlari';
  } else if (lower.includes('prezidentining qarori') || lower.includes('pq-')) {
    docType = 'Prezident qarori';
    category = 'Prezident farmonlari';
  } else if (lower.includes('vazirlar mahkamasining qarori') || lower.includes('vmq')) {
    docType = 'Vazirlar Mahkamasi qarori';
    category = 'Hukumat qarorlari';
  } else if (lower.includes('buyrug') || lower.includes('vazirligi') || lower.includes('ro‘yxat raqami')) {
    docType = 'Vazirlik / idora hujjati';
    category = 'Vazirlik buyruqlari';
  } else if (lower.includes('qonun')) {
    docType = 'O‘zbekiston Respublikasi Qonuni';
    category = 'Barcha qonunlar';
  }

  return {
    number: numMatch ? numMatch[1] : 'Lex.uz hujjati',
    approvalDate,
    effectiveDate: effectiveMatch ? effectiveMatch[1] : '',
    docType,
    category,
    cleanDescription: clean,
  };
}

export function getHealthStatus() {
  return {
    status: 200,
    body: {
      ok: true,
      timestamp: new Date().toISOString(),
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
      providers: {
        weather: process.env.OPENWEATHER_API_KEY?.trim() ? 'openweathermap+open-meteo' : 'open-meteo',
        currency: 'cbu.uz',
        news: process.env.NEWS_API_KEY?.trim() ? 'newsapi+rss' : 'uza.uz+kun.uz',
        laws: 'lex.uz',
      },
      cache: cache.stats(),
    },
  };
}

async function fetchOpenWeatherMap(cityName, coords, owmKey) {
  const [currResp, forecastResp] = await Promise.all([
    fetchWithTimeout(
      `https://api.openweathermap.org/data/2.5/weather?lat=${coords.lat}&lon=${coords.lon}&units=metric&lang=uz&appid=${encodeURIComponent(owmKey)}`
    ),
    fetchWithTimeout(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${coords.lat}&lon=${coords.lon}&units=metric&lang=uz&appid=${encodeURIComponent(owmKey)}`
    ),
  ]);
  if (!currResp.ok || !forecastResp.ok) {
    throw new Error(`OpenWeatherMap xatosi: ${!currResp.ok ? currResp.status : forecastResp.status}`);
  }
  const curr = await currResp.json();
  const fc = await forecastResp.json();
  const dailyMap = new Map();
  for (const item of fc.list || []) {
    const day = (item.dt_txt || '').slice(0, 10);
    if (!day) continue;
    const icon = mapOwmCodeToIcon(item.weather?.[0]?.id);
    const existing = dailyMap.get(day);
    if (!existing) {
      dailyMap.set(day, {
        date: day,
        tempMin: Math.round(item.main.temp_min),
        tempMax: Math.round(item.main.temp_max),
        condition: item.weather?.[0]?.description || 'Ob-havo',
        icon,
      });
    } else {
      existing.tempMin = Math.min(existing.tempMin, Math.round(item.main.temp_min));
      existing.tempMax = Math.max(existing.tempMax, Math.round(item.main.temp_max));
    }
  }
  return {
    city: cityName,
    region: coords.region,
    source: 'OpenWeatherMap API',
    sourceUrl: 'https://openweathermap.org',
    current: {
      temperature: Math.round(curr.main.temp),
      feelsLike: Math.round(curr.main.feels_like),
      humidity: curr.main.humidity,
      windSpeed: Math.round((curr.wind?.speed || 0) * 3.6),
      condition: curr.weather?.[0]?.description || 'Ochiq',
      icon: mapOwmCodeToIcon(curr.weather?.[0]?.id),
    },
    forecast: Array.from(dailyMap.values()).slice(0, 5),
    cities: Object.keys(UZBEKISTAN_CITIES),
  };
}

async function fetchOpenMeteo(cityName, coords) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia%2FTashkent&forecast_days=6`;
  const resp = await fetchWithTimeout(url, {
    headers: { 'User-Agent': 'MyUzbekistanPortal/1.0' },
  });
  if (!resp.ok) throw new Error(`Open-Meteo API javobi: ${resp.status}`);
  const json = await resp.json();
  if (!json?.current) {
    throw new Error('Open-Meteo API kutilgan ma’lumotni qaytarmadi');
  }
  const currMeta = mapWmoCodeToUz(json.current.weather_code);
  const daily = json.daily || {};
  const forecast = (daily.time || []).slice(0, 5).map((dateStr, idx) => {
    const meta = mapWmoCodeToUz(daily.weather_code?.[idx]);
    return {
      date: dateStr,
      tempMin: Math.round(daily.temperature_2m_min?.[idx] ?? 0),
      tempMax: Math.round(daily.temperature_2m_max?.[idx] ?? 0),
      condition: meta.label,
      icon: meta.icon,
    };
  });

  return {
    city: cityName,
    region: coords.region,
    source: 'Open-Meteo Real-Time API',
    sourceUrl: 'https://open-meteo.com',
    current: {
      temperature: Math.round(json.current.temperature_2m ?? 0),
      feelsLike: Math.round(json.current.apparent_temperature ?? json.current.temperature_2m ?? 0),
      humidity: Math.round(json.current.relative_humidity_2m ?? 0),
      windSpeed: Math.round(json.current.wind_speed_10m ?? 0),
      condition: currMeta.label,
      icon: currMeta.icon,
    },
    forecast,
    cities: Object.keys(UZBEKISTAN_CITIES),
  };
}

export async function getWeather({ city, forceRefresh = false } = {}) {
  const cityName = resolveCityName(city);
  const cacheKey = `weather:${cityName}`;

  if (!forceRefresh) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        status: 200,
        body: {
          ...cached.data,
          cached: true,
          fetchedAt: new Date(cached.fetchedAt).toISOString(),
          nextRefreshAt: new Date(cached.expiresAt).toISOString(),
        },
      };
    }
  }

  const coords = UZBEKISTAN_CITIES[cityName];
  const owmKey = process.env.OPENWEATHER_API_KEY?.trim();

  try {
    let payload;
    if (owmKey) {
      try {
        payload = await fetchOpenWeatherMap(cityName, coords, owmKey);
      } catch (owmErr) {
        console.warn(`OpenWeatherMap fallback to Open-Meteo for ${cityName}:`, owmErr.message);
        payload = await fetchOpenMeteo(cityName, coords);
      }
    } else {
      payload = await fetchOpenMeteo(cityName, coords);
    }

    const entry = cache.set(cacheKey, payload, TTL.weather);
    return {
      status: 200,
      body: {
        ...payload,
        cached: false,
        fetchedAt: new Date(entry.fetchedAt).toISOString(),
        nextRefreshAt: new Date(entry.expiresAt).toISOString(),
      },
    };
  } catch (err) {
    const stale = cache.getStale(cacheKey);
    if (stale) {
      return {
        status: 200,
        body: {
          ...stale.data,
          cached: true,
          isStale: true,
          warning: `Jonli yangilashda xatolik (${err.message}), keshdagi oxirgi ma'lumot ko'rsatilmoqda.`,
          fetchedAt: new Date(stale.fetchedAt).toISOString(),
          nextRefreshAt: new Date(Date.now() + 60000).toISOString(),
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `Ob-havo ma'lumotlarini yuklab bo'lmadi: ${err.message}`,
      },
    };
  }
}

export async function getCurrency({ forceRefresh = false } = {}) {
  const cacheKey = 'currency:cbu';

  if (!forceRefresh) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        status: 200,
        body: {
          ...cached.data,
          cached: true,
          fetchedAt: new Date(cached.fetchedAt).toISOString(),
          nextRefreshAt: new Date(cached.expiresAt).toISOString(),
        },
      };
    }
  }

  try {
    const resp = await fetchWithTimeout('https://cbu.uz/uz/arkhiv-kursov-valyut/json/', {
      headers: { 'User-Agent': 'MyUzbekistanPortal/1.0', Accept: 'application/json' },
    });
    if (!resp.ok) throw new Error(`Markaziy bank API javobi: ${resp.status}`);
    const list = await resp.json();
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Markaziy bankdan bo‘sh javob keldi');
    }

    const priorityCodes = ['USD', 'EUR', 'RUB', 'GBP', 'JPY', 'CHF', 'CNY', 'KZT', 'TRY'];
    const filtered = list
      .filter((item) => priorityCodes.includes(item.Ccy))
      .sort((a, b) => priorityCodes.indexOf(a.Ccy) - priorityCodes.indexOf(b.Ccy))
      .map((item) => {
        const parsedRate = parseFloat(String(item.Rate ?? '').replace(',', '.'));
        const parsedDiff = parseFloat(String(item.Diff ?? '0').replace(',', '.'));
        return {
          code: item.Ccy,
          nameUz: item.CcyNm_UZ || item.Ccy,
          nameRu: item.CcyNm_RU || item.Ccy,
          nameEn: item.CcyNm_EN || item.Ccy,
          nominal: Number(item.Nominal) || 1,
          rate: Number.isFinite(parsedRate) ? parsedRate : 0,
          diff: Number.isFinite(parsedDiff) ? parsedDiff : 0,
          date: item.Date || '',
        };
      })
      .filter((item) => item.rate > 0);

    if (filtered.length === 0) {
      throw new Error('Valyuta kurslari formatini o‘qib bo‘lmadi');
    }

    const payload = {
      source: 'O‘zbekiston Respublikasi Markaziy banki (CBU)',
      sourceUrl: 'https://cbu.uz/uz/arkhiv-kursov-valyut/',
      officialDate: filtered[0]?.date || '',
      rates: filtered,
    };

    const entry = cache.set(cacheKey, payload, TTL.currency);
    return {
      status: 200,
      body: {
        ...payload,
        cached: false,
        fetchedAt: new Date(entry.fetchedAt).toISOString(),
        nextRefreshAt: new Date(entry.expiresAt).toISOString(),
      },
    };
  } catch (err) {
    const stale = cache.getStale(cacheKey);
    if (stale) {
      return {
        status: 200,
        body: {
          ...stale.data,
          cached: true,
          isStale: true,
          warning: `CBU API bilan bog‘lanishda xatolik (${err.message}), oxirgi saqlangan kurslar ko‘rsatilmoqda.`,
          fetchedAt: new Date(stale.fetchedAt).toISOString(),
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `Markaziy bank valyuta kurslarini yuklab bo‘lmadi: ${err.message}`,
      },
    };
  }
}

export async function getNews({ forceRefresh = false } = {}) {
  const cacheKey = 'news:uz';

  if (!forceRefresh) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        status: 200,
        body: {
          ...cached.data,
          cached: true,
          fetchedAt: new Date(cached.fetchedAt).toISOString(),
          nextRefreshAt: new Date(cached.expiresAt).toISOString(),
        },
      };
    }
  }

  const newsApiKey = process.env.NEWS_API_KEY?.trim();

  try {
    const articles = [];
    const errors = [];

    const feeds = [
      { url: 'https://kun.uz/news/rss', sourceName: 'Kun.uz', sourceUrl: 'https://kun.uz' },
      { url: 'https://uza.uz/uz/rss', sourceName: 'O‘zA (Milliy axborot agentligi)', sourceUrl: 'https://uza.uz' },
    ];

    const feedResults = await Promise.allSettled(
      feeds.map(async (f) => {
        const resp = await fetchWithTimeout(f.url, { headers: { 'User-Agent': 'MyUzbekistanPortal/1.0' } });
        if (!resp.ok) throw new Error(`${f.sourceName}: HTTP ${resp.status}`);
        const xml = await resp.text();
        const parsed = xmlParser.parse(xml);
        const rawItems = parsed?.rss?.channel?.item || [];
        const list = Array.isArray(rawItems) ? rawItems : [rawItems];
        return list.slice(0, 12).map((item, idx) => {
          const link = typeof item.link === 'string' ? item.link : item.guid?.['#text'] || f.sourceUrl;
          const img = item.enclosure?.['@_url'] || item['media:content']?.['@_url'] || null;
          return {
            id: Buffer.from(link).toString('base64url').slice(0, 24) + '_' + idx,
            title: stripHtml(item.title || ''),
            summary: stripHtml(item.description || ''),
            fullText: stripHtml(item['yandex:full-text'] || item.description || ''),
            category: stripHtml(item.category || 'Yangiliklar'),
            publishedAt: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString(),
            sourceName: f.sourceName,
            sourceUrl: link,
            image: img,
          };
        });
      })
    );

    for (const r of feedResults) {
      if (r.status === 'fulfilled') {
        articles.push(...r.value);
      } else {
        errors.push(r.reason?.message || 'RSS xatosi');
      }
    }

    if (newsApiKey) {
      try {
        const nr = await fetchWithTimeout(
          `https://newsapi.org/v2/everything?q=Uzbekistan&sortBy=publishedAt&pageSize=8&apiKey=${encodeURIComponent(newsApiKey)}`
        );
        if (nr.ok) {
          const nj = await nr.json();
          for (const a of nj.articles || []) {
            articles.push({
              id: Buffer.from(a.url || a.title).toString('base64url').slice(0, 24),
              title: a.title,
              summary: a.description || '',
              fullText: a.content || a.description || '',
              category: 'Xalqaro / NewsAPI',
              publishedAt: a.publishedAt || new Date().toISOString(),
              sourceName: a.source?.name || 'NewsAPI',
              sourceUrl: a.url,
              image: a.urlToImage || null,
            });
          }
        }
      } catch (e) {
        errors.push(`NewsAPI: ${e.message}`);
      }
    }

    if (articles.length === 0) {
      throw new Error(errors.join('; ') || 'Yangiliklar manbalaridan ma’lumot olinmadi');
    }

    articles.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

    const payload = {
      sources: ['O‘zA (uza.uz)', 'Kun.uz', ...(newsApiKey ? ['NewsAPI'] : [])],
      articles,
    };

    const entry = cache.set(cacheKey, payload, TTL.news);
    return {
      status: 200,
      body: {
        ...payload,
        cached: false,
        fetchedAt: new Date(entry.fetchedAt).toISOString(),
        nextRefreshAt: new Date(entry.expiresAt).toISOString(),
      },
    };
  } catch (err) {
    const stale = cache.getStale(cacheKey);
    if (stale) {
      return {
        status: 200,
        body: {
          ...stale.data,
          cached: true,
          isStale: true,
          warning: `Yangiliklarni yangilashda xatolik (${err.message}), keshdagi ma'lumotlar ko'rsatilmoqda.`,
          fetchedAt: new Date(stale.fetchedAt).toISOString(),
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `Yangiliklarni yuklab bo‘lmadi: ${err.message}`,
      },
    };
  }
}

export async function getLaws({ forceRefresh = false } = {}) {
  const cacheKey = 'laws:lexuz';

  if (!forceRefresh) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return {
        status: 200,
        body: {
          ...cached.data,
          cached: true,
          fetchedAt: new Date(cached.fetchedAt).toISOString(),
          nextRefreshAt: new Date(cached.expiresAt).toISOString(),
        },
      };
    }
  }

  try {
    const resp = await fetchWithTimeout('https://lex.uz/uz/rss', {
      headers: { 'User-Agent': 'MyUzbekistanPortal/1.0' },
    });
    if (!resp.ok) throw new Error(`Lex.uz RSS javobi: ${resp.status}`);
    const xml = await resp.text();
    const parsed = xmlParser.parse(xml);
    const rawItems = parsed?.rss?.channel?.item || [];
    const items = (Array.isArray(rawItems) ? rawItems : [rawItems]).slice(0, 40).map((item) => {
      const relLink = typeof item.link === 'string' ? item.link : item.guid?.['#text'] || '/';
      const fullUrl = relLink.startsWith('http') ? relLink : `https://lex.uz${relLink.startsWith('/') ? '' : '/'}${relLink}`;
      const meta = parseLexDescription(item.description || '');
      const idSlug = 'lex_' + relLink.replace(/[^a-zA-Z0-9]/g, '');

      return {
        id: idSlug,
        title: stripHtml(item.title || ''),
        number: meta.number,
        approvalDate: meta.approvalDate || (item.pubDate ? new Date(item.pubDate).toISOString().slice(0, 10) : ''),
        effectiveDate: meta.effectiveDate,
        docType: meta.docType,
        category: meta.category,
        shortDesc: meta.cleanDescription,
        sourceUrl: fullUrl,
        sourceLabel: 'Lex.uz — Rasmiy hujjat',
        publishedAt: item.pubDate ? new Date(item.pubDate).toISOString() : '',
        isLiveLex: true,
        verifiedSource: true,
      };
    });

    const payload = {
      source: 'Lex.uz — Qonunchilik ma’lumotlari milliy bazasi',
      sourceUrl: 'https://lex.uz',
      liveLaws: items,
    };

    const entry = cache.set(cacheKey, payload, TTL.laws);
    return {
      status: 200,
      body: {
        ...payload,
        cached: false,
        fetchedAt: new Date(entry.fetchedAt).toISOString(),
        nextRefreshAt: new Date(entry.expiresAt).toISOString(),
      },
    };
  } catch (err) {
    const stale = cache.getStale(cacheKey);
    if (stale) {
      return {
        status: 200,
        body: {
          ...stale.data,
          cached: true,
          isStale: true,
          warning: `Lex.uz bilan bog‘lanishda xatolik (${err.message}), keshdagi hujjatlar ko‘rsatilmoqda.`,
          fetchedAt: new Date(stale.fetchedAt).toISOString(),
        },
      };
    }
    return {
      status: 502,
      body: {
        error: `Lex.uz rasmiy hujjatlarini yuklab bo‘lmadi: ${err.message}`,
      },
    };
  }
}

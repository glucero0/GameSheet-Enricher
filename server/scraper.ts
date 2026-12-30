import * as cheerio from 'cheerio';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { EnrichGameRequest, EnrichGameResponse, ScrapeSource } from '../src/types.ts';

const USER_AGENT =
  'GameSheetEnricher/1.0 (+https://en.wikipedia.org/wiki/Video_game) Mozilla/5.0';

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

const cache = new Map<string, { expiresAt: number; data: EnrichGameResponse }>();
const CACHE_TTL_MS = 1000 * 60 * 15;

function normalizeTitle(str: string): string {
  return str
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[:\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPcPlatform(platform: string, store?: string): boolean {
  const combined = `${platform} ${store ?? ''}`.toLowerCase();
  return (
    combined.includes('pc') ||
    combined.includes('windows') ||
    combined.includes('steam') ||
    combined.includes('mac') ||
    combined.includes('linux') ||
    combined.includes('gog') ||
    combined.includes('epic') ||
    combined.includes('deck')
  );
}

function getPlatformAliases(platform: string): string[] {
  const p = platform.toLowerCase();
  const aliases = new Set<string>();
  if (!p.trim()) return [];
  aliases.add(p.trim());

  if (p.includes('switch')) aliases.add('switch').add('nintendo switch');
  if (p.includes('wii u')) aliases.add('wii u');
  if (p.includes('wii') && !p.includes('wii u')) aliases.add('wii');
  if (p.includes('ps5') || p.includes('playstation 5')) aliases.add('ps5').add('playstation 5');
  if (p.includes('ps4') || p.includes('playstation 4')) aliases.add('ps4').add('playstation 4');
  if (p.includes('ps3') || p.includes('playstation 3')) aliases.add('ps3').add('playstation 3');
  if (p.includes('ps2') || p.includes('playstation 2')) aliases.add('ps2').add('playstation 2');
  if (p.includes('xbox series')) aliases.add('xbox series x/s').add('xbox series');
  if (p.includes('xbox one')) aliases.add('xbox one');
  if (p.includes('xbox 360')) aliases.add('xbox 360');
  if (p.includes('pc') || p.includes('windows')) aliases.add('windows').add('pc').add('microsoft windows');
  if (p.includes('mac')) aliases.add('macos').add('os x').add('mac');
  if (p.includes('ios')) aliases.add('ios');
  if (p.includes('android')) aliases.add('android');

  return Array.from(aliases);
}

function cleanWikiText(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .trim();
}

function extractInfoboxField($: cheerio.CheerioAPI, $cell: cheerio.Cheerio<any>): {
  values: string[];
  platformTagged: boolean;
} {
  const clone = $cell.clone();
  clone.find('sup.reference, style, script, .mw-editsection').remove();
  clone.find('br').replaceWith('\n');

  const items: string[] = [];
  const $lis = clone.find('li');
  if ($lis.length > 0) {
    $lis.each((_, li) => {
      const text = cleanWikiText($(li).text());
      if (text) items.push(text);
    });
  } else {
    const rawLines = clone.text().split('\n');
    for (const line of rawLines) {
      const cleaned = cleanWikiText(line);
      if (cleaned) items.push(cleaned);
    }
  }

  const deduped = Array.from(new Set(items)).filter(Boolean);
  const platformTagged = deduped.some((entry) => entry.includes(':'));
  return { values: deduped, platformTagged };
}

function resolvePlatformEntries(entries: string[], platform: string): string {
  if (entries.length === 0) return '';
  if (entries.length === 1) {
    const single = entries[0];
    const colonIdx = single.indexOf(':');
    if (colonIdx > 0 && colonIdx < 24) {
      return single.slice(colonIdx + 1).trim();
    }
    return single;
  }

  const aliases = getPlatformAliases(platform);
  if (aliases.length > 0) {
    const matched = entries.filter((entry) => {
      const lower = entry.toLowerCase();
      return aliases.some((alias) => lower.includes(alias));
    });
    if (matched.length > 0) {
      const cleanedMatched = matched.map((m) => {
        const colonIdx = m.indexOf(':');
        if (colonIdx > 0 && colonIdx < 28) {
          return m.slice(colonIdx + 1).trim();
        }
        return m;
      });
      return Array.from(new Set(cleanedMatched)).join(', ');
    }
  }

  // Fallback: strip region/platform prefixes like "WW:" or "NA:" if universal
  const stripped = entries.map((m) => {
    const colonIdx = m.indexOf(':');
    if (colonIdx > 0 && colonIdx < 20) {
      const prefix = m.slice(0, colonIdx).trim().toLowerCase();
      if (['ww', 'na', 'eu', 'jp', 'pal', 'int'].includes(prefix)) {
        return m.slice(colonIdx + 1).trim();
      }
    }
    return m;
  });

  return Array.from(new Set(stripped)).join(', ');
}

interface WikiScrapeResult {
  developers: string | null;
  publishers: string | null;
  title: string;
  url: string;
  hasPlatformNotes: boolean;
}

async function scrapeWikipedia(name: string, platform: string): Promise<WikiScrapeResult | null> {
  const queries = [`"${name}" video game`, `${name} video game`, name];
  const candidateTitles: Array<{ title: string; score: number }> = [];
  const seen = new Set<string>();
  const normTarget = normalizeTitle(name);

  for (const q of queries) {
    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        q
      )}&srlimit=5&format=json`;
      const res = await fetch(searchUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        query?: { search?: Array<{ title: string; snippet?: string }> };
      };
      const results = json.query?.search ?? [];
      for (const item of results) {
        if (seen.has(item.title)) continue;
        seen.add(item.title);

        const normItem = normalizeTitle(item.title.replace(/\(.*?\)/g, ''));
        const snippet = (item.snippet ?? '').toLowerCase();
        const lowerTitle = item.title.toLowerCase();
        let score = 0;

        if (normItem === normTarget) score += 60;
        else if (normItem.includes(normTarget) || normTarget.includes(normItem)) score += 30;

        if (lowerTitle.includes('video game')) score += 45;
        if (snippet.includes('video game') || snippet.includes('developed by') || snippet.includes('published by')) {
          score += 35;
        }
        if (lowerTitle.includes('(film)') || lowerTitle.includes('(album)') || lowerTitle.includes('(novel)')) {
          score -= 50;
        }

        candidateTitles.push({ title: item.title, score });
      }

      if (candidateTitles.some((c) => c.score >= 80)) break;
    } catch {
      // Continue to next query
    }
  }

  candidateTitles.sort((a, b) => b.score - a.score);

  for (const candidate of candidateTitles.slice(0, 3)) {
    try {
      const parseUrl = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(
        candidate.title
      )}&prop=text|displaytitle&redirects=1&format=json`;
      const res = await fetch(parseUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        parse?: { title?: string; text?: { '*': string } };
      };
      const html = data.parse?.text?.['*'];
      if (!html) continue;

      const $ = cheerio.load(html);
      const $infobox = $('table.infobox').first();
      if ($infobox.length === 0) continue;

      // Verify this infobox is for a video game
      const infoboxText = $infobox.text().toLowerCase();
      const looksLikeGame =
        infoboxText.includes('developer') ||
        infoboxText.includes('publisher') ||
        infoboxText.includes('platform');
      if (!looksLikeGame) continue;

      let devEntries: string[] = [];
      let pubEntries: string[] = [];
      let hasPlatformNotes = false;

      $infobox.find('tr').each((_, tr) => {
        const $th = $(tr).find('th').first();
        const $td = $(tr).find('td').first();
        if ($th.length === 0 || $td.length === 0) return;

        const label = $th.text().trim().toLowerCase();
        if (label.startsWith('developer')) {
          const parsed = extractInfoboxField($, $td);
          devEntries = parsed.values;
          if (parsed.platformTagged) hasPlatformNotes = true;
        } else if (label.startsWith('publisher')) {
          const parsed = extractInfoboxField($, $td);
          pubEntries = parsed.values;
          if (parsed.platformTagged) hasPlatformNotes = true;
        }
      });

      const resolvedTitle = data.parse?.title ?? candidate.title;
      const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(resolvedTitle.replace(/ /g, '_'))}`;

      const developers = resolvePlatformEntries(devEntries, platform) || null;
      const publishers = resolvePlatformEntries(pubEntries, platform) || null;

      if (developers || publishers) {
        return {
          developers,
          publishers,
          title: `${resolvedTitle} — Wikipedia`,
          url: pageUrl,
          hasPlatformNotes,
        };
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}

interface SteamScrapeResult {
  developers: string | null;
  publishers: string | null;
  title: string;
  url: string;
}

async function scrapeSteamStore(name: string): Promise<SteamScrapeResult | null> {
  try {
    const cleanQuery = name.replace(/[™®©]/g, '').trim();
    const searchUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
      cleanQuery
    )}&l=english&cc=US`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(7000),
    });
    if (!searchRes.ok) return null;

    const searchJson = (await searchRes.json()) as {
      items?: Array<{ id: number; name: string; type?: string }>;
    };
    const items = searchJson.items ?? [];
    if (items.length === 0) return null;

    const normTarget = normalizeTitle(cleanQuery);
    const sorted = [...items].sort((a, b) => {
      const na = normalizeTitle(a.name);
      const nb = normalizeTitle(b.name);
      const scoreA = na === normTarget ? 100 : na.includes(normTarget) ? 50 : 0;
      const scoreB = nb === normTarget ? 100 : nb.includes(normTarget) ? 50 : 0;
      return scoreB - scoreA;
    });

    const best = sorted[0];
    if (!best) return null;
    const normBest = normalizeTitle(best.name);
    if (!normBest.includes(normTarget) && !normTarget.includes(normBest)) {
      return null;
    }

    const detailsUrl = `https://store.steampowered.com/api/appdetails?appids=${best.id}&l=english`;
    const detailsRes = await fetch(detailsUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(7000),
    });

    let developers: string | null = null;
    let publishers: string | null = null;

    if (detailsRes.ok) {
      const detailsJson = (await detailsRes.json()) as Record<
        string,
        {
          success?: boolean;
          data?: {
            name?: string;
            developers?: string[];
            publishers?: string[];
          };
        }
      >;
      const appData = detailsJson[String(best.id)]?.data;
      if (appData) {
        if (appData.developers && appData.developers.length > 0) {
          developers = appData.developers.join(', ');
        }
        if (appData.publishers && appData.publishers.length > 0) {
          publishers = appData.publishers.join(', ');
        }
      }
    }

    // Fallback to direct HTML scraping on Steam storefront if appdetails omitted fields
    const storePageUrl = `https://store.steampowered.com/app/${best.id}/`;
    if (!developers || !publishers) {
      try {
        const htmlRes = await fetch(storePageUrl, {
          headers: {
            'User-Agent': USER_AGENT,
            Cookie: 'birthtime=568022401; lastagecheckage=1-January-1988; wants_mature_content=1',
          },
          signal: AbortSignal.timeout(7000),
        });
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          const $ = cheerio.load(html);
          if (!developers) {
            const devs = $('#developers_list a')
              .map((_, el) => $(el).text().trim())
              .get()
              .filter(Boolean);
            if (devs.length > 0) developers = Array.from(new Set(devs)).join(', ');
          }
          if (!publishers) {
            const pubs = $('.dev_row')
              .filter((_, el) => $(el).find('.subtitle').text().toLowerCase().includes('publisher'))
              .find('a')
              .map((_, el) => $(el).text().trim())
              .get()
              .filter(Boolean);
            if (pubs.length > 0) publishers = Array.from(new Set(pubs)).join(', ');
          }
        }
      } catch {
        // Ignore HTML fallback failure
      }
    }

    if (!developers && !publishers) return null;

    return {
      developers,
      publishers,
      title: `${best.name} on Steam`,
      url: storePageUrl,
    };
  } catch {
    return null;
  }
}

interface GroundedSearchResult {
  developers: string | null;
  publishers: string | null;
  confidence: 'high' | 'medium' | 'low';
  note: string;
  sources: ScrapeSource[];
}

async function resolveWithWebSearchGrounding(
  name: string,
  platform: string,
  store: string | undefined,
  wikiHint: WikiScrapeResult | null,
  steamHint: SteamScrapeResult | null
): Promise<GroundedSearchResult | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  const contextLines: string[] = [];
  if (wikiHint) {
    contextLines.push(
      `Wikipedia found: Developer(s)="${wikiHint.developers ?? 'unknown'}", Publisher(s)="${wikiHint.publishers ?? 'unknown'}".`
    );
  }
  if (steamHint) {
    contextLines.push(
      `Steam Store (PC) found: Developer(s)="${steamHint.developers ?? 'unknown'}", Publisher(s)="${steamHint.publishers ?? 'unknown'}".`
    );
  }

  const prompt = `Look up the exact video game "${name}" specifically for the platform "${platform || 'Unspecified'}"${
    store ? ` (Store: "${store}")` : ''
  }.
Verify the official Developer(s) and Publisher(s) for that specific platform release (for example, console ports or regional/physical releases sometimes have a different publisher or port developer than the PC version).
${contextLines.length > 0 ? `Initial scraped context:\n${contextLines.join('\n')}\n` : ''}
Respond ONLY with a valid JSON object (no markdown fences) with these exact keys:
{
  "developers": "comma-separated developer studio names, or null if unknown",
  "publishers": "comma-separated publisher names for the specified platform, or null if unknown",
  "confidence": "high" | "medium" | "low",
  "note": "one concise sentence explaining the verification and any platform-specific publisher note"
}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '').trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    let parsed: {
      developers?: string | null;
      publishers?: string | null;
      confidence?: string;
      note?: string;
    } = {};

    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        // Fallback below
      }
    }

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: ScrapeSource[] = [];
    const seenUrls = new Set<string>();

    for (const chunk of groundingChunks) {
      const uri = chunk.web?.uri;
      const title = chunk.web?.title;
      if (uri && !seenUrls.has(uri)) {
        seenUrls.add(uri);
        sources.push({
          provider: 'Web Search',
          title: title || uri,
          url: uri,
        });
      }
    }

    const cleanVal = (v: unknown): string | null => {
      if (typeof v !== 'string') return null;
      const trimmed = v.trim();
      if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'unknown') {
        return null;
      }
      return trimmed;
    };

    const confidence: 'high' | 'medium' | 'low' =
      parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
        ? parsed.confidence
        : sources.length > 0
          ? 'medium'
          : 'low';

    return {
      developers: cleanVal(parsed.developers),
      publishers: cleanVal(parsed.publishers),
      confidence,
      note:
        typeof parsed.note === 'string' && parsed.note.trim()
          ? parsed.note.trim()
          : 'Verified via live web search grounding.',
      sources: sources.slice(0, 5),
    };
  } catch (err) {
    console.error('Gemini grounded search error:', err);
    return null;
  }
}

interface WikidataScrapeResult {
  developers: string | null;
  publishers: string | null;
  title: string;
  url: string;
}

async function scrapeWikidata(
  name: string,
  platform: string,
  steamHint: SteamScrapeResult | null
): Promise<WikidataScrapeResult | null> {
  try {
    const cleanQuery = name.replace(/[™®©]/g, '').trim();
    const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
      cleanQuery
    )}&language=en&limit=8&format=json`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(7000),
    });
    if (!searchRes.ok) return null;

    const searchJson = (await searchRes.json()) as {
      search?: Array<{ id: string; label?: string; description?: string }>;
    };
    const candidates = searchJson.search ?? [];
    if (candidates.length === 0) return null;

    const normTarget = normalizeTitle(cleanQuery);
    const steamDevLower = (steamHint?.developers ?? '').toLowerCase();
    const platformAliases = getPlatformAliases(platform);

    const scored = candidates
      .map((item) => {
        const labelNorm = normalizeTitle(item.label ?? '');
        const desc = (item.description ?? '').toLowerCase();
        let score = 0;

        if (labelNorm === normTarget) score += 60;
        else if (labelNorm.includes(normTarget) || normTarget.includes(labelNorm)) score += 25;

        if (desc.includes('video game') || desc.includes('computer game') || desc.includes('expansion')) {
          score += 50;
        } else if (desc.includes('film') || desc.includes('song') || desc.includes('album') || desc.includes('book') || desc.includes('novel') || desc.includes('track')) {
          score -= 60;
        }

        if (steamDevLower && desc.includes(steamDevLower)) {
          score += 45;
        }
        if (platformAliases.some((a) => desc.includes(a))) {
          score += 20;
        }

        return { item, score };
      })
      .filter((entry) => entry.score >= 50)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) return null;

    const topIds = scored.slice(0, 3).map((s) => s.item.id);
    const entitiesUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${topIds.join(
      '|'
    )}&props=claims|labels|descriptions&languages=en&format=json`;

    const entRes = await fetch(entitiesUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(7000),
    });
    if (!entRes.ok) return null;

    const entJson = (await entRes.json()) as {
      entities?: Record<
        string,
        {
          id: string;
          labels?: { en?: { value?: string } };
          descriptions?: { en?: { value?: string } };
          claims?: Record<
            string,
            Array<{ mainsnak?: { datavalue?: { value?: { id?: string } } } }>
          >;
        }
      >;
    };

    const extractIds = (claims: Record<string, Array<{ mainsnak?: { datavalue?: { value?: { id?: string } } } }>> | undefined, prop: string) =>
      (claims?.[prop] ?? [])
        .map((c) => c.mainsnak?.datavalue?.value?.id)
        .filter((id): id is string => Boolean(id));

    let chosenEntity: {
      id: string;
      label: string;
      devIds: string[];
      pubIds: string[];
    } | null = null;

    for (const qid of topIds) {
      const entity = entJson.entities?.[qid];
      if (!entity) continue;
      const devIds = extractIds(entity.claims, 'P178');
      const pubIds = extractIds(entity.claims, 'P123');
      if (devIds.length > 0 || pubIds.length > 0) {
        chosenEntity = {
          id: qid,
          label: entity.labels?.en?.value ?? cleanQuery,
          devIds,
          pubIds,
        };
        break;
      }
    }

    if (!chosenEntity) return null;

    const allLabelIds = Array.from(new Set([...chosenEntity.devIds, ...chosenEntity.pubIds]));
    const labelMap = new Map<string, string>();
    if (allLabelIds.length > 0) {
      const labelsUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${allLabelIds.join(
        '|'
      )}&props=labels&languages=en&format=json`;
      const labelsRes = await fetch(labelsUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(7000),
      });
      if (labelsRes.ok) {
        const labelsJson = (await labelsRes.json()) as {
          entities?: Record<string, { labels?: { en?: { value?: string } } }>;
        };
        for (const id of allLabelIds) {
          const val = labelsJson.entities?.[id]?.labels?.en?.value;
          if (val) labelMap.set(id, val);
        }
      }
    }

    const developers =
      chosenEntity.devIds
        .map((id) => labelMap.get(id))
        .filter((v): v is string => Boolean(v))
        .join(', ') || null;
    const publishers =
      chosenEntity.pubIds
        .map((id) => labelMap.get(id))
        .filter((v): v is string => Boolean(v))
        .join(', ') || null;

    if (!developers && !publishers) return null;

    return {
      developers,
      publishers,
      title: `${chosenEntity.label} (${chosenEntity.id}) — Wikidata`,
      url: `https://www.wikidata.org/wiki/${chosenEntity.id}`,
    };
  } catch {
    return null;
  }
}

export async function enrichGameMetadata(req: EnrichGameRequest): Promise<EnrichGameResponse> {
  const name = (req.name ?? '').trim();
  const platform = (req.platform ?? '').trim();
  const store = req.store?.trim();

  if (!req.needDevelopers && !req.needPublishers) {
    return {
      developers: null,
      publishers: null,
      confidence: 'high',
      note: 'Skipped — Developer(s) and Publisher(s) are already populated.',
      sources: [],
    };
  }

  if (!name) {
    return {
      developers: null,
      publishers: null,
      confidence: 'low',
      note: 'Game name is required to perform lookup.',
      sources: [],
    };
  }

  const cacheKey = `${normalizeTitle(name)}::${normalizeTitle(platform)}::${req.needDevelopers ? 'D' : '-'}${req.needPublishers ? 'P' : '-'}::${req.deepSearch ? 'deep' : 'std'}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      developers: req.needDevelopers ? cached.data.developers : null,
      publishers: req.needPublishers ? cached.data.publishers : null,
      confidence: cached.data.confidence,
      note: cached.data.note,
      sources: cached.data.sources,
    };
  }

  const sources: ScrapeSource[] = [];
  const pcMode = isPcPlatform(platform, store);

  // Run Wikipedia & Steam scrapers concurrently
  const [wikiResult, steamResult] = await Promise.all([
    scrapeWikipedia(name, platform),
    pcMode || !platform ? scrapeSteamStore(name) : Promise.resolve(null),
  ]);

  if (wikiResult) {
    sources.push({
      provider: 'Wikipedia',
      title: wikiResult.title,
      url: wikiResult.url,
      developers: wikiResult.developers ?? undefined,
      publishers: wikiResult.publishers ?? undefined,
    });
  }

  if (steamResult) {
    sources.push({
      provider: 'Steam',
      title: steamResult.title,
      url: steamResult.url,
      developers: steamResult.developers ?? undefined,
      publishers: steamResult.publishers ?? undefined,
    });
  }

  // If Wikipedia and Steam disagree completely on developer on PC (e.g., same-name game), trust Steam on PC
  const wikiDisagreesWithSteam =
    Boolean(wikiResult?.developers && steamResult?.developers) &&
    normalizeTitle(wikiResult!.developers!) !== normalizeTitle(steamResult!.developers!) &&
    !normalizeTitle(wikiResult!.developers!).includes(normalizeTitle(steamResult!.developers!)) &&
    !normalizeTitle(steamResult!.developers!).includes(normalizeTitle(wikiResult!.developers!));

  let finalDevs =
    (wikiDisagreesWithSteam && pcMode ? steamResult?.developers : wikiResult?.developers) ||
    steamResult?.developers ||
    null;
  let finalPubs =
    (wikiDisagreesWithSteam && pcMode ? steamResult?.publishers : wikiResult?.publishers) ||
    steamResult?.publishers ||
    null;

  // Query Wikidata if either needed field is still missing or if Wikipedia & Steam disagreed
  let wikidataResult: WikidataScrapeResult | null = null;
  if ((req.needDevelopers && !finalDevs) || (req.needPublishers && !finalPubs) || wikiDisagreesWithSteam) {
    wikidataResult = await scrapeWikidata(name, platform, steamResult);
    if (wikidataResult) {
      sources.push({
        provider: 'Wikidata',
        title: wikidataResult.title,
        url: wikidataResult.url,
        developers: wikidataResult.developers ?? undefined,
        publishers: wikidataResult.publishers ?? undefined,
      });
      if (!finalDevs && wikidataResult.developers) {
        finalDevs = wikidataResult.developers;
      }
      if (!finalPubs && wikidataResult.publishers) {
        finalPubs = wikidataResult.publishers;
      }
    }
  }

  let confidence: 'high' | 'medium' | 'low' = 'medium';
  let note = '';

  const needsDisambiguation =
    Boolean(req.deepSearch) ||
    (req.needDevelopers && !finalDevs) ||
    (req.needPublishers && !finalPubs) ||
    (wikiResult?.hasPlatformNotes && Boolean(platform)) ||
    (!pcMode && Boolean(platform) && !wikiResult && !wikidataResult);

  if (needsDisambiguation) {
    const grounded = await resolveWithWebSearchGrounding(
      name,
      platform,
      store,
      wikiResult,
      steamResult
    );

    if (grounded) {
      if (grounded.developers && (!finalDevs || req.deepSearch || wikiResult?.hasPlatformNotes)) {
        finalDevs = grounded.developers;
      }
      if (grounded.publishers && (!finalPubs || req.deepSearch || wikiResult?.hasPlatformNotes || !pcMode)) {
        finalPubs = grounded.publishers;
      }
      confidence = grounded.confidence;
      note = grounded.note;
      for (const s of grounded.sources) {
        if (!sources.some((existing) => existing.url === s.url)) {
          sources.push(s);
        }
      }
    }
  }

  // Self-published Steam fallback: Steam omits Publisher(s) when self-published by the Developer
  if (!finalPubs && req.needPublishers && steamResult?.developers && pcMode) {
    finalPubs = steamResult.developers;
    confidence = 'medium';
    note = `Steam omitted a separate Publisher field for "${name}"; proposed Steam Developer (${steamResult.developers}) as self-publisher.`;
  }

  if (!note) {
    if (wikidataResult && (wikidataResult.developers || wikidataResult.publishers) && (!wikiResult || wikiDisagreesWithSteam)) {
      confidence = 'high';
      note = `Resolved from Wikidata${steamResult ? ' & Steam Store' : ''}${platform ? ` for ${platform}` : ''}.`;
    } else if (wikiResult && steamResult) {
      confidence = 'high';
      note = `Cross-verified from Wikipedia Infobox and Steam Store${platform ? ` for ${platform}` : ''}.`;
    } else if (wikiResult) {
      confidence = wikiResult.developers && wikiResult.publishers ? 'high' : 'medium';
      note = `Extracted from Wikipedia Infobox${platform ? ` matching ${platform}` : ''}.`;
    } else if (steamResult) {
      confidence = pcMode ? 'high' : 'medium';
      note = `Extracted from Steam Storefront metadata.`;
    } else if (wikidataResult) {
      confidence = 'medium';
      note = `Extracted from Wikidata entry.`;
    } else {
      confidence = 'low';
      note = `No verified developer or publisher match found for "${name}".`;
    }
  }

  const fullResult: EnrichGameResponse = {
    developers: finalDevs,
    publishers: finalPubs,
    confidence,
    note,
    sources,
  };

  cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: fullResult });

  return {
    developers: req.needDevelopers ? fullResult.developers : null,
    publishers: req.needPublishers ? fullResult.publishers : null,
    confidence: fullResult.confidence,
    note: fullResult.note,
    sources: fullResult.sources,
  };
}

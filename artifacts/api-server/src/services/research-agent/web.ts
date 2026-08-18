/**
 * Web Evidence Source — Wikipedia REST API (free, no API key required)
 *
 * Gathers live firmographic evidence for ANY company by querying the public
 * Wikipedia action API. Used by the Research Agent's Web Intelligence Agent
 * to seed the evidence pool so that even companies that do not yet exist in
 * the Knowledge Repository produce evidence-backed findings.
 *
 * Fallback: if Wikipedia is unreachable or returns no article, the caller
 * simply gets an empty list and the deterministic engine degrades gracefully.
 */

export interface WebEvidenceItem {
  category: string;
  factLabel: string;
  factValue: string;
  sourceName: string;
  sourceUrl: string | null;
  snippet: string;
  reliability: number;
}

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const UA = "ProjectOrion/1.0 (research-agent; testing)";
const TIMEOUT_MS = 8000;

async function fetchJson(url: string): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Strip MediaWiki markup from a wikitext value down to plain text. */
function cleanWiki(raw: string): string {
  let out = raw
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\{\{!\}\}/g, "|")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
  // Strip nested templates innermost-first until none remain.
  for (let guard = 0; guard < 8; guard++) {
    const stripped = out.replace(/\{\{[^{}]*\}\}/g, " ");
    if (stripped === out) break;
    out = stripped;
  }
  return out
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\{\{!\}\}/g, "|")
    .replace(/[|]\s*link\s*=\s*[^\s|]*/gi, "")
    .replace(
      /\b(?:increase|decrease|steady|nowrap|loss|profit|plainlist|unbulleted\s*list|bulletless|ubl|hlist|flatlist)\s*\|?\b/gi,
      " ",
    )
    .replace(/US\$[|\s]*/g, "US$ ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[|,:;]+/, "")
    .trim();
}

/** Extract the first "Infobox company" parameter table from wikitext. */
function parseInfobox(wikitext: string): Record<string, string> {
  const start = wikitext.indexOf("{{Infobox");
  if (start === -1) return {};
  let depth = 0;
  let i = start;
  let block = "";
  for (; i < wikitext.length; i++) {
    const ch = wikitext[i];
    if (ch === "{" && wikitext[i + 1] === "{") {
      depth++;
      i++;
      continue;
    }
    if (ch === "}" && wikitext[i + 1] === "}") {
      depth--;
      i++;
      if (depth === 0) break;
      continue;
    }
    block += ch;
  }
  const fields: Record<string, string> = {};
  for (const line of block.split("\n")) {
    const m = line.match(/^\s*\|\s*([A-Za-z_][\w -]*?)\s*=\s*(.+)$/);
    if (m) fields[m[1].trim().toLowerCase().replace(/\s+/g, "_")] = cleanWiki(m[2]);
  }
  return fields;
}

function toYear(value: string): string {
  const m = value.match(/\b(19|20)\d{2}\b/);
  return m ? m[0] : "";
}

/**
 * Query Wikipedia for firmographic evidence about `companyName`.
 * Returns a list of structured facts (founded, industry, HQ, employees,
 * revenue, CEO, description) attributed to Wikipedia.
 */
export async function gatherWebEvidence(companyName: string): Promise<WebEvidenceItem[]> {
  const q = companyName.trim();
  if (!q) return [];

  const search = await fetchJson(
    `${WIKI_API}?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=1&format=json&formatversion=2`,
  );
  const title: string | undefined = search?.query?.search?.[0]?.title;
  if (!title) return [];

  const titleEnc = encodeURIComponent(title);
  const [extract, wikitext] = await Promise.all([
    fetchJson(
      `${WIKI_API}?action=query&prop=extracts&exintro=1&explaintext=1&titles=${titleEnc}&format=json&formatversion=2`,
    ),
    fetchJson(`${WIKI_API}?action=parse&page=${titleEnc}&prop=wikitext&format=json&formatversion=2`),
  ]);

  const page = extract?.query?.pages?.[0];
  const intro: string = page?.extract ?? "";
  const raw = wikitext?.parse?.wikitext ?? "";
  const info = parseInfobox(raw);

  const sourceUrl = `https://en.wikipedia.org/wiki/${title.replace(/\s+/g, "_")}`;
  const items: WebEvidenceItem[] = [];

  const founded = info.founded ?? info.est ?? "";
  const foundedYear = founded ? toYear(founded) : "";
  if (foundedYear) {
    items.push({
      category: "expansion",
      factLabel: "Founded",
      factValue: foundedYear,
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: `${title} was founded in ${foundedYear}.`,
      reliability: 0.85,
    });
  }

  const industry = info.industry ?? info.type ?? "";
  if (industry && industry.toLowerCase() !== "private") {
    items.push({
      category: "technology_adoption",
      factLabel: "Industry",
      factValue: industry,
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: `${title} operates in the ${industry} space.`,
      reliability: 0.8,
    });
  }

  const hq = info.hq_location_city ?? info.hq_location ?? info.headquarters ?? "";
  if (hq) {
    items.push({
      category: "expansion",
      factLabel: "Headquarters",
      factValue: hq,
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: `${title} is headquartered in ${hq}.`,
      reliability: 0.8,
    });
  }

  const employees = info.num_employees ?? info.employees ?? "";
  if (employees) {
    items.push({
      category: "hiring",
      factLabel: "Employees",
      factValue: employees,
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: `${title} employs ${employees} people.`,
      reliability: 0.75,
    });
  }

  const revenue = info.revenue ?? "";
  if (revenue) {
    items.push({
      category: "annual_revenue",
      factLabel: "Revenue",
      factValue: revenue,
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: `${title} reported revenue of ${revenue}.`,
      reliability: 0.75,
    });
  }

  const ceo = info.key_people ?? info.ceo ?? info.chairman ?? "";
  if (ceo) {
    items.push({
      category: "leadership_move",
      factLabel: "Key People",
      factValue: ceo,
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: `${title}'s key leadership includes ${ceo}.`,
      reliability: 0.8,
    });
  }

  if (intro) {
    items.push({
      category: "expansion",
      factLabel: "Overview",
      factValue: intro.slice(0, 240) + (intro.length > 240 ? "…" : ""),
      sourceName: "Wikipedia",
      sourceUrl,
      snippet: intro.slice(0, 400),
      reliability: 0.7,
    });
  }

  return items;
}

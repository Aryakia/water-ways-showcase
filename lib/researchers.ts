import { localPath } from "@/lib/paths";
import atlasData from "@/lib/atlas";
import evidenceJson from "@/public/verified-water-sd-studies.json";
import curatedJson from "@/public/curated-researcher-profiles.json";

export type ResearcherLink = {
  label: string;
  url: string;
  kind: "institution" | "orcid" | "scholar" | "openalex" | "researchgate" | "linkedin" | "source" | "contact";
  authority: "authoritative" | "bibliographic" | "self-reported";
};

export type ResearcherStudy = {
  id: string;
  title: string;
  year: number;
  venue: string;
  method: string;
  sourceType: string;
  sourceUrl: string;
  paperUrl?: string;
  basin?: string;
  basinId?: string;
  studyArea?: string;
  methodFamily?: string;
  correctionUrl?: string;
};

export type ResearcherProfile = {
  slug: string;
  name: string;
  aliases: string[];
  status: "publication-evidence" | "supported-source" | "legacy-inventory";
  statusLabel: string;
  affiliation: string;
  location: string;
  role: string;
  bio: string;
  methods: string[];
  themes: string[];
  studiedSystems: string[];
  studies: ResearcherStudy[];
  links: ResearcherLink[];
  legacyId?: string;
  sourceNote: string;
};

type EvidenceAuthor = { name: string; profileUrl?: string };
type EvidenceStudy = {
  id: string;
  title: string;
  year: number;
  venue: string;
  sourceType: string;
  method: string;
  sourceUrl: string;
  paperUrl?: string;
  studyArea?: string;
  methodFamily?: string;
  correctionUrl?: string;
  authors: EvidenceAuthor[];
};

type EvidenceBasin = { id: string; name: string; studies: EvidenceStudy[] };
type EvidenceData = { basins: EvidenceBasin[]; nonSpatialStudies: EvidenceStudy[] };

const evidence = evidenceJson as EvidenceData;

const linkOverrides: Record<string, ResearcherLink[]> = {
  "christine|tang": [
    { label: "NM WRRI profile", url: "https://nmwrri.nmsu.edu/about-us/about-us.html", kind: "institution", authority: "authoritative" },
    { label: "ORCID", url: "https://orcid.org/0000-0002-5545-6721", kind: "orcid", authority: "authoritative" },
  ],
  "saeed|langarudi": [
    { label: "University of Bergen profile", url: "https://www4.uib.no/en/find-employees/saeed.langarudi", kind: "institution", authority: "authoritative" },
    { label: "ORCID", url: "https://orcid.org/0000-0002-7270-2701", kind: "orcid", authority: "authoritative" },
    { label: "Google Scholar", url: "https://scholar.google.com/citations?user=JQtsDSAAAAAJ", kind: "scholar", authority: "bibliographic" },
    { label: "ResearchGate", url: "https://www.researchgate.net/profile/Saeed-Langarudi", kind: "researchgate", authority: "self-reported" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/slangarudi", kind: "linkedin", authority: "self-reported" },
  ],
  "ashley|atkins": [
    { label: "West Big Data Hub biography", url: "https://www.westbigdatahub.org/worldwaterweek", kind: "institution", authority: "authoritative" },
    { label: "Transboundary aquifer paper", url: "https://www.mdpi.com/2073-4441/13/19/2685", kind: "source", authority: "bibliographic" },
  ],
};

export function researcherIdentityKey(name: string) {
  const tokens = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((token) => token.length > 1 && !["jr", "ii", "iii"].includes(token));
  return `${tokens[0] || ""}|${tokens[tokens.length - 1] || ""}`;
}

export type CuratedResearcher = {
  name: string; aliases: string[]; affiliation: string; location: string;
  role: string; bio: string; methods: string[]; themes: string[];
  profileUrl: string; orcid?: string; family: "direct-sd" | "adjacent";
};
const curatedProfiles = curatedJson.profiles as CuratedResearcher[];
export function getCuratedResearcher(name: string) {
  const key = researcherIdentityKey(name);
  return curatedProfiles.find((profile) => [profile.name, ...profile.aliases].some((alias) => researcherIdentityKey(alias) === key));
}

export function researcherSlug(name: string) {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const evidenceCanonicalNames = new Map<string,string>();
for (const study of [...evidence.basins.flatMap(b=>b.studies), ...evidence.nonSpatialStudies]) for (const author of study.authors) {
 const key=researcherIdentityKey(author.name);
 if (!evidenceCanonicalNames.has(key)) evidenceCanonicalNames.set(key, author.name);
}
export function researcherHref(name: string) {
 return localPath(`/researchers/${researcherSlug(getCuratedResearcher(name)?.name || evidenceCanonicalNames.get(researcherIdentityKey(name)) || name)}/`);
}

function scholarSearch(name: string): ResearcherLink {
  return {
    label: "Google Scholar search",
    url: `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${name}" "system dynamics" water`)}`,
    kind: "scholar",
    authority: "bibliographic",
  };
}

function uniqueLinks(links: ResearcherLink[]) {
  const priority = { authoritative: 3, bibliographic: 2, "self-reported": 1 };
  const unique = new Map<string, ResearcherLink>();
  for (const link of links) {
    const prior = unique.get(link.url);
    if (link.url && (!prior || priority[link.authority] > priority[prior.authority])) unique.set(link.url, link);
  }
  return Array.from(unique.values());
}

export function getResearcherProfiles(): ResearcherProfile[] {
  const legacyGroups = new Map<string, (typeof atlasData.researchers)[number][]>();
  atlasData.researchers.forEach((researcher) => {
    const key = researcherIdentityKey(researcher.name);
    legacyGroups.set(key, [...(legacyGroups.get(key) || []), researcher]);
  });
  const uniqueLegacy = new Map(Array.from(legacyGroups.entries()).filter(([, rows]) => rows.length === 1).map(([key, rows]) => [key, rows[0]]));

  const evidencePeople = new Map<string, { names: Set<string>; studies: ResearcherStudy[]; systems: Set<string>; profileUrls: Set<string> }>();
  const addStudy = (study: EvidenceStudy, basin?: string, basinId?: string) => study.authors.forEach((author) => {
    const key = researcherIdentityKey(author.name);
    const row = evidencePeople.get(key) || { names: new Set<string>(), studies: [], systems: new Set<string>(), profileUrls: new Set<string>() };
    row.names.add(author.name);
    if (!row.studies.some((item) => item.id === study.id)) row.studies.push({ id: study.id, title: study.title, year: study.year, venue: study.venue, method: study.method, sourceType: study.sourceType, sourceUrl: study.sourceUrl, paperUrl: study.paperUrl, basin, basinId, studyArea: study.studyArea, methodFamily: study.methodFamily, correctionUrl: study.correctionUrl });
    if (basin) row.systems.add(basin);
    if (author.profileUrl) row.profileUrls.add(author.profileUrl);
    evidencePeople.set(key, row);
  });
  evidence.basins.forEach((basin) => basin.studies.forEach((study) => addStudy(study, basin.name, basin.id)));
  evidence.nonSpatialStudies.forEach((study) => addStudy(study));

  const profiles: ResearcherProfile[] = [];
  const linkedLegacyIds = new Set<string>();

  evidencePeople.forEach((person, key) => {
    const legacy = uniqueLegacy.get(key);
    if (legacy) linkedLegacyIds.add(legacy.id);
    const curated = getCuratedResearcher(Array.from(person.names)[0]);
    const name = curated?.name || legacy?.name || Array.from(person.names)[0];
    const sourceLinks: ResearcherLink[] = Array.from(person.profileUrls).map((url) => ({ label: "Source profile", url, kind: "source", authority: "bibliographic" }));
    const legacyLinks: ResearcherLink[] = legacy ? [
      ...(legacy.openAlexUrl ? [{ label: "OpenAlex", url: legacy.openAlexUrl, kind: "openalex" as const, authority: "bibliographic" as const }] : []),
      ...(legacy.profileUrl ? [{ label: legacy.profileUrl.startsWith("mailto:") ? "Email" : "Preserved source profile", url: legacy.profileUrl, kind: legacy.profileUrl.startsWith("mailto:") ? "contact" as const : "source" as const, authority: "bibliographic" as const }] : []),
    ] : [];
    const curatedLinks: ResearcherLink[] = curated ? [{ label: "Institutional profile", url: curated.profileUrl, kind: "institution", authority: "authoritative" }, ...(curated.orcid ? [{ label: "ORCID", url: curated.orcid, kind: "orcid" as const, authority: "authoritative" as const }] : [])] : [];
    profiles.push({
      slug: researcherSlug(name),
      name,
      aliases: Array.from(new Set([...person.names, ...(curated?.aliases || []), ...(legacy ? [legacy.name] : [])])).filter((alias) => alias !== name),
      status: "publication-evidence",
      statusLabel: "Publication evidence",
      affiliation: curated?.affiliation || legacy?.affiliation || "Affiliation not yet verified",
      location: curated?.location || (legacy ? [legacy.city, legacy.country].filter(Boolean).join(", ") : ""),
      role: curated?.role || legacy?.role || "Water systems researcher",
      bio: curated?.bio || legacy?.bio || "This profile is generated from Water Ways publication evidence. Biographical details remain intentionally limited until an authoritative source is verified.",
      methods: Array.from(new Set([...(curated?.methods || []), ...(legacy?.methods || []), ...person.studies.map((study) => study.method)])),
      themes: Array.from(new Set([...(curated?.themes || []), ...(legacy?.waterThemes || [])])),
      studiedSystems: Array.from(new Set([...person.systems, ...(legacy?.studiedAquifers || [])])),
      studies: person.studies.sort((a, b) => b.year - a.year),
      links: uniqueLinks([...curatedLinks, ...(linkOverrides[key] || []), ...legacyLinks, ...sourceLinks, scholarSearch(name)]),
      legacyId: legacy?.id,
      sourceNote: curated ? "Institutional identity and publication evidence were reviewed on 2026-12-31. Affiliation does not establish study geography. Related hydrology records are distinguished from direct System Dynamics, and mapped locations are representative contextual points, not exact study boundaries; multi-region studies are not assigned fabricated pins." : legacy ? "Publication evidence is connected to the preserved Water Ways directory record by a unique normalized-name match." : "Publication evidence is verified; affiliation and identity links are still being enriched.",
    });
  });

  atlasData.researchers.filter((researcher) => !linkedLegacyIds.has(researcher.id)).forEach((researcher) => {
    const key = researcherIdentityKey(researcher.name);
    const status = researcher.category === "direct" || researcher.category === "community" ? "supported-source" : "legacy-inventory";
    profiles.push({
      slug: researcherSlug(researcher.name),
      name: researcher.name,
      aliases: [],
      status,
      statusLabel: status === "supported-source" ? "Supported source match" : "Legacy inventory",
      affiliation: researcher.affiliation || "Affiliation not reported",
      location: [researcher.city, researcher.country].filter(Boolean).join(", "),
      role: researcher.role,
      bio: researcher.bio || "This record is preserved from the earlier Water Ways researcher inventory.",
      methods: researcher.methods,
      themes: researcher.waterThemes,
      studiedSystems: researcher.studiedAquifers,
      studies: [],
      links: uniqueLinks([
        ...(linkOverrides[key] || []),
        ...(researcher.openAlexUrl ? [{ label: "OpenAlex", url: researcher.openAlexUrl, kind: "openalex" as const, authority: "bibliographic" as const }] : []),
        ...(researcher.profileUrl ? [{ label: researcher.profileUrl.startsWith("mailto:") ? "Email" : "Preserved source profile", url: researcher.profileUrl, kind: researcher.profileUrl.startsWith("mailto:") ? "contact" as const : "source" as const, authority: "bibliographic" as const }] : []),
        scholarSearch(researcher.name),
      ]),
      legacyId: researcher.id,
      sourceNote: "This record is preserved without claiming publication-level basin verification. It remains visible for curation and future evidence linking.",
    });
  });

  return profiles.sort((a, b) => a.name.localeCompare(b.name));
}

export function getResearcherProfile(slug: string) {
  return getResearcherProfiles().find((profile) => profile.slug === slug || profile.aliases.some((alias) => researcherSlug(alias) === slug));
}

import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const atlas = read("public/water-systems-atlas.json");
const evidence = read("public/verified-water-sd-studies.json");
const curated = read("public/curated-researcher-profiles.json");
function identityKey(name) { const tokens = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((token) => token.length > 1 && !["jr", "ii", "iii"].includes(token)); return `${tokens[0] || ""}|${tokens.at(-1) || ""}`; }
const slug = (name) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const researcherMap = new Map();
for (const researcher of atlas.researchers) { const key = identityKey(researcher.name); researcherMap.set(key, { id: `researcher:${researcher.id}`, name: researcher.name, evidenceStatus: researcher.category === "direct" || researcher.category === "community" ? "supported-source" : "legacy-inventory", affiliationId: researcher.affiliation ? `affiliation:${researcher.id}` : null, profileUrl: `/researchers/${slug(researcher.name)}` }); }
const studies = [], waterSystems = [], researcherStudy = [], studyWaterSystem = [], researcherMethod = [];
const methods = new Map();
const affiliations = atlas.researchers.filter((row) => row.affiliation).map((row) => ({ id: `affiliation:${row.id}`, name: row.affiliation, city: row.city, country: row.country, coordinateMeaning: "affiliation-location-not-research-geography" }));
const researcherAffiliation = atlas.researchers.filter((row) => row.affiliation).map((row) => ({ researcherId: `researcher:${row.id}`, affiliationId: `affiliation:${row.id}`, relationship: "recorded-affiliation" }));
for (const profile of curated.profiles) {
  const key = identityKey(profile.name);
  const prior = researcherMap.get(key);
  const researcherId = prior?.id || `researcher:curated-${slug(profile.name)}`;
  const affiliationId = `affiliation:curated-${slug(profile.name)}`;
  researcherMap.set(key, { ...prior, id: researcherId, name: profile.name, evidenceStatus: "publication-evidence", affiliationId, profileUrl: `/researchers/${slug(profile.name)}`, identitySourceUrl: profile.profileUrl, methodFamily: profile.family });
  affiliations.push({ id: affiliationId, name: profile.affiliation, location: profile.location, sourceUrl: profile.profileUrl, coordinateMeaning: "professional-context-not-research-geography" });
  researcherAffiliation.push({ researcherId, affiliationId, relationship: "curated-institutional-affiliation" });
}
function addStudy(study, system) {
  const studyId = `study:${study.id}`; studies.push({ id: studyId, title: study.title, year: study.year, venue: study.venue, sourceType: study.sourceType, sourceUrl: study.sourceUrl, paperUrl: study.paperUrl || null, evidenceText: study.evidence, evidenceStatus: "publication-evidence", ...(study.studyArea ? {studyArea: study.studyArea, geographyStatus: study.geographyStatus} : {}), ...(study.methodFamily ? {methodFamily: study.methodFamily} : {}), ...(study.correctionUrl ? {correctionUrl: study.correctionUrl} : {}) });
  const methodId = `method:${slug(study.method)}`; methods.set(methodId, { id: methodId, name: study.method });
  for (const author of study.authors) { const key = identityKey(author.name); if (!researcherMap.has(key)) researcherMap.set(key, { id: `researcher:evidence-${key.replace("|", "-")}`, name: author.name, evidenceStatus: "publication-evidence", affiliationId: null, profileUrl: `/researchers/${slug(author.name)}` }); const researcherId = researcherMap.get(key).id; researcherStudy.push({ researcherId, studyId, relationship: "author" }); researcherMethod.push({ researcherId, methodId, relationship: "uses-method", evidenceStudyId: studyId }); }
  if (system) studyWaterSystem.push({ studyId, waterSystemId: `water-system:${system.id}`, relationship: "studies", matchType: "source-named-system-with-representative-level-3-context", hydrobasinId: system.hydrobasinId, boundaryEdition: "HydroBASINS v1c level 3", evidenceText: study.evidence, evidenceUrl: study.paperUrl || study.sourceUrl, reviewStatus: "publication-evidence", reviewedAt: evidence.generatedAt, ...(system.geographySourceUrl ? {geographyEvidenceUrl: system.geographySourceUrl, coordinateMeaning: system.coordinateMeaning} : {}) });
}
for (const system of evidence.basins) { waterSystems.push({ id: `water-system:${system.id}`, name: system.name, systemType: system.systemType, countries: system.countries, latitude: system.latitude, longitude: system.longitude, hydrobasinId: system.hydrobasinId, boundaryEdition: "HydroBASINS v1c level 3", geographyNote: system.geographyNote, ...(system.geographySourceUrl ? {geographyEvidenceUrl: system.geographySourceUrl, coordinateMeaning: system.coordinateMeaning} : {}), ...(system.aquiferCode ? {aquiferCode: system.aquiferCode} : {}) }); for (const study of system.studies) addStudy(study, system); }
for (const study of evidence.nonSpatialStudies) addStudy(study, null);
const graph = { schemaVersion: "1.0", softwareVersion: "0.2.0", generatedAt: new Date().toISOString(), description: "A provenance-aware graph connecting researchers, publications, water systems, methods, and affiliations. Affiliation geography is kept separate from research geography.", nodes: { researchers: [...researcherMap.values()], studies, waterSystems, methods: [...methods.values()], affiliations }, edges: { researcherStudy, studyWaterSystem, researcherMethod: [...new Map(researcherMethod.map((edge) => [`${edge.researcherId}|${edge.methodId}|${edge.evidenceStudyId}`, edge])).values()], researcherAffiliation }, provenance: { evidenceCatalogue: "verified-water-sd-studies.json", preservedDirectory: "water-systems-atlas.json", curatedIdentityProfiles: "curated-researcher-profiles.json", basinBoundaryEdition: "HydroBASINS v1c level 3", aquiferBoundaryEdition: "IGRAC–UNESCO Transboundary Aquifers of the World 2025", caution: "A missing edge is a discovery gap, not evidence that a relationship or body of research does not exist." } };
fs.writeFileSync(path.join(root, "public/water-ways-knowledge-graph.json"), `${JSON.stringify(graph, null, 2)}\n`);
console.log(`Wrote graph: ${graph.nodes.researchers.length} researchers, ${studies.length} studies, ${waterSystems.length} water systems.`);

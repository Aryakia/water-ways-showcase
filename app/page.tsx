"use client";
import { localPath } from "@/lib/paths";
import { clusterMapPoints, coauthorsFor, identityKey, matchesResearcherYear, peopleIndex } from "@/lib/discovery";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BookOpen, Building2,
  CheckCircle2, Database, Download, ExternalLink, FileText, Info, Layers3,
  LibraryBig, Mail, Map as MapIcon, MapPinned, RotateCcw, Search, Sparkles,
  Share2, Users, Waves, ZoomIn, ZoomOut,
} from "lucide-react";

import atlasData from "@/lib/atlas";
import evidenceJson from "@/public/verified-water-sd-studies.json";
import worldData from "@/public/world-countries.json";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getCuratedResearcher, researcherHref } from "@/lib/researchers";

type LegacyResearcher = (typeof atlasData.researchers)[number];
type Geometry = { type: string; coordinates: unknown };
type GeoFeature = { id?: string | number; properties: Record<string, string | number | null>; geometry: Geometry | null };
type StudyAuthor = { name: string; profileUrl?: string; asPublished?: string };
type Study = { id: string; title: string; year: number; venue: string; sourceType: string; method: string; evidence: string; sourceUrl: string; paperUrl?: string; studyArea?: string; methodFamily?: string; correctionUrl?: string; authors: StudyAuthor[] };
type BasinStudy = { id: string; name: string; systemType: string; countries: string[]; latitude: number; longitude: number; hydrobasinId: string; geographyNote: string; geographySourceUrl?: string; coordinateMeaning?: string; aquiferCode?: string; studies: Study[] };
type EvidenceData = { generatedAt: string; coverage: { proceedings: string; journal: string; rule: string; limitations: string }; basins: BasinStudy[]; nonSpatialStudies: Study[] };
type LayerState = { countries: boolean; basins: boolean; aquifers: boolean; studyMarkers: boolean; affiliations: boolean };
type SourceFilter = "all" | "journal" | "proceedings";
type MethodFilter = "all" | "quantitative" | "participatory" | "systems" | "adjacent";
type ActiveView = "map" | "studies" | "researchers" | "legacy";

const evidence = evidenceJson as EvidenceData;
const catalogueStudies = [...evidence.basins.flatMap(b=>b.studies),...evidence.nonSpatialStudies];
const cataloguePeople=peopleIndex(catalogueStudies);
const catalogueYears=Array.from(new Set(catalogueStudies.map(s=>s.year))).sort((a,b)=>a-b);
const minYear=catalogueYears[0],maxYear=catalogueYears[catalogueYears.length-1];
const MAP_WIDTH = 1100;
const MAP_HEIGHT = 560;
const MAX_ZOOM = 24;

function project(longitude: number, latitude: number) {
  return { x: ((longitude + 180) / 360) * MAP_WIDTH, y: ((90 - latitude) / 180) * MAP_HEIGHT };
}

function geometryPath(geometry: Geometry | null) {
  if (!geometry) return "";
  const polygonPath = (polygon: number[][][]) => polygon.map((ring) => ring.map(([longitude, latitude], index) => {
    const point = project(longitude, latitude);
    return `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }).join(" ") + " Z").join(" ");
  if (geometry.type === "Polygon") return polygonPath(geometry.coordinates as number[][][]);
  if (geometry.type === "MultiPolygon") return (geometry.coordinates as number[][][][]).map(polygonPath).join(" ");
  return "";
}

function Initials({ name }: { name: string }) {
  return <span aria-hidden="true">{name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("")}</span>;
}

function scholarUrl(author: StudyAuthor, study?: Study) {
  return `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${author.name}" "${study?.title || "system dynamics water"}"`)}`;
}

const researcherIdentityKey=identityKey;

function sourceLabel(study: Study) {
  return study.sourceType === "peer-reviewed journal" ? "Peer reviewed" : "Conference record";
}

function studyMatchesSource(study: Study, filter: SourceFilter) {
  return filter === "all" || (filter === "journal" ? study.sourceType === "peer-reviewed journal" : study.sourceType === "conference record");
}

function studyMatchesMethod(study: Study, filter: MethodFilter) {
  if (study.methodFamily) return filter === "all" || (filter === "quantitative" && (study.methodFamily === "direct-sd" || /quantitative system dynamics/i.test(study.method))) || (filter === "participatory" && study.methodFamily === "participatory") || (filter === "systems" && study.methodFamily === "coupled-systems") || (filter === "adjacent" && study.methodFamily === "adjacent");
  if (filter === "adjacent") return false;
  return filter === "all" || (filter === "quantitative" ? /quantitative|machine learning|exploratory modeling/i.test(study.method) : filter === "participatory" ? /participatory/i.test(study.method) : /systems thinking|systemic|archetype|complexity/i.test(study.method));
}

function hydrobasinSelection(id: string, linkedBasins: BasinStudy[]) {
  if (linkedBasins.length === 1) return linkedBasins[0];
  const studies = Array.from(new Map(linkedBasins.flatMap((basin) => basin.studies).map((study) => [study.id, study])).values());
  const countries = Array.from(new Set(linkedBasins.flatMap((basin) => basin.countries)));
  const names = linkedBasins.map((basin) => basin.name);
  return {
    id: `hydrobasin-${id}`,
    name: `HydroBASINS level-3 unit ${id}`,
    systemType: `${linkedBasins.length} linked water systems`,
    countries,
    latitude: linkedBasins.reduce((sum, basin) => sum + basin.latitude, 0) / linkedBasins.length,
    longitude: linkedBasins.reduce((sum, basin) => sum + basin.longitude, 0) / linkedBasins.length,
    hydrobasinId: id,
    geographyNote: `This level-3 context contains representative study points for ${names.join("; ")}. The source-named water systems remain separate records, and the HydroBASINS polygon is not presented as their complete delineation.`,
    studies,
  } satisfies BasinStudy;
}

function categoryLabel(category: LegacyResearcher["category"]) {
  if (category === "community") return "Water SIG profile";
  if (category === "direct") return "Direct SD source tag";
  return "Participatory modeling";
}

function LayerToggle({ checked, title, note, onCheckedChange }: { checked: boolean; title: string; note: string; onCheckedChange: (checked: boolean) => void }) {
  return <label className="layer-toggle"><span><strong>{title}</strong><small>{note}</small></span><Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={`Toggle ${title}`} /></label>;
}

function AuthorLinks({ authors }: { authors: StudyAuthor[] }) {
  return <div className="author-links">{authors.map((author) => <a key={author.name} href={researcherHref(author.name)} target="_blank" rel="noreferrer" title={`Open Water Ways profile for ${author.name}`}><span>{author.name}</span><ExternalLink /></a>)}</div>;
}

function StudyCard({ study, basinName, compact = false }: { study: Study; basinName?: string; compact?: boolean }) {
  return <article className={`study-card ${compact ? "compact" : ""}`}>
    <div className="study-card-top"><div><Badge className={study.sourceType === "peer-reviewed journal" ? "evidence-peer" : "evidence-proceedings"}>{sourceLabel(study)}</Badge><span>{study.year}</span></div><a className="source-jump" href={study.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Open source for ${study.title}`}><ArrowUpRight /></a></div>
    <h3>{study.title}</h3>{basinName ? <p className="study-basin-name"><MapPinned />{basinName}</p> : study.studyArea ? <p className="study-basin-name"><MapPinned />{study.studyArea} · map link not assigned</p> : null}
    <div className="study-meta">{study.methodFamily === "adjacent" ? <Badge variant="outline">Related hydrology · not SD</Badge> : null}<span>{study.method}</span><span>{study.venue}</span></div><AuthorLinks authors={study.authors} />
    {!compact ? <div className="study-evidence"><CheckCircle2 /><span>{study.evidence}</span>{study.paperUrl ? <a href={study.paperUrl} target="_blank" rel="noreferrer">Open paper <ArrowUpRight /></a> : null}{study.correctionUrl ? <a href={study.correctionUrl} target="_blank" rel="noreferrer">Published correction <ArrowUpRight /></a> : null}</div> : null}
  </article>;
}

function BasinSheet({ basin, onOpenChange }: { basin: BasinStudy | null; onOpenChange: (open: boolean) => void }) {
  const researcherCount = basin ? peopleIndex(basin.studies).length : 0;
  const uniquePeople = basin ? Array.from(new Map(basin.studies.flatMap((study) => study.authors.map((author) => [identityKey(author.name), { author, study }]))).values()) : [];
  return <Sheet open={Boolean(basin)} onOpenChange={onOpenChange}><SheetContent className="basin-sheet sm:max-w-[590px]">{basin ? <>
    <SheetHeader className="basin-sheet-header"><div className="basin-icon"><Waves /></div><div><p className="eyebrow">Verified research geography</p><SheetTitle className="mt-2 text-3xl leading-tight">{basin.name}</SheetTitle><SheetDescription className="mt-2">{basin.systemType} · {basin.countries.join(" · ")}</SheetDescription></div></SheetHeader>
    <div className="basin-summary"><div><strong>{basin.studies.length}</strong><span>{basin.studies.length === 1 ? "study" : "studies"}</span></div><div><strong>{researcherCount}</strong><span>researcher{researcherCount === 1 ? "" : "s"}</span></div><div><strong>{basin.studies.filter((study) => study.sourceType === "peer-reviewed journal").length}</strong><span>peer reviewed</span></div></div>
    <div className="basin-sheet-scroll"><section className="basin-researchers"><p className="eyebrow">Researchers studying this water system</p><div className="basin-author-cloud">{uniquePeople.map(({ author }) => <a key={author.name} href={researcherHref(author.name)} target="_blank" rel="noreferrer"><span className="initial-pill"><Initials name={author.name} /></span>{author.name}<ExternalLink /></a>)}</div></section>
      <section><p className="eyebrow">Evidence records</p><div className="sheet-study-stack">{basin.studies.map((study) => <StudyCard key={study.id} study={study} basinName={study.studyArea || basin.name} compact />)}</div></section><p className="basin-caution"><Info />{basin.geographyNote}</p>{basin.geographySourceUrl ? <a className="geography-source-link" target="_blank" rel="noreferrer" href={basin.geographySourceUrl}>Representative location source <ExternalLink /></a> : null}{basin.aquiferCode ? <p className="muted-copy">IGRAC aquifer context: {basin.aquiferCode} (2025)</p> : null}</div>
  </> : null}</SheetContent></Sheet>;
}

function LegacyResearcherSheet({ researcher, onOpenChange }: { researcher: LegacyResearcher | null; onOpenChange: (open: boolean) => void }) {
  return <Sheet open={Boolean(researcher)} onOpenChange={onOpenChange}><SheetContent className="profile-sheet sm:max-w-[500px]">{researcher ? <>
    <SheetHeader className="profile-sheet-header"><div className={`profile-avatar ${researcher.category}`}><Initials name={researcher.name} /></div><div><Badge className={`badge-${researcher.category}`}>{researcher.featured ? <Sparkles /> : null}{categoryLabel(researcher.category)}</Badge><SheetTitle className="mt-3 text-2xl leading-tight">{researcher.name}</SheetTitle><SheetDescription className="mt-2"><strong className="profile-role">{researcher.role}</strong></SheetDescription></div></SheetHeader>
    <div className="profile-scroll">{researcher.bio ? <section className="profile-section profile-bio"><p className="eyebrow">Profile</p><p>{researcher.bio}</p></section> : null}<section className="profile-section geography-section"><p className="eyebrow">Source-named studied water systems</p>{researcher.studiedAquifers.length ? <div className="study-system-list">{researcher.studiedAquifers.map((system) => <span key={system}><MapPinned />{system}</span>)}</div> : <p className="muted-copy">No basin or aquifer has been assigned from the preserved source.</p>}<p className="geography-status">{researcher.geographyStatus}</p></section><section className="profile-section affiliation-section"><p className="eyebrow">Recorded affiliation — not research geography</p><div className="affiliation-row"><Building2 /><p>{researcher.affiliation || "Affiliation not reported"}<br /><span>{[researcher.city, researcher.country].filter(Boolean).join(", ")}</span></p></div></section><section className="profile-section"><p className="eyebrow">Methods</p><div className="tag-cloud">{researcher.methods.map((method) => <Badge key={method} variant="outline">{method}</Badge>)}</div></section></div>
    <div className="profile-footer"><Button asChild variant="outline"><a href={researcher.profileUrl} target={researcher.profileUrl.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer">{researcher.profileUrl.startsWith("mailto:") ? <Mail /> : null}{researcher.profileUrl.startsWith("mailto:") ? "Contact" : "Source profile"}{!researcher.profileUrl.startsWith("mailto:") ? <ArrowUpRight /> : null}</a></Button><Button asChild><a href={researcherHref(researcher.name)} target="_blank" rel="noreferrer">Water Ways profile <ArrowUpRight /></a></Button></div>
  </> : null}</SheetContent></Sheet>;
}

function EvidenceMap({ basins: studyBasins, layers, legacyResearchers, selectedId, onSelectBasin }: { basins: BasinStudy[]; layers: LayerState; legacyResearchers: LegacyResearcher[]; selectedId?: string; onSelectBasin: (basin: BasinStudy) => void }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hydroBasins, setHydroBasins] = useState<GeoFeature[]>([]);
  const [aquifers, setAquifers] = useState<GeoFeature[]>([]);
  const [layerError, setLayerError] = useState("");
  const [clusterItems,setClusterItems]=useState<BasinStudy[]>([]);
  const [markerScale,setMarkerScale]=useState(1.4);
  const svgRef=useRef<SVGSVGElement>(null);
  useEffect(()=>{const svg=svgRef.current;if(!svg)return;const update=()=>{const r=svg.getBoundingClientRect();if(r.width&&r.height)setMarkerScale(Math.min(3.8,Math.max(1.1,MAP_WIDTH/r.width,MAP_HEIGHT/r.height)));};update();if(typeof ResizeObserver==="undefined"){window.addEventListener("resize",update);return()=>window.removeEventListener("resize",update);}const observer=new ResizeObserver(update);observer.observe(svg);return()=>observer.disconnect();},[]);
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  async function importHydroBasins(file: File | undefined) {
    if (!file) return;
    setLayerError("");
    try {
      if (file.size > 20*1024*1024) throw new Error("file too large");
      const input = JSON.parse(await file.text());
      if (input.type !== "FeatureCollection" || !Array.isArray(input.features) || !input.features.length || input.features.length > 2000) throw new Error("invalid feature collection");
      const ids = new Set<string>(); let vertices=0;
      function validRing(ring: unknown) {return Array.isArray(ring)&&ring.length>=4&&ring.every(point=>{vertices++;return Array.isArray(point)&&point.length>=2&&point.length<=3&&Number.isFinite(point[0])&&Number.isFinite(point[1])&&Math.abs(point[0])<=180&&Math.abs(point[1])<=90&&vertices<=500000;});}
      function validPolygon(poly: unknown){return Array.isArray(poly)&&poly.length>0&&poly.every(validRing);}
      const valid=input.features.every((f:GeoFeature)=>{const id=String(f.properties?.HYBAS_ID??"");const g=f.geometry;if(!/^\d{10}$/.test(id)||ids.has(id)||!g)return false;ids.add(id);return g.type==="Polygon"?validPolygon(g.coordinates):g.type==="MultiPolygon"&&Array.isArray(g.coordinates)&&g.coordinates.length>0&&g.coordinates.every(validPolygon);});
      if(!valid)throw new Error("invalid geometry");
      setHydroBasins(input.features);
    } catch {setLayerError("Could not load the local HydroBASINS GeoJSON. Use a lawfully obtained valid level-3 FeatureCollection (WGS84, max 20 MB). No data was uploaded.");}
  }
  useEffect(() => { if (!layers.aquifers || aquifers.length) return; let cancelled = false; fetch(localPath("/transboundary-aquifers-2025.geojson")).then((response) => { if (!response.ok) throw new Error(); return response.json(); }).then((data) => { if (!cancelled) setAquifers(data.features); }).catch(() => { if (!cancelled) setLayerError("The aquifer layer could not be loaded."); }); return () => { cancelled = true; }; }, [aquifers.length, layers.aquifers]);

  const visibleMarkerSignature=studyBasins.map(b=>b.id).join("|");
  useEffect(()=>{setZoom(1);setPan({x:0,y:0});setClusterItems([]);},[visibleMarkerSignature]);
  useEffect(() => { if (!selectedId) return; const selected = studyBasins.find((b) => b.id === selectedId); if (!selected) return; const point = project(selected.longitude, selected.latitude); const scale = 3; setZoom(scale); setPan({ x: (MAP_WIDTH / 2 - point.x) * scale, y: (MAP_HEIGHT / 2 - point.y) * scale }); }, [selectedId, studyBasins]);

  const studyBasinsByHydroId = useMemo(() => { const map = new Map<string, BasinStudy[]>(); studyBasins.forEach((basin) => map.set(basin.hydrobasinId, [...(map.get(basin.hydrobasinId) || []), basin])); return map; }, [studyBasins]);
  const linkedAquifers = useMemo(() => new Set(studyBasins.map(b=>b.aquiferCode).filter(Boolean)), [studyBasins]);
  const countryShapes = useMemo(() => (worldData.features as GeoFeature[]).map((feature, index) => ({ key: `country-${String(feature.id ?? "unknown")}-${index}`, name: String(feature.properties.name), path: geometryPath(feature.geometry) })), []);
  const hydroBasinShapes = useMemo(() => hydroBasins.map((feature, index) => ({ key: `hydro-${String(feature.properties.HYBAS_ID ?? "unknown")}-${index}`, id: String(feature.properties.HYBAS_ID ?? index), path: geometryPath(feature.geometry) })), [hydroBasins]);
  const aquiferShapes = useMemo(() => aquifers.map((feature, index) => ({ key: `aquifer-${String(feature.properties.code ?? "unknown")}-${index}`, code: String(feature.properties.code ?? index), name: String(feature.properties.name_eng || feature.properties.name || feature.properties.code || index), path: geometryPath(feature.geometry) })), [aquifers]);
  const countryLayer = useMemo(() => countryShapes.map((feature) => <path key={feature.key} d={feature.path} className="country-shape"><title>{feature.name}</title></path>), [countryShapes]);
  const hydroBasinLayer = useMemo(() => hydroBasinShapes.map((feature) => {
    const linked = studyBasinsByHydroId.get(feature.id) || [];
    const label = linked.length ? `${linked.map((basin) => basin.name).join(" · ")} — ${linked.length} linked water system${linked.length === 1 ? "" : "s"}; open evidence` : `HydroBASINS level 3 · ${feature.id}`;
    const select = () => { if (linked.length) onSelectBasin(hydrobasinSelection(feature.id, linked)); };
    return <path key={feature.key} d={feature.path} className={`basin-shape ${linked.length ? "basin-studied" : ""}`} role={linked.length ? "button" : undefined} tabIndex={linked.length ? 0 : undefined} aria-label={linked.length ? label : undefined} onClick={select} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(); } }}><title>{label}</title></path>;
  }), [hydroBasinShapes, onSelectBasin, studyBasinsByHydroId]);
  const aquiferLayer = useMemo(() => aquiferShapes.map((feature) => {
    const linked = linkedAquifers.has(feature.code);
    return <path key={feature.key} d={feature.path} className={`aquifer-shape ${linked ? "aquifer-linked" : ""}`}><title>{feature.name}{linked ? " · linked by publication evidence" : ""}</title></path>;
  }), [aquiferShapes, linkedAquifers]);
  const markerClusters=useMemo(()=>clusterMapPoints(studyBasins.map(b=>({...project(b.longitude,b.latitude),id:b.id,basin:b})),18*markerScale/zoom),[studyBasins,zoom,markerScale]);
  const reset = () => { setZoom(1); setPan({ x: 0, y: 0 }); setClusterItems([]); };
  function openCluster(group:typeof markerClusters[number]){
    const scale=Math.min(MAX_ZOOM,Math.max(3,zoom*2));
    setZoom(scale);setPan({x:(MAP_WIDTH/2-group.x)*scale,y:(MAP_HEIGHT/2-group.y)*scale});
    setClusterItems(group.points.map(p=>p.basin));
  }
  const changeZoom = (direction: "in" | "out") => setZoom((value) => direction === "in" ? Math.min(MAX_ZOOM, value * 1.5) : Math.max(1, value / 1.5));

  return <div className="map-shell evidence-map-shell"><div className="map-grid" aria-hidden="true" /><div className="water-depth depth-one" aria-hidden="true" /><div className="water-depth depth-two" aria-hidden="true" />
    <div className="map-controls"><Button variant="outline" size="icon-sm" aria-label="Zoom in" onClick={() => changeZoom("in")}><ZoomIn /></Button><span className="zoom-readout">{zoom.toFixed(1)}×</span><Button variant="outline" size="icon-sm" aria-label="Zoom out" onClick={() => changeZoom("out")}><ZoomOut /></Button><Button variant="outline" size="icon-sm" aria-label="Reset map" onClick={reset}><RotateCcw /></Button></div>
    <svg ref={svgRef} className="world-map" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="group" aria-label={`Verified basin study map with ${studyBasins.length} visible water systems`} tabIndex={0}
      onWheel={(event) => { event.preventDefault(); changeZoom(event.deltaY < 0 ? "in" : "out"); }} onDoubleClick={() => changeZoom("in")}
      onKeyDown={(event) => { const step = event.shiftKey ? 120 : 45; if (event.key === "ArrowLeft") setPan((value) => ({ ...value, x: value.x + step })); if (event.key === "ArrowRight") setPan((value) => ({ ...value, x: value.x - step })); if (event.key === "ArrowUp") setPan((value) => ({ ...value, y: value.y + step })); if (event.key === "ArrowDown") setPan((value) => ({ ...value, y: value.y - step })); }}
      onPointerDown={(event) => { if (event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }; event.currentTarget.classList.add("is-dragging"); }}
      onPointerMove={(event) => { if (!drag.current) return; const rect = event.currentTarget.getBoundingClientRect(); setPan({ x: drag.current.panX + (event.clientX - drag.current.x) * (MAP_WIDTH / rect.width), y: drag.current.panY + (event.clientY - drag.current.y) * (MAP_HEIGHT / rect.height) }); }}
      onPointerUp={(event) => { drag.current = null; event.currentTarget.classList.remove("is-dragging"); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }} onPointerCancel={() => { drag.current = null; }}>
      <g transform={`translate(${MAP_WIDTH / 2 + pan.x} ${MAP_HEIGHT / 2 + pan.y}) scale(${zoom}) translate(${-MAP_WIDTH / 2} ${-MAP_HEIGHT / 2})`}>
        {layers.countries ? countryLayer : null}
        {layers.basins ? hydroBasinLayer : null}
        {layers.aquifers ? aquiferLayer : null}
        {layers.affiliations ? legacyResearchers.map((researcher) => { const point = project(researcher.longitude, researcher.latitude); return <circle key={researcher.id} cx={point.x} cy={point.y} r={3.2 / zoom} className={`marker-${researcher.category} legacy-affiliation-dot`} style={{ strokeWidth: 1 / zoom }}><title>{researcher.name} · affiliation location only</title></circle>; }) : null}
        {layers.studyMarkers ? markerClusters.map((group) => { if(group.points.length>1){const n=group.points.length;const label=`Open cluster of ${n} study systems`;return <g key={group.points.map(p=>p.id).join("|")} className="basin-marker map-cluster" data-system-ids={group.points.map(p=>p.id).join(",")} transform={`translate(${group.x} ${group.y})`} onPointerDown={e=>e.stopPropagation()} onClick={()=>openCluster(group)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openCluster(group);}}} role="button" tabIndex={0} aria-label={label}><circle r={16*markerScale/zoom} className="cluster-halo"/><circle r={11*markerScale/zoom} className="cluster-core"/><text transform={`scale(${markerScale/zoom})`} y="3.5" textAnchor="middle">{n}</text><title>{label}: {group.points.map(p=>p.basin.name).join(", ")}</title></g>;} const basin=group.points[0].basin; const point=group.points[0]; const researchers = peopleIndex(basin.studies).length; return <g key={basin.id} data-system-ids={basin.id} className={`basin-marker ${selectedId === basin.id ? "selected" : ""}`} transform={`translate(${point.x} ${point.y})`} onPointerDown={(event) => event.stopPropagation()} onClick={() => {setClusterItems([]);onSelectBasin(basin);}} onKeyDown={(event) => { if(event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onSelectBasin(basin); } }} role="button" tabIndex={0} aria-label={`Open ${basin.name}: ${basin.studies.length} ${basin.studies.length === 1 ? "study" : "studies"} and ${researchers} researcher${researchers === 1 ? "" : "s"}`}><circle r={13*markerScale / zoom} className="basin-marker-halo" style={{ strokeWidth: 1 / zoom }} /><circle r={8.5*markerScale / zoom} className="basin-marker-core" style={{ strokeWidth: 2 / zoom }} /><text transform={`scale(${markerScale / zoom})`} y="3.4" textAnchor="middle">{basin.studies.length}</text><title>{`${basin.name} · ${basin.studies.length} ${basin.studies.length === 1 ? "study" : "studies"} · ${researchers} researcher${researchers === 1 ? "" : "s"}`}</title></g>; }) : null}
      </g>
    </svg>
    <div className="pan-controls"><Button variant="outline" size="icon-sm" aria-label="Pan west" onClick={() => setPan((value) => ({ ...value, x: value.x + 70 }))}><ArrowLeft /></Button><Button variant="outline" size="icon-sm" aria-label="Pan north" onClick={() => setPan((value) => ({ ...value, y: value.y + 55 }))}><ArrowUp /></Button><Button variant="outline" size="icon-sm" aria-label="Pan south" onClick={() => setPan((value) => ({ ...value, y: value.y - 55 }))}><ArrowDown /></Button><Button variant="outline" size="icon-sm" aria-label="Pan east" onClick={() => setPan((value) => ({ ...value, x: value.x - 70 }))}><ArrowRight /></Button></div>
    {layerError ? <div className="layer-error"><Info />{layerError}</div> : null}{layers.basins ? <div className="local-boundary-control"><label>Optional local HydroBASINS file (lawfully obtained)<input aria-label="Import local HydroBASINS GeoJSON" type="file" accept=".json,.geojson,application/json" onChange={event=>void importHydroBasins(event.target.files?.[0])}/></label>{hydroBasins.length ? <button type="button" onClick={()=>setHydroBasins([])}>Clear local boundaries</button> : <span>Study markers remain available without imported boundaries. No upload or storage.</span>}</div> : null}
    {clusterItems.length ? <aside className="cluster-picker" aria-label="Cluster study systems"><div><strong>{clusterItems.length} study systems in this group</strong><button type="button" aria-label="Close cluster list" onClick={()=>setClusterItems([])}>×</button></div>{clusterItems.filter(b=>studyBasins.some(x=>x.id===b.id)).map(b=><button key={b.id} onClick={()=>{setClusterItems([]);const current=studyBasins.find(x=>x.id===b.id);if(current)onSelectBasin(current);}}>{b.name}<span>{studyBasins.find(x=>x.id===b.id)?.studies.length} studies</span></button>)}</aside>:null}
    <div className="map-legend"><span><i className="legend-study" /> Single marker: study count</span><span><i className="legend-cluster" /> Cluster: water systems</span>{layers.basins ? <span><i className="legend-basin active" /> Locally imported level-3 context</span> : null}{layers.aquifers ? <span><i className="legend-aquifer" /> Transboundary aquifer · 2025</span> : null}{layers.affiliations ? <span><i className="legend-dot direct" /> Optional affiliation location</span> : null}</div>
    <div className="map-help">Select a marker or cluster · scroll to zoom · drag to pan</div>
  </div>;
}

function BasinIndex({ basins, selectedId, onSelect }: { basins: BasinStudy[]; selectedId?: string; onSelect: (basin: BasinStudy) => void }) {
  return <div className="basin-index"><div className="basin-index-heading"><span>Verified water systems</span><b>{basins.length}</b></div>{basins.length ? basins.map((basin) => { const researchers = peopleIndex(basin.studies).length; return <button key={basin.id} className={selectedId === basin.id ? "active" : ""} onClick={() => onSelect(basin)}><span className="basin-list-icon"><Waves /></span><span><strong>{basin.name}</strong><small>{basin.studies.length} stud{basin.studies.length === 1 ? "y" : "ies"} · {researchers} researcher{researchers === 1 ? "" : "s"}</small></span><ArrowUpRight /></button>; }) : <p className="basin-index-empty">No verified water systems match these filters.</p>}</div>;
}

function PreservedInventorySummary({ researchers, linkedIds, onSelect }: { researchers: LegacyResearcher[]; linkedIds: Set<string>; onSelect: (researcher: LegacyResearcher) => void }) {
  const additional = researchers.filter((researcher) => !linkedIds.has(researcher.id));
  return <section className="preserved-inventory-section"><div className="inventory-section-head"><div><p className="eyebrow">Preserved researcher inventory</p><h2>{additional.length} additional profiles</h2><p>These records remain available alongside the publication-linked catalogue. Affiliation is shown as professional context, not study geography.</p></div><Badge variant="outline">{linkedIds.size} linked above</Badge></div>
    {additional.length ? <div className="preserved-summary-grid">{additional.map((researcher) => <article key={researcher.id} className={`preserved-summary-card ${researcher.featured ? "featured" : ""}`}><div className="preserved-summary-head"><span className={`profile-avatar small ${researcher.category}`}><Initials name={researcher.name} /></span><div><span className="record-status legacy">Legacy inventory</span><h3>{researcher.name}</h3><p>{researcher.role}</p></div></div><div className="directory-affiliation"><Building2 /><span><strong>{researcher.affiliation || "Affiliation not reported"}</strong><small>{[researcher.city, researcher.country].filter(Boolean).join(", ")}</small></span></div><div className="person-basins">{researcher.studiedAquifers.length ? researcher.studiedAquifers.slice(0, 2).map((system) => <span key={system}><MapPinned />{system}</span>) : <span className="nonspatial"><Info />Study geography pending</span>}</div><div className="directory-methods">{researcher.methods.slice(0, 3).map((method) => <Badge key={method} variant="outline">{method}</Badge>)}</div><div className="directory-card-actions"><a href={researcherHref(researcher.name)} target="_blank" rel="noreferrer">Water Ways profile <ExternalLink /></a><button onClick={() => onSelect(researcher)}>Directory record</button><a href={researcher.profileUrl} target={researcher.profileUrl.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer">{researcher.profileUrl.startsWith("mailto:") ? "Contact" : "Source"}<ExternalLink /></a></div></article>)}</div> : <div className="inventory-empty">No additional preserved profiles match this search.</div>}
  </section>;
}

function ResearcherEvidenceDirectory({ basins, nonSpatialStudies, legacyResearchers, visibleLegacyResearchers, onSelectLegacy, onMapResearcher }: { basins: BasinStudy[]; nonSpatialStudies: Study[]; legacyResearchers: LegacyResearcher[]; visibleLegacyResearchers: LegacyResearcher[]; onSelectLegacy: (researcher: LegacyResearcher) => void; onMapResearcher: (name:string)=>void }) {
  const people = useMemo(() => {
    const map = new Map<string, { author: StudyAuthor; studies: Study[]; basins: string[]; areas: string[] }>();
    const add = (study: Study, basinName?: string) => study.authors.forEach((author) => {
      const curated = getCuratedResearcher(author.name);
      const key = researcherIdentityKey(curated?.name || author.name);
      const canonical = curated ? { name: curated.name, profileUrl: curated.profileUrl } : author;
      const row = map.get(key) || { author: canonical, studies: [], basins: [], areas: [] };
      if (!row.studies.some((item) => item.id === study.id)) row.studies.push(study);
      if (basinName && !row.basins.includes(basinName)) row.basins.push(basinName);
      if (!basinName && study.studyArea && !row.areas.includes(study.studyArea)) row.areas.push(study.studyArea);
      if (canonical.profileUrl) row.author = canonical;
      map.set(key, row);
    });
    basins.forEach((basin) => basin.studies.forEach((study) => add(study, basin.name)));
    nonSpatialStudies.forEach((study) => add(study));
    return Array.from(map.values()).sort((a, b) => a.author.name.localeCompare(b.author.name));
  }, [basins, nonSpatialStudies]);
  const legacyByIdentity = useMemo(() => {
    const groups = new Map<string, LegacyResearcher[]>();
    legacyResearchers.forEach((researcher) => groups.set(researcherIdentityKey(researcher.name), [...(groups.get(researcherIdentityKey(researcher.name)) || []), researcher]));
    return new Map(Array.from(groups.entries()).filter(([, candidates]) => candidates.length === 1).map(([key, candidates]) => [key, candidates[0]]));
  }, [legacyResearchers]);
  const linkedIds = useMemo(() => new Set(people.map((person) => legacyByIdentity.get(researcherIdentityKey(person.author.name))?.id).filter((id): id is string => Boolean(id))), [legacyByIdentity, people]);
  return <><div className="researcher-merge-note"><Database /><div><strong>Publication evidence and curated profiles</strong><span>Names, publications and curated institutional profiles only. Historical discovery records are not redistributed.</span></div></div><div className="evidence-people-grid">{people.map((person) => { const legacy = legacyByIdentity.get(researcherIdentityKey(person.author.name)); const curated = getCuratedResearcher(person.author.name); return <article key={person.author.name} className={`evidence-person ${legacy ? "directory-linked" : ""}`}><div className="evidence-person-head"><span className="profile-avatar small evidence"><Initials name={person.author.name} /></span><div><span className="record-status publication">Publication evidence</span><h3>{person.author.name}</h3><p>{person.studies.length} verified record{person.studies.length === 1 ? "" : "s"}{legacy ? " · preserved profile linked" : ""}</p></div></div>{curated ? <div className="directory-affiliation"><Building2 /><span><strong>{curated.affiliation}</strong><small>{curated.role} · {curated.location}</small></span></div> : legacy ? <div className="directory-affiliation"><Building2 /><span><strong>{legacy.affiliation || "Affiliation not reported"}</strong><small>{legacy.role} · {[legacy.city, legacy.country].filter(Boolean).join(", ")}</small></span></div> : null}<div className="person-basins">{person.basins.length ? person.basins.slice(0, 4).map((basin) => <span key={basin}><MapPinned />{basin}</span>) : person.areas.length ? person.areas.slice(0, 2).map((area) => <span key={area} className="nonspatial"><Info />{area} · not mapped</span>) : <span className="nonspatial"><Info />Global or non-spatial study</span>}</div>{curated ? <div className="directory-methods">{curated.family === "adjacent" ? <Badge variant="outline">Related hydrology</Badge> : <Badge variant="outline">System Dynamics</Badge>}{curated.methods.slice(0, 2).map((method) => <Badge key={method} variant="outline">{method}</Badge>)}</div> : legacy ? <div className="directory-methods">{legacy.methods.slice(0, 3).map((method) => <Badge key={method} variant="outline">{method}</Badge>)}</div> : null}<p className="evidence-titles">{person.studies.map((study) => study.title).slice(0, 2).join(" · ")}</p><div className="researcher-link-row"><button className="map-researcher-action" onClick={()=>onMapResearcher(person.author.name)}><MapPinned/> Map research</button><a className="primary-profile-link" href={researcherHref(person.author.name)} target="_blank" rel="noreferrer">Water Ways profile <ExternalLink /></a><a href={scholarUrl(person.author, person.studies[0])} target="_blank" rel="noreferrer">Google Scholar <ExternalLink /></a>{person.author.profileUrl && !person.author.profileUrl.startsWith("mailto:") ? <a href={person.author.profileUrl} target="_blank" rel="noreferrer">Source profile <ExternalLink /></a> : null}{legacy ? <><a href={legacy.profileUrl} target={legacy.profileUrl.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer">{legacy.profileUrl.startsWith("mailto:") ? "Contact" : "Preserved profile"} <ExternalLink /></a><button onClick={() => onSelectLegacy(legacy)}>Directory record</button></> : null}</div></article>; })}</div></>;
}

function LegacyDirectory({ researchers, onSelect }: { researchers: LegacyResearcher[]; onSelect: (researcher: LegacyResearcher) => void }) {
  if (!researchers.length) return <div className="empty-state"><Search /><h3>No preserved profiles match</h3><p>Try a shorter search term.</p></div>;
  return <div className="directory-grid">{researchers.map((researcher) => <button key={researcher.id} className={`researcher-card ${researcher.featured ? "featured" : ""}`} onClick={() => onSelect(researcher)}><div className={`profile-avatar small ${researcher.category}`}><Initials name={researcher.name} /></div><div className="researcher-card-copy"><div className="researcher-card-topline"><div>{researcher.featured ? <Badge className="featured-chip"><Sparkles /> Water SIG leadership</Badge> : null}<h3>{researcher.name}</h3></div><ArrowUpRight /></div><strong className="card-role">{researcher.role}</strong><p>{researcher.affiliation || "Affiliation not reported"}</p><div className="card-geography"><MapPinned /><span>{researcher.studiedAquifers.length ? researcher.studiedAquifers.slice(0, 2).join(" · ") : "Study geography pending"}</span></div><div className="card-tags">{researcher.methods.slice(0, 2).map((method) => <Badge key={method} variant="outline">{method}</Badge>)}</div></div></button>)}</div>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [researcher,setResearcher]=useState("");
  const [fromYear,setFromYear]=useState(minYear);
  const [toYear,setToYear]=useState(maxYear);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("all");
  const [layers, setLayers] = useState<LayerState>({ countries: true, basins: false, aquifers: false, studyMarkers: true, affiliations: false });
  const [selectedBasin, setSelectedBasin] = useState<BasinStudy | null>(null);
  const [selectedLegacy, setSelectedLegacy] = useState<LegacyResearcher | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>("map");
  const [shareLabel, setShareLabel] = useState("Share view");
  const urlReady = useRef(false);
  const normalizedQuery = query.trim().toLowerCase();

  useEffect(() => { const params = new URLSearchParams(window.location.search); const timer = window.setTimeout(() => { const view = params.get("view"); if (["map", "studies", "researchers", "legacy"].includes(view || "")) setActiveView(view as ActiveView); setQuery(params.get("q") || ""); const who=params.get("author")||""; if(cataloguePeople.some(p=>p.key===who))setResearcher(who); const first=Number(params.get("from")||minYear),last=Number(params.get("to")||maxYear); if(Number.isInteger(first)&&Number.isInteger(last)&&first>=minYear&&last<=maxYear&&first<=last){setFromYear(first);setToYear(last);} const source = params.get("source"); if (["all", "journal", "proceedings"].includes(source || "")) setSourceFilter(source as SourceFilter); const method = params.get("method"); if (["all", "quantitative", "participatory", "systems", "adjacent"].includes(method || "")) setMethodFilter(method as MethodFilter); const layerParam = params.get("layers"); if (layerParam) { const enabled = new Set(layerParam.split(",")); setLayers({ countries: enabled.has("countries"), basins: enabled.has("basins"), aquifers: enabled.has("aquifers"), studyMarkers: enabled.has("studies"), affiliations: false }); } const basinId = params.get("basin"); if (basinId) setSelectedBasin(evidence.basins.find((basin) => basin.id === basinId) || null); urlReady.current = true; }, 0); return () => window.clearTimeout(timer); }, []);
  useEffect(() => { if (!urlReady.current) return; const params = new URLSearchParams(); if (activeView !== "map") params.set("view", activeView); if (query) params.set("q", query); if(researcher)params.set("author",researcher);if(fromYear!==minYear)params.set("from",String(fromYear));if(toYear!==maxYear)params.set("to",String(toYear)); if (sourceFilter !== "all") params.set("source", sourceFilter); if (methodFilter !== "all") params.set("method", methodFilter); const enabled = [layers.countries && "countries", layers.basins && "basins", layers.aquifers && "aquifers", layers.studyMarkers && "studies", layers.affiliations && "affiliations"].filter(Boolean).join(","); if (enabled !== "countries,studies") params.set("layers", enabled); if (selectedBasin && !selectedBasin.id.startsWith("hydrobasin-")) params.set("basin", selectedBasin.id); const next = params.size ? `${window.location.pathname}?${params}` : window.location.pathname; window.history.replaceState(null, "", next); }, [activeView, layers, methodFilter, query, selectedBasin, sourceFilter,researcher,fromYear,toYear]);

  const visibleBasins = useMemo(() => evidence.basins.map((basin) => {
    const basinText = [basin.name, basin.systemType, ...basin.countries].join(" ").toLowerCase();
    const basinQueryMatch = !normalizedQuery || basinText.includes(normalizedQuery);
    const studies = basin.studies.filter((study) => matchesResearcherYear(study,researcher,fromYear,toYear) && studyMatchesSource(study, sourceFilter) && studyMatchesMethod(study, methodFilter) && (basinQueryMatch || [study.title, study.method, study.venue, "studyArea" in study ? study.studyArea : "", ...study.authors.flatMap((author) => [author.name, "asPublished" in author ? author.asPublished : "", ...(getCuratedResearcher(author.name)?.aliases||[]),getCuratedResearcher(author.name)?.name||""])].join(" ").toLowerCase().includes(normalizedQuery)));
    return { ...basin, studies };
  }).filter((basin) => basin.studies.length), [methodFilter, normalizedQuery, sourceFilter,researcher,fromYear,toYear]);
  const visibleNonSpatial = useMemo(() => evidence.nonSpatialStudies.filter((study) => matchesResearcherYear(study,researcher,fromYear,toYear) && studyMatchesSource(study, sourceFilter) && studyMatchesMethod(study, methodFilter) && (!normalizedQuery || [study.title, study.method, study.venue, "studyArea" in study ? study.studyArea : "", ...study.authors.flatMap((author) => [author.name, "asPublished" in author ? author.asPublished : "", ...(getCuratedResearcher(author.name)?.aliases||[]),getCuratedResearcher(author.name)?.name||""])].join(" ").toLowerCase().includes(normalizedQuery))), [methodFilter, normalizedQuery, sourceFilter,researcher,fromYear,toYear]);
  const visibleLegacy = useMemo(() => atlasData.researchers.filter((researcher) => !normalizedQuery || [researcher.name, researcher.affiliation, researcher.city, researcher.country, ...researcher.methods, ...researcher.waterThemes, ...researcher.concepts, ...researcher.studiedAquifers].join(" ").toLowerCase().includes(normalizedQuery)), [normalizedQuery]);
  const visibleStudies = useMemo(() => visibleBasins.flatMap((basin) => basin.studies.map((study) => ({ study, basin }))).sort((a, b) => b.study.year - a.study.year || a.basin.name.localeCompare(b.basin.name)), [visibleBasins]);
  const allMappedStudies = evidence.basins.flatMap((basin) => basin.studies);
  const allAuthors = new Set([...allMappedStudies, ...evidence.nonSpatialStudies].flatMap((study) => study.authors.map((author) => researcherIdentityKey(author.name))));
  const peerReviewed = [...allMappedStudies, ...evidence.nonSpatialStudies].filter((study) => study.sourceType === "peer-reviewed journal").length;

  const selectedPerson=cataloguePeople.find(p=>p.key===researcher);
  const visibleRecords=[...visibleStudies.map(x=>x.study),...visibleNonSpatial];
  const visiblePeople=peopleIndex(visibleRecords);
  const collaborators=researcher?coauthorsFor(visibleRecords,researcher):[];
  function mapResearcher(name:string){const person=cataloguePeople.find(p=>p.key===identityKey(name)||getCuratedResearcher(p.name)?.name===name);setResearcher(person?.key||identityKey(name));setQuery("");setSelectedBasin(null);setActiveView("map");}
  function resetFilters(){setQuery("");setResearcher("");setFromYear(minYear);setToYear(maxYear);setSourceFilter("all");setMethodFilter("all");setSelectedBasin(null);setActiveView("map");}
  function updateLayer(layer: keyof LayerState, checked: boolean) { setLayers((current) => ({ ...current, [layer]: checked })); }
  function exportEvidence() {
    const headers = ["Water system", "System type", "Countries", "HydroBASINS level-3 context", "Study", "Year", "Venue", "Evidence class", "Method", "Researchers", "Source", "Boundary note"];
    const lines = visibleStudies.map(({ study, basin }) => [basin.name, basin.systemType, basin.countries.join(" | "), basin.hydrobasinId, study.title, study.year, study.venue, study.sourceType, study.method, study.authors.map((author) => author.name).join(" | "), study.sourceUrl, basin.geographyNote]);
    const nonSpatialLines=visibleNonSpatial.map(study=>[study.studyArea||"Not assigned to a single water system","Nonspatial or multi-region","","",study.title,study.year,study.venue,study.sourceType,study.method,study.authors.map(a=>a.name).join(" | "),study.sourceUrl,"Not assigned a representative marker"]);
    const csv = [headers, ...lines,...nonSpatialLines].map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "water-ways-filtered-evidence.csv"; anchor.click(); URL.revokeObjectURL(url);
  }
  async function shareView() { try { await navigator.clipboard.writeText(window.location.href); setShareLabel("Link copied"); window.setTimeout(() => setShareLabel("Share view"), 1800); } catch { setShareLabel("Copy unavailable"); } }

  return <main className="atlas-app evidence-release">
    <header className="site-header"><div className="brand-lockup"><div className="brand-mark" aria-hidden="true"><span /><span /><span /></div><div><p>System Dynamics Society · Water SIG</p><h1>Water Ways</h1><small>Systems thinkers mapped to the waters they study</small></div></div><div className="header-actions"><span className="header-status"><Waves/> Evidence-led atlas</span>
      <Dialog><DialogTrigger asChild><Button variant="ghost"><Info /> Evidence & methods</Button></DialogTrigger><DialogContent className="about-dialog sm:max-w-3xl"><DialogHeader><p className="eyebrow">Evidence architecture</p><DialogTitle className="text-2xl">Study geography comes from publications—not affiliations</DialogTitle><DialogDescription className="text-sm leading-6">This independent release displays publication-level evidence. The native 102 historical profiles and 303 collaboration links are retained separately, pending reuse-rights verification.</DialogDescription></DialogHeader><div className="about-grid"><section><h3><BookOpen /> Systematic discovery</h3><p>{evidence.coverage.proceedings}</p></section><section><h3><LibraryBig /> Journal review</h3><p>{evidence.coverage.journal}</p></section><section><h3><MapPinned /> Spatial rule</h3><p>{evidence.coverage.rule}</p></section><section><h3><Info /> Honest limits</h3><p>{evidence.coverage.limitations}</p></section></div><div className="dialog-links"><a href="https://proceedings.systemdynamics.org/2024/" target="_blank" rel="noreferrer">Proceedings record <ArrowUpRight /></a><a href="https://www.hydrosheds.org/products/hydrobasins" target="_blank" rel="noreferrer">HydroBASINS <ArrowUpRight /></a><a href="https://doi.org/10.58154/yb8g-cp97" target="_blank" rel="noreferrer">IGRAC 2025 DOI <ArrowUpRight /></a></div></DialogContent></Dialog>
      <Button asChild variant="ghost"><a href={localPath("/insights/")}>Coverage insights</a></Button><Button asChild variant="ghost"><a href={localPath("/cite/")}>Cite</a></Button><Button asChild variant="ghost"><a href={localPath("/contribute/")}>Contribute evidence</a></Button><Button variant="outline" onClick={shareView}><Share2 /> {shareLabel}</Button><Button variant="outline" onClick={exportEvidence}><Download /> Export evidence</Button></div></header>

    <section className="discovery-bar" aria-label="Explore Water Ways">
      <div className="atlas-intro"><p className="eyebrow">A research atlas of the world's waters</p><h2>Explore the waters.<br className="intro-break"/> Meet the researchers.</h2><p>Publication-linked evidence · representative study geography, never affiliation.</p></div>
      <div className="atlas-controls"><div className="atlas-search"><label htmlFor="atlas-search">Search evidence</label><div className="search-wrap"><Search/><Input id="atlas-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Basin, researcher, study, country…"/></div></div><div className="researcher-select"><label htmlFor="researcher-filter">Researcher</label><select id="researcher-filter" value={researcher} onChange={e=>{setResearcher(e.target.value);setQuery("");setSelectedBasin(null);setActiveView("map");}}><option value="">All researchers</option>{cataloguePeople.map(p=><option key={p.key} value={p.key}>{p.name} · {p.count}</option>)}</select></div><button type="button" className="reset-filters" onClick={resetFilters}>Reset filters</button></div>
      <div className="atlas-metrics" aria-label="Full catalogue totals"><div><strong>{evidence.basins.length}</strong><span>Water systems</span></div><div><strong>{allMappedStudies.length}</strong><span>Mapped studies</span></div><div><strong>{allAuthors.size}</strong><span>Researchers</span></div><div><strong>{peerReviewed}</strong><span>Peer reviewed</span></div></div>
    </section>
    <section className="workspace">
    <section className="results-stage"><Tabs value={activeView} onValueChange={(value) => setActiveView(value as ActiveView)} className="h-full gap-0"><div className="stage-toolbar"><div><p className="eyebrow">Filtered evidence · reviewed {evidence.generatedAt}</p><h2>{visibleBasins.length} water systems · {visibleStudies.length} mapped study records</h2><p className="visible-summary">{visiblePeople.length} researchers · {visibleNonSpatial.length} nonspatial/multi-region · {fromYear}–{toYear}</p></div><TabsList><TabsTrigger value="map"><MapIcon /> Basin atlas</TabsTrigger><TabsTrigger value="studies"><FileText /> Studies</TabsTrigger><TabsTrigger value="researchers"><Users /> Researchers</TabsTrigger><TabsTrigger value="legacy"><Database /> Preserved directory</TabsTrigger></TabsList></div>
      <TabsContent value="map" className="stage-content">{selectedPerson?<section className="selected-person-panel" aria-label="Selected researcher"><div><strong>{selectedPerson.name}</strong><span>{visibleRecords.length} matching publications · {visibleBasins.length} mapped systems</span></div><a href={researcherHref(selectedPerson.name)}>Full profile <ArrowUpRight/></a><button onClick={()=>setResearcher("")}>Clear</button></section>:null}<EvidenceMap basins={visibleBasins} layers={layers} legacyResearchers={atlasData.researchers} selectedId={selectedBasin?.id} onSelectBasin={setSelectedBasin} /></TabsContent>
      <TabsContent value="studies" className="stage-content evidence-scroll"><div className="evidence-section-head"><div><p className="eyebrow">Publication-level evidence</p><h2>Mapped and not-yet-mapped water systems work</h2></div><Badge variant="outline">{visibleStudies.length + visibleNonSpatial.length} records</Badge></div><div className="study-grid">{visibleStudies.map(({ study, basin }) => <StudyCard key={study.id} study={study} basinName={basin.name} />)}{visibleNonSpatial.map((study) => <StudyCard key={study.id} study={study} basinName={study.studyArea ? undefined : "Global or non-spatial scope"} />)}</div></TabsContent>
      <TabsContent value="researchers" className="stage-content evidence-scroll"><div className="evidence-section-head"><div><p className="eyebrow">Unified researcher index</p><h2>Publication-backed researchers</h2></div><Badge variant="outline">Profiles open in a new tab</Badge></div><ResearcherEvidenceDirectory basins={visibleBasins} nonSpatialStudies={visibleNonSpatial} legacyResearchers={atlasData.researchers} visibleLegacyResearchers={visibleLegacy} onSelectLegacy={setSelectedLegacy} onMapResearcher={mapResearcher} /></TabsContent>
      <TabsContent value="legacy" className="stage-content directory-content"><div className="legacy-banner"><Database /><div><strong>Original Water Ways pilot retained separately</strong><span>102 historical records and 303 collaboration links are not redistributed while SuAVE reuse rights are being reviewed.</span></div></div><p className="muted-copy">Discover the original public project at <a href="https://suave-net.sdsc.edu/main/file=suavedemos_Transboundary_Groundwater_Research_2024.csv&amp;view=grid" target="_blank" rel="noreferrer">SuAVE Transboundary Groundwater Research 2024</a>. This release does not redistribute that collection.</p></TabsContent>
    </Tabs>{selectedPerson?<section className="collaboration-panel"><div><p className="eyebrow">Publication-based connections</p><h3>{collaborators.length} matching coauthors</h3><p>Shared papers in the current filters only; not a measure of real-world relationships.</p></div><div className="coauthor-list">{collaborators.map(p=><button key={p.key} onClick={()=>mapResearcher(p.name)}>{p.name}<b>{p.count}</b></button>)}</div></section>:null}</section>
    <aside className="filter-rail" aria-label="Atlas filters and study index">
      <div className="rail-intro"><p className="eyebrow">Refine the map</p><h2>Study systems</h2><p>Choose a water system or filter the evidence.</p></div>
      <div className="filter-pair"><div className="filter-group"><label>Source</label><Select value={sourceFilter} onValueChange={(value) => setSourceFilter(value as SourceFilter)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All evidence</SelectItem><SelectItem value="journal">Peer reviewed</SelectItem><SelectItem value="proceedings">Proceedings</SelectItem></SelectContent></Select></div><div className="filter-group"><label>Method</label><Select value={methodFilter} onValueChange={(value) => setMethodFilter(value as MethodFilter)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All methods</SelectItem><SelectItem value="quantitative">Quantitative SD</SelectItem><SelectItem value="participatory">Participatory modeling</SelectItem><SelectItem value="systems">Systems thinking / coupled modeling</SelectItem><SelectItem value="adjacent">Related hydrology (not SD)</SelectItem></SelectContent></Select></div></div>
      <div className="year-filter"><label>From year<select aria-label="From publication year" value={fromYear} onChange={e=>{const y=Number(e.target.value);setFromYear(y);if(y>toYear)setToYear(y);}}>{catalogueYears.map(y=><option key={y} value={y}>{y}</option>)}</select></label><label>To year<select aria-label="To publication year" value={toYear} onChange={e=>{const y=Number(e.target.value);setToYear(y);if(y<fromYear)setFromYear(y);}}>{catalogueYears.map(y=><option key={y} value={y}>{y}</option>)}</select></label></div>
      <Dialog><DialogTrigger asChild><button className="layer-catalog-button"><Layers3 /><span><strong>Map layers</strong><small>Turn boundaries and context on or off</small></span><ArrowUpRight /></button></DialogTrigger><DialogContent className="layer-dialog sm:max-w-xl"><DialogHeader><p className="eyebrow">Map composition</p><DialogTitle>Independent geographic layers</DialogTitle><DialogDescription>Every layer can be toggled without changing the underlying records.</DialogDescription></DialogHeader><div className="layer-dialog-list"><LayerToggle checked={layers.studyMarkers} title="Verified study systems" note="Publication-linked markers" onCheckedChange={(value) => updateLayer("studyMarkers", value)} /><LayerToggle checked={layers.basins} title="River basin areas" note="HydroBASINS v1c · locally imported only" onCheckedChange={(value) => updateLayer("basins", value)} /><LayerToggle checked={layers.aquifers} title="Transboundary aquifers" note="IGRAC–UNESCO · 2025" onCheckedChange={(value) => updateLayer("aquifers", value)} /><LayerToggle checked={layers.countries} title="Country context" note="Natural Earth boundaries" onCheckedChange={(value) => updateLayer("countries", value)} /></div></DialogContent></Dialog>
      <BasinIndex basins={visibleBasins} selectedId={selectedBasin?.id} onSelect={setSelectedBasin}/>
      <p className="rail-note"><Info/> Gold marker numbers are linked studies; cluster numbers count water systems. Optional boundaries are context only.</p>
    </aside></section>

    <footer className="site-footer"><p>Sources: System Dynamics Review · International System Dynamics Conference · Water SIG · SuAVE 2024 · HydroBASINS v1c · IGRAC–UNESCO 2025.</p><p><a href={localPath("/insights/")}>Coverage</a> · <a href={localPath("/cite/")}>Citation</a> · Evidence first · Boundaries are versioned · Development: A.K.</p></footer>
    <BasinSheet basin={selectedBasin?.id.startsWith("hydrobasin-")?selectedBasin:visibleBasins.find(b=>b.id===selectedBasin?.id)||null} onOpenChange={(open) => { if (!open) setSelectedBasin(null); }} /><LegacyResearcherSheet researcher={selectedLegacy} onOpenChange={(open) => { if (!open) setSelectedLegacy(null); }} />
  </main>;
}

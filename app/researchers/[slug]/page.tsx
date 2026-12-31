import { localPath } from "@/lib/paths";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, BookOpen, Building2, CheckCircle2, CircleDot, MapPinned, Waves } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getResearcherProfile, getResearcherProfiles } from "@/lib/researchers";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getResearcherProfiles().map((profile) => ({ slug: profile.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const profile = getResearcherProfile((await params).slug);
  if (!profile) return { title: "Researcher not found · Water Ways" };
  return { title: `${profile.name} · Water Ways`, description: `${profile.name}'s water systems research, evidence records, affiliation context, and researcher links.` };
}

export default async function ResearcherPage({ params }: PageProps) {
  const profile = getResearcherProfile((await params).slug);
  if (!profile) notFound();

  return <main className="profile-page">
    <header className="profile-page-header"><Link className="profile-brand" href="/"><span className="profile-brand-mark"><Waves /></span><span><small>System Dynamics Society · Water SIG</small><strong>Water Ways</strong></span></Link><Button asChild variant="outline"><Link href="/"><ArrowLeft />Back to atlas</Link></Button></header>
    <section className="profile-hero"><div className="profile-hero-copy"><div className={`profile-status status-${profile.status}`}><CircleDot />{profile.statusLabel}</div><p className="eyebrow">Permanent researcher profile</p><h1>{profile.name}</h1>{profile.aliases.length ? <p className="profile-aliases">Also indexed as {profile.aliases.join(" · ")}</p> : null}<p className="profile-role-large">{profile.role}</p><p className="profile-intro">{profile.bio}</p></div><div className="profile-monogram" aria-hidden="true">{profile.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}</div></section>
    <section className="profile-page-grid"><div className="profile-main-column">
      <section className="profile-panel"><div className="panel-heading"><MapPinned /><div><p className="eyebrow">Research geography</p><h2>Water systems connected to this researcher</h2></div></div>{profile.studiedSystems.length ? <div className="system-chip-grid">{profile.studiedSystems.map((system) => <span key={system}><Waves />{system}</span>)}</div> : <p className="profile-empty-copy">No basin or aquifer has yet been assigned with sufficient evidence.</p>}<p className="panel-note">Research geography is kept separate from affiliation geography.</p></section>
      <section className="profile-panel"><div className="panel-heading"><BookOpen /><div><p className="eyebrow">Evidence records</p><h2>{profile.studies.length ? `${profile.studies.length} linked publication record${profile.studies.length === 1 ? "" : "s"}` : "Publication linking in progress"}</h2></div></div>{profile.studies.length ? <div className="profile-study-list">{profile.studies.map((study) => <article key={study.id}><div><Badge>{study.sourceType === "peer-reviewed journal" ? "Peer reviewed" : "Conference record"}</Badge><span>{study.year}</span></div><h3>{study.title}</h3><p>{study.method} · {study.venue}</p>{study.basin ? (study.basinId ? <a className="study-location" href={localPath(`/?view=map&basin=${encodeURIComponent(study.basinId)}`)}><MapPinned />{study.basin} · view map <ArrowUpRight /></a> : <span className="study-location"><MapPinned />{study.basin}</span>) : study.studyArea ? <span className="study-location nonspatial"><MapPinned />{study.studyArea} · map link not assigned</span> : <span className="study-location nonspatial"><CircleDot />Global or non-spatial scope</span>}{study.methodFamily === "adjacent" ? <Badge variant="outline">Related hydrology · not SD</Badge> : null}<div className="study-actions"><a href={study.sourceUrl} target="_blank" rel="noreferrer">Evidence source <ArrowUpRight /></a>{study.paperUrl ? <a href={study.paperUrl} target="_blank" rel="noreferrer">Open paper <ArrowUpRight /></a> : null}{study.correctionUrl ? <a href={study.correctionUrl} target="_blank" rel="noreferrer">Published correction <ArrowUpRight /></a> : null}</div></article>)}</div> : <p className="profile-empty-copy">This preserved profile remains visible while publication-level water and systems-thinking evidence is reviewed.</p>}</section>
    </div><aside className="profile-side-column">
      <section className="profile-panel profile-context"><p className="eyebrow">Professional context</p><div className="context-row"><Building2 /><div><strong>{profile.affiliation}</strong>{profile.location ? <span>{profile.location}</span> : null}</div></div><p>Affiliation is context only and is not used as the researcher’s study location.</p></section>
      <section className="profile-panel"><p className="eyebrow">Researcher links</p><div className="identity-link-list">{profile.links.map((link) => <a key={link.url} href={link.url} target={link.url.startsWith("mailto:") ? undefined : "_blank"} rel="noreferrer"><span><strong>{link.label}</strong><small>{link.authority === "authoritative" ? "Authoritative identity source" : link.authority === "bibliographic" ? "Bibliographic source" : "Self-reported profile"}</small></span><ArrowUpRight /></a>)}</div></section>
      <section className="profile-panel"><p className="eyebrow">Methods and themes</p><div className="profile-tag-list">{profile.methods.map((method) => <Badge key={method} variant="outline">{method}</Badge>)}{profile.themes.slice(0, 8).map((theme) => <Badge key={theme} variant="secondary">{theme}</Badge>)}</div></section>
      <section className="profile-panel provenance-panel"><CheckCircle2 /><div><strong>Evidence note</strong><p>{profile.sourceNote}</p></div></section>
      <Button asChild className="w-full"><a href={localPath(`/contribute/?researcher=${encodeURIComponent(profile.name)}&type=correction`)}>Suggest a correction</a></Button>
    </aside></section>
    <footer className="profile-page-footer"><span>Water Ways · Evidence first · Boundaries are versioned</span><span>Development: A.K.</span></footer>
  </main>;
}

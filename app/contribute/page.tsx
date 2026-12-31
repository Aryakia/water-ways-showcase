"use client";
import Link from "next/link";
import { ArrowLeft, ClipboardList, Download } from "lucide-react";
import { useEffect, useState } from "react";
export default function ContributePage() {
 const [researcher,setResearcher]=useState("");
 useEffect(()=>{setResearcher(new URLSearchParams(window.location.search).get("researcher")||"")},[]);
 function download(){
   const contents=["# Water Ways evidence proposal","Draft only; no submission or collection has occurred.","Researcher: "+researcher,"Publication title: ","DOI / official evidence URL: ","Water system and geographic evidence: ","Method classification: ","Correction / addition and rationale: ","Your notes (optional): "].join("\n");
   const url=URL.createObjectURL(new Blob([contents],{type:"text/plain;charset=utf-8"}));
   const a=document.createElement("a");a.href=url;a.download="water-ways-evidence-proposal.md";a.click();URL.revokeObjectURL(url);
 }
 return <main className="editorial-page"><header className="editorial-nav"><Link href="/"><ArrowLeft/> Back to atlas</Link><Link href="/cite">Citation</Link></header><section className="editorial-hero"><div className="editorial-icon"><ClipboardList/></div><p className="eyebrow">Contribute evidence</p><h1>Prepare an evidence correction.</h1><p>This independent read-only release does not accept electronic submissions. Download a blank proposal, review it locally and retain it for a future approved contribution channel. No submission, personal information entry, public moderation, or server-side storage is enabled.</p><button className="primary-profile-link" onClick={download}><Download/> Download local evidence proposal</button><p>Alternatively, open a draft public GitHub issue. A GitHub account is required; anything you choose to submit will be publicly visible. Do not include personal contact details, unpublished results, or private files.</p><a className="primary-profile-link" href="https://github.com/Aryakia/water-ways-showcase/issues/new?template=evidence-proposal.yml" target="_blank" rel="noreferrer">Open public issue draft</a></section></main>;
}

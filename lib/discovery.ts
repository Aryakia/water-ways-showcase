export type PublicationRecord = { id: string; year: number; authors: {name: string; asPublished?: string}[] };
export type PublicationPerson = { key: string; name: string; count: number };
export function identityKey(name: string): string {
 const t=name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(x=>x.length>1&&!["jr","ii","iii"].includes(x));
 return `${t[0]||""}|${t.at(-1)||""}`;
}
export function peopleIndex(records: PublicationRecord[]): PublicationPerson[] {
 const map=new Map<string,{name:string; ids:Set<string>}>();
 for (const record of records) for(const author of record.authors){
  const key=identityKey(author.name);const row=map.get(key)||{name:author.name,ids:new Set<string>()};row.ids.add(record.id);map.set(key,row);
 }
 return Array.from(map,([key,row])=>({key,name:row.name,count:row.ids.size})).sort((a,b)=>a.name.localeCompare(b.name));
}
export function matchesResearcherYear(record:PublicationRecord,author:string,from:number,to:number){
 return record.year>=from&&record.year<=to&&(!author||record.authors.some(a=>identityKey(a.name)===author||Boolean(a.asPublished&&identityKey(a.asPublished)===author)));
}
export function coauthorsFor(records:PublicationRecord[],author:string){
 const related=records.filter(r=>r.authors.some(a=>identityKey(a.name)===author||Boolean(a.asPublished&&identityKey(a.asPublished)===author)));
 return peopleIndex(related).filter(x=>x.key!==author).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
export type MapPoint={id:string;x:number;y:number};
export type PointCluster<T extends MapPoint>={x:number;y:number;points:T[]};
/** A cluster is navigation UI, never a published study coordinate. Every original point appears once. */
export function clusterMapPoints<T extends MapPoint>(points:T[],radius:number):PointCluster<T>[]{
 const groups:PointCluster<T>[]=[];
 for(const p of points){
  const near=groups.find(g=>Math.hypot(g.x-p.x,g.y-p.y)<=radius);
  if(!near){groups.push({x:p.x,y:p.y,points:[p]});continue;}
  const n=near.points.length;near.x=(near.x*n+p.x)/(n+1);near.y=(near.y*n+p.y)/(n+1);near.points.push(p);
 }
 return groups;
}

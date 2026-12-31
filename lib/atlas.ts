import raw from "@/public/water-systems-atlas.json";
export type LegacyResearcher = {id:string; name:string; affiliation:string; city:string; country:string; latitude:number; longitude:number; category:string; role:string; bio:string; featured:boolean; methods:string[]; concepts:string[]; waterThemes:string[]; studiedAquifers:string[]; matchedAquiferCodes:string[]; geographyStatus:string; profileUrl:string; openAlexUrl:string};
const atlas = {...raw, researchers: raw.researchers as LegacyResearcher[]};
export default atlas;

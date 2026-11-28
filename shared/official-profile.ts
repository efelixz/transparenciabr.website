export type OfficialProfileKind = "expenses" | "attendance" | "work";
export type OfficialProfileRecord = { title:string; detail:string; date:string|null; url:string; amountCents?:number };
export type OfficialProfileSnapshot = {
  available:boolean; kind:OfficialProfileKind; period:number; collectedAt?:string; sources?:string[];
  metadata?:{ countLabel?:string;totalLabel?:string;documentLabel?:string;sourceName?:string; count:number; totalCents?:number; documentCount?:number; firstDate:string|null; lastDate:string|null; note:string; files?:Array<{url:string;sha256:string;modified:string|null}> };
  items:OfficialProfileRecord[]; pagination:{page:number;total:number;totalPages:number;pageSize:number};
};

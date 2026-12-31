export const spans=[64,32,8,4];
export const precision=[512,1024,2048,4096];
export const detailAt=[5,16,53,166];
export type Address={tier:number;tx:number;ty:number;key:string};
export type Block={tag:number;first:number;count:number};
export type Geometry={blocks:Block[];mesh:Int16Array;raw?:Int16Array};
export type ReadRequest={gpu:boolean;tiles:Address[]};
export type Result={key:string;data?:Geometry;error?:boolean};

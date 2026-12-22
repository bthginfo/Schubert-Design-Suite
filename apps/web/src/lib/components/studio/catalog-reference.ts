import{detectObjectShape,isPublicProductReference,objectShape}from'@schubert/contracts';
import{request}from'#lib/client/api.ts';
/** Trademark note wherever a product of a manufacturer is shown. */
export const brandNote='Marken und Designs gehören den jeweiligen Herstellern, Darstellung unverbindlich.';
/** Neutral form for a product: the stored one, else read from its name. */
export const productShape=(version:any)=>{const known=objectShape(version?.validation_report?.displayShape)??detectObjectShape(version?.name);return known.key==='envelope'?null:known.key;};
/** Resolve a user-selected immutable version, including choices outside the first page. */
export async function frozenProductVersion(id:string){
 const result=await request(`/api/v1/lookups/product-versions?${new URLSearchParams({include_id:id})}`,undefined,'GET'),rows=Array.isArray(result)?result:result?.items??result?.records??[],version=rows.find((row:any)=>row.id===id);
 if(!version||(!version.approved_at&&!isPublicProductReference(version))||!version.width_mm||!version.depth_mm)throw Error('Diese Produktfassung ist nicht mehr als belegte Katalogfassung mit Nennmaßen verfügbar. Auswahl und technischen Katalogstand prüfen.');
 return version;
}

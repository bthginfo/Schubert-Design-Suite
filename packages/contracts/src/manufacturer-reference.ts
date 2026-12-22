const hashed=(value:unknown)=>/^[a-f0-9]{64}$/.test(String(value??''));
/** Entered by the own team with outer dimensions; no manufacturer source was checked. */
export const isOwnProductEntry=(version:{validation_report?:any})=>version.validation_report?.kind==='own_product_entry';
/** Publicly sourced or self-entered dimensions are usable for consultation, never a manufacturing approval. */
export function isPublicProductReference(version:{status?:string;content_hash?:string|null;source_url?:string|null;validation_report?:any}){
 if(version.status!=='source_reference'||!version.content_hash)return false;
 if(isOwnProductEntry(version))return hashed(version.content_hash)&&!!version.validation_report?.enteredBy&&(!version.source_url||version.source_url.startsWith('https:'));
 return version.validation_report?.kind==='manufacturer_public_reference'&&hashed(version.validation_report?.sourceHash)&&!!version.source_url?.startsWith('https:');
}

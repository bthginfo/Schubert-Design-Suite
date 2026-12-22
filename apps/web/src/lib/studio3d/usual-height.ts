/**
 * Usual height above the floor in millimetres for something that is placed for the first time.
 * Only a start: every value can be changed afterwards. Under a set height the body hangs from its
 * upper edge, so a tall mirror or radiator never ends up inside the ceiling.
 */
const lower:Record<string,number>={faucet:850,faucet_wall:1000,rain_shower:1000,shower_head:2100,towel_rail:1100,ceiling_light:2400,wall_light:1700,radiator_panel:250,radiator:350,mirror:1100,mirror_round:1100,washbasin_round:850,washbasin_box:850,sink:700,cooktop:850,wc:60,bidet:60};
/** Wall-hung pieces whose upper edge is the measure people use. */
const upper:Record<string,number>={washbasin:850,washbasin_slab:850,washbasin_double:850,urinal:1150};
export function usualHeight(shape:string|null,tallMm:number,product:{installation?:string|null;name?:string|null}={}):number{
 const tall=Number.isFinite(tallMm)&&tallMm>0?tallMm:0,name=product.name??'',standing=/freistehend|bodenstehend/i.test((product.installation??'')+' '+name);
 if(standing&&!['washbasin_round','washbasin_box'].includes(shape??''))return 0;
 if(shape==='cabinet'){
  if(/spiegelschrank/i.test(name))return Math.max(0,Math.min(1100,2000-tall));
  // Below the basin: about 15 cm stay free for it.
  return tall<=700&&/wandhängend/i.test(product.installation??'')?Math.max(0,700-tall):0;
 }
 // A spout as tall as a person's hip stands on the floor beside the bath.
 if(shape==='faucet'&&tall>600)return 0;
 if(shape&&shape in upper)return Math.max(0,upper[shape]!-tall);
 const start=lower[shape??'']??0;if(!start||['faucet','cooktop','sink','ceiling_light','shower_head','washbasin_round','washbasin_box'].includes(shape??''))return start;
 return Math.max(0,Math.min(start,2100-tall));
}

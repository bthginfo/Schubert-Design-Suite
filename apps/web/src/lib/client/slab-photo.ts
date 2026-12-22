import {cornerMapping} from '@schubert/geometry';
/** Longest side of the stored picture. Keeps a 3 m slab at about one pixel per millimetre. */
const LONG_SIDE=3000;
export type Corner=[number,number];
/** Decodes a photo upright and in a size that every phone can handle. */
export async function openPhoto(file:File):Promise<HTMLCanvasElement>{
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error('Bitte ein Foto als JPG, PNG oder WebP auswählen.');
 let image:ImageBitmap;try{image=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{throw new Error('Das Foto konnte nicht geöffnet werden. Bitte ein anderes auswählen.');}
 const scale=Math.min(1,4000/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
 const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)throw new Error('Dieses Gerät kann das Foto nicht bearbeiten.');context.imageSmoothingQuality='high';context.drawImage(image,0,0,canvas.width,canvas.height);image.close();return canvas;
}
/** Flattens the marked area: corners run from top left clockwise, in shares of the picture size. */
export async function flattenPhoto(source:HTMLCanvasElement,corners:[Corner,Corner,Corner,Corner],widthMm:number,heightMm:number):Promise<Blob>{
 const px=corners.map(([x,y])=>[x*source.width,y*source.height] as Corner) as [Corner,Corner,Corner,Corner],m=cornerMapping(px),side=(a:Corner,b:Corner)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const natural=Math.max(Math.max(side(px[0],px[1]),side(px[3],px[2])),Math.max(side(px[1],px[2]),side(px[0],px[3]))),long=Math.max(600,Math.min(LONG_SIDE,Math.round(natural))),width=widthMm>=heightMm?long:Math.max(1,Math.round(long*widthMm/heightMm)),height=widthMm>=heightMm?Math.max(1,Math.round(long*heightMm/widthMm)):long;
 const input=source.getContext('2d',{willReadFrequently:true})!.getImageData(0,0,source.width,source.height),from=input.data,w=input.width,h=input.height,target=document.createElement('canvas');target.width=width;target.height=height;const context=target.getContext('2d')!,output=context.createImageData(width,height),to=output.data;
 for(let row=0;row<height;row++){
  const v=(row+.5)/height;
  for(let column=0;column<width;column++){const u=(column+.5)/width,d=m[6]!*u+m[7]!*v+1,x=Math.max(0,Math.min(w-1.001,(m[0]!*u+m[1]!*v+m[2]!)/d-.5)),y=Math.max(0,Math.min(h-1.001,(m[3]!*u+m[4]!*v+m[5]!)/d-.5)),ix=x|0,iy=y|0,fx=x-ix,fy=y-iy,a=(iy*w+ix)*4,b=a+(iy+1<h?w*4:0),right=ix+1<w?4:0,at=(row*width+column)*4;
   for(let k=0;k<3;k++)to[at+k]=(from[a+k]!*(1-fx)+from[a+right+k]!*fx)*(1-fy)+(from[b+k]!*(1-fx)+from[b+right+k]!*fx)*fy;to[at+3]=255;}
  if(row%200===199)await new Promise(done=>setTimeout(done));
 }
 context.putImageData(output,0,0);return new Promise((done,fail)=>target.toBlob(blob=>blob?done(blob):fail(new Error('Das Foto konnte nicht gespeichert werden.')),'image/jpeg',.88));
}
const number=(mm:string)=>mm.replace('.',',');
/** The size travels in the file name, so a photo can be used again in another session. */
export const slabFileName=(stone:string,widthMm:string,heightMm:string)=>`Platte ${stone.replace(/\s*·\s*Katalogreferenz$/,'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,80)} ${number(widthMm)} x ${number(heightMm)} mm.jpg`;
export function slabFileSize(name:string){const found=name.match(/^Platte (.*) (\d+(?:,\d{1,2})?) x (\d+(?:,\d{1,2})?) mm\.jpg$/);return found?{stone:found[1]!,widthMm:found[2]!.replace(',','.'),heightMm:found[3]!.replace(',','.')}:null;}
export const slabPhotoUrl=(versionId:string)=>'/api/v1/document-versions/'+versionId+'/image';

export type Box={left:number;top:number;right:number;bottom:number};
const overlap=(a:Box,b:Box)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
/**
 * Free spot for the action card of a selected part. The card stands to the right when it can;
 * otherwise it takes the place that hides the fewest measures. The part itself may be covered
 * a little rather than a number, because it stays recognisable by its outline. A low, wide card
 * (`prefer: 'above'`) looks for its place over the part first, then below it, then at its sides.
 */
export function placeCard(part:Box,card:{width:number;height:number},host:{width:number;height:number},measures:readonly Box[],gap=14,margin=6,prefer:'beside'|'above'='beside'):{left:number;top:number}{
 const x=(value:number)=>Math.max(margin,Math.min(value,host.width-card.width-margin)),y=(value:number)=>Math.max(margin,Math.min(value,host.height-card.height-margin));
 const right=part.right+gap,left=part.left-gap-card.width,below=part.bottom+gap,above=part.top-gap-card.height,middle=(part.left+part.right-card.width)/2,end=host.width,bottom=host.height;
 // A measure line next to the part pushes the card further out before another side is tried.
 const beyond=measures.filter(box=>box.bottom>part.top&&box.top<part.bottom&&box.left>=part.right-1).reduce((edge,box)=>Math.max(edge,box.right),part.right)+gap;
 const over=[[middle,above],[middle,below],[right,part.top],[left,part.top],[middle,margin]];
 const spots=[...(prefer==='above'?over:[]),[right,part.top],[right,part.bottom-card.height],[beyond,part.top],[left,part.top],[left,part.bottom-card.height],[middle,below],[middle,above],[end,part.top],[end,margin],[end,bottom],[margin,part.top],[margin,margin],[margin,bottom]].map(([a,b])=>({left:x(a!),top:y(b!)}));
 let best=spots[0]!,least=Infinity;
 for(const spot of spots){
  const box={left:spot.left,top:spot.top,right:spot.left+card.width,bottom:spot.top+card.height},cost=measures.reduce((sum,item)=>sum+overlap(box,item)*8,0)+overlap(box,part);
  if(cost<least-1){least=cost;best=spot;}
 }
 return{left:Math.round(best.left),top:Math.round(best.top)};
}

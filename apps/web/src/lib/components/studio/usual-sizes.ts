/** Common starting sizes in millimetres. They only fill the fields; every value stays editable and unconfirmed. */
export type UsualSize={name:string;detail?:string;width:string;height:string;depth?:string;thickness?:string;/** Height of the upper edge above the finished floor. */sill?:string;/** Cut-out corner of an L-shaped room: width, depth. */notch?:[string,string]};

const cm=(value:number)=>String(value/10).replace('.',',');
export const usualMemorials:UsualSize[]=[[500,800,140],[600,900,160],[700,1000,160],[1000,1100,180]].map(([w,h,t])=>({name:`${cm(w!)} × ${cm(h!)} × ${cm(t!)} cm`,width:String(w),height:String(h),thickness:String(t)}));
export const usualRooms:UsualSize[]=[
 {name:'Bad 3,00 × 2,40 m',detail:'Höhe 2,50 m · Wand 11,5 cm',width:'3000',depth:'2400',height:'2500',thickness:'115'},
 {name:'Gäste-WC 1,80 × 1,20 m',detail:'Höhe 2,50 m · Wand 11,5 cm',width:'1800',depth:'1200',height:'2500',thickness:'115'},
 {name:'Küche 4,00 × 3,00 m',detail:'Höhe 2,50 m · Wand 11,5 cm',width:'4000',depth:'3000',height:'2500',thickness:'115'},
];
export const usualCornerRooms:UsualSize[]=[
 {name:'Bad 4,00 × 3,00 m',detail:'ohne Ecke 1,50 × 1,20 m · Wand 11,5 cm',width:'4000',depth:'3000',height:'2500',thickness:'115',notch:['1500','1200']},
 {name:'Küche 5,00 × 4,00 m',detail:'ohne Ecke 2,00 × 1,50 m · Wand 11,5 cm',width:'5000',depth:'4000',height:'2500',thickness:'115',notch:['2000','1500']},
];
export const usualPieces:Record<string,UsualSize[]>={
 countertop:[{name:'Arbeitsplatte 240 × 60 × 3 cm',detail:'Oberkante 90 cm',width:'2400',height:'600',thickness:'30',sill:'900'},{name:'Waschtisch 120 × 50 × 3 cm',detail:'Oberkante 85 cm',width:'1200',height:'500',thickness:'30',sill:'850'}],
 sill:[{name:'Fensterbank 101 × 20 × 2 cm',detail:'Oberkante 90 cm',width:'1010',height:'200',thickness:'20',sill:'900'}],
 step:[{name:'Stufe 100 × 30 × 3 cm',detail:'Oberkante 17 cm',width:'1000',height:'300',thickness:'30',sill:'170'}],
 floor:[{name:'Bodenplatte 60 × 60 × 2 cm',width:'600',height:'600',thickness:'20',sill:'0'}],
};

/**
 * Appearance profiles of natural stones. Each profile combines a structure map
 * (freely licensed scan or own work, see planning-materials/library.json) with a
 * hand-set colour ramp that follows the published description of the trade name.
 * It illustrates the kind of stone. It is not a picture of a particular slab and
 * contains no supplier photograph.
 *
 * Ramp notation: "hex position hex position …" along the brightness of the structure.
 */
export type StoneLook={structure:string;scale:number;ramp:string;shimmer?:string;translucent?:boolean};
type Row=[keys:string,structure:string,scale:number,ramp:string,extra?:Pick<StoneLook,'shimmer'|'translucent'>];

const rows:Row[]=[
 // Granite and other hard stone, light to dark
 ['padang-tg34-cristallo','granite-fine',.62,'3b3c3d 0 66686a .1 9a9c9c .22 bcbdbb .5 d3d3cf .8 e4e3de 1'],
 ['padang-tg33-hellgrau','granite-fine',.5,'3d3e3f 0 6a6b6c .14 989998 .3 b4b5b2 .6 cfcfca 1'],
 ['padang-tg35-bianco-tarn','granite-fine',.85,'2b2c2e 0 55575a .1 a3a5a5 .2 c8c9c7 .5 dedfdc 1'],
 ['pedras-salgadas,gris-targa','granite-fine',.95,'343536 0 6b6d6f .12 a4a6a6 .26 c4c5c2 .58 dddcd7 1'],
 ['sardo-bianco,sardo-ch','granite-fine',1,'2a2b2c 0 5b5c5d .11 a9aaa8 .22 d0d0cb .52 e9e7e0 1'],
 ['tarn-granit','granite-medium',1.35,'27292c 0 56595d .16 8f9396 .34 b9bbba .62 dcdbd5 1'],
 ['cinza-grey','granite-dense',1,'2f3133 0 6d6f71 .2 9b9d9d .5 bdbdba .78 dad8d2 1'],
 ['super-grey','granite-medium',1.05,'242628 0 55585a .22 868a8b .5 aeb0ae .78 d6d5cf 1'],
 ['azul-platino','granite-medium',1.25,'1f2024 0 4d4e58 .16 85869a .36 a9abb6 .66 d3d3d6 1'],
 ['lanhelin','granite-dense',1,'1d2227 0 414a52 .24 69747c .55 8b949a .8 b2b8ba 1'],
 ['padang-tg36-dunkelgrau','granite-dense',.8,'1c1e20 0 36393c .22 56595b .52 7c7f80 .8 a9abaa 1'],
 ['padang-tg36-new-dunkelgrau','granite-fine',.55,'1c1d1f 0 393b3d .25 636567 .52 8d8f8e .78 b9b9b5 1'],
 ['steel-grey','granite-dense',1.25,'141618 0 292d30 .28 464b4e .6 666b6d .84 94989a 1'],
 ['impala','granite-medium',.95,'111315 0 25282b .32 41454a .62 6c7175 .84 a3a7aa 1'],
 ['black-pearl','granite-dense',1.2,'0b0c0d 0 17191a .45 2b2e30 .74 55595b .9 8d9293 1'],
 ['nero-assoluto-zimbawe,nero-assoluto-belfast,preto-sao-gabriel','gabbro',.9,'070808 0 0f1011 .45 17191a .8 25282a 1'],
 ['nero-assoluto-india,nero-india-premium,devil-black,padang-tg53-absolute-black','gabbro',1,'060707 0 0d0e0f .5 151617 .85 2b2d2f 1'],
 ['virginia-black','gabbro',1.4,'0a0b0b 0 151717 .5 232627 .85 43474a 1'],
 ['etna-basalt','gabbro',1.7,'1c1d1e 0 303233 .35 414345 .7 5a5c5d 1'],
 ['basaltina-classico','gabbro',1.6,'3a3b3b 0 4d4e4e .35 5b5c5b .7 717270 1'],
 ['lavagrigia-gebandert','sandstone-band',1,'5a5a58 0 767672 .4 8b8a85 .75 a19f98 1'],
 ['peperino','stone-pore',.8,'8c7468 0 ab9184 .35 bfa698 .7 d3beb1 1'],
 ['star-galaxy','galaxy',.5,'050506 0 0b0b0c .5 111112 .86 3a2f20 .93 a37f4c .97 e2c794 1'],
 ['labrador-emerald-pearl','feldspar',1,'0b1210 0 17231f .3 2b3f39 .58 4a665e .8 7e9c93 .93 b3cac4 1',{shimmer:'#6fa8a2'}],
 ['labrador-blue-gt','feldspar',1.1,'14191f 0 2c3741 .25 526370 .52 7d8f9d .78 a9bac8 .93 cfdbe6 1',{shimmer:'#7fa9d6'}],
 ['labrador-antic','feldspar',1,'15110e 0 2b2520 .3 493f37 .58 6b5e53 .8 8292a8 .94 a6b9d2 1',{shimmer:'#6f8fc4'}],
 ['wolga-blue','feldspar',1.35,'070809 0 101315 .45 1c2124 .74 2f3b42 .9 3f7f96 .975 72b9cc 1',{shimmer:'#3f9bc0'}],
 ['blue-eyes','feldspar',1.5,'2a2d31 0 4a5057 .3 6c757d .62 8b959d .88 6d93bd .97 9dc0e4 1',{shimmer:'#6f9cd0'}],
 ['baltic-brown','ovoid',1,'0d0b0a 0 1e1714 .25 44311f .42 6b4a34 .6 87614a .8 a87f68 1'],
 ['baltic-rot','ovoid',1.05,'1c1412 0 43241d .25 7a3f31 .48 9b5442 .72 b5705c 1'],
 ['tan-brown','porphyry',1.1,'0a0808 0 191212 .3 3a211b .52 593026 .72 7b4837 .9 9a6a57 1'],
 ['mahogany-india','granite-blotch',.8,'120c0b 0 2c1713 .25 542a20 .52 743d2f .78 9b6250 1'],
 ['mahogany-schweden','porphyry',1,'100d0d 0 2d1b18 .22 5f3128 .48 834739 .72 90817c .86 b29b93 1'],
 ['new-imperial-red','granite-blotch',.8,'120a0a 0 3a1513 .18 6f2320 .42 8d2f29 .72 a94c42 1'],
 ['rosso-perla-india','granite-medium',1.3,'1b1514 0 56302b .2 93594c .46 b07969 .74 cba497 1'],
 ['padang-tg01-rosso-balmoral','porphyry',.75,'130d0d 0 45201c .2 7f352c .45 9b4a3e .72 a9807a .88 c3a59e 1'],
 ['rosso-vanga','porphyry',.95,'181110 0 552a21 .18 9a4b38 .42 b4634c .7 c48973 .88 cdb8ad 1'],
 ['rosso-toscana','granite-medium',1.05,'1c1211 0 5e2c23 .2 984b3a .48 b1644f .78 cb9280 1'],
 ['rosa-porrino','porphyry',1.05,'1d1a19 0 5b504c .13 aaa09a .3 c89f8f .52 d6ae9d .8 e6cdc0 1'],
 ['rosa-beta','granite-medium',1.05,'25211f 0 6b625e .15 a99e98 .34 c4aea3 .62 dccabf 1'],
 ['ghiandone-limbara','porphyry',1.15,'221f1d 0 6a605a .14 b0a69d .32 cfab93 .6 dfc2ac .85 ebdccd 1'],
 ['padang-tg48-rosa-beta','granite-medium',.85,'2a2321 0 6e5a52 .16 ae8f82 .36 c9a694 .66 dfc7b8 1'],
 ['padang-tg117-new-tiger-pink','migmatite',.75,'1d1a1a 0 4e4240 .2 b58c80 .42 d2a99b .68 ece0d9 1'],
 ['giallo-veneziano','granite-blotch',.85,'2f2620 0 7d6242 .17 b59664 .4 cdb385 .7 e3d3b1 1'],
 ['padang-tg39-giallo','granite-medium',.9,'332a21 0 816848 .16 b99b6b .4 cfb588 .7 e2d2b3 1'],
 ['giallo-california','migmatite',.8,'28211c 0 7f6850 .18 c6a67f .42 dcc19d .7 eddcc4 1'],
 ['kashmir-gold-granite','granite-blotch',.8,'2b211b 0 80603f .13 bc9c6d .34 d3b98c .66 e6d7b6 1'],
 ['ivory-brown','migmatite',.8,'3a2520 0 7b5344 .14 bba184 .36 d8c6a8 .68 ebe0ca 1'],
 ['kashmir-white,ice-white','granite-cloud',.95,'49322c 0 7f706a .1 b8b5b0 .26 d5d2cb .58 eae7df 1'],
 ['viscont-white','migmatite',1,'222426 0 5d6063 .17 a8abab .4 d3d3cf .7 ebe9e3 1'],
 ['imperial-white-premium','gneiss',.7,'2c2a29 0 74706c .14 bdb7ad .32 dbd5c9 .66 eeeae0 1'],
 ['juparana-bianco','migmatite',1,'3c3734 0 928a81 .17 cbc3b6 .4 e2dbce .72 f1ece2 1'],
 ['juparana-colombo','migmatite',1.05,'3a2c28 0 866659 .18 bf9782 .42 d6b7a1 .7 e8d6c5 1'],
 ['juparana-india','migmatite',1,'2a2320 0 7a6152 .18 c2a083 .42 dcc1a4 .7 ecdcc7 1'],
 ['paradiso-chiaro','migmatite',1,'1f191c 0 473841 .22 7e5f65 .46 a98783 .72 cfb8ae 1'],
 ['paradiso-scuro','migmatite',1,'151114 0 34282e .26 63474c .5 906a66 .74 bd9d92 1'],
 ['himalaya-blue','migmatite',1,'14131a 0 36292d .24 6c4339 .48 8f5f4e .72 a9a19f .9 c8c2bd 1'],
 ['multicolor-rot-india','migmatite',1.1,'161315 0 42292a .22 7e4039 .44 a25d4f .68 a9a09c .86 cbc3bd 1'],
 ['aurora-india','migmatite',1.2,'2a2320 0 64544a .24 98836f .48 bda88f .74 dccdb6 1'],
 ['aurora-finnland','migmatite',1,'0e0f10 0 24272a .32 41464a .62 6c7174 .86 a1a5a5 1'],
 ['nordic-sunset','migmatite',1.35,'0b0b0c 0 1a1b1d .45 393a3d .7 8b6a5c .84 d6d1cb .95 ebe8e3 1'],
 ['porto-rosa','pegmatite',.8,'0c0b0c 0 1c1a1c .42 4d3f41 .6 b18f8a .78 e6d8d1 1'],
 ['samantha-orissa-blue','migmatite',.9,'16191e 0 38414b .25 65727f .5 8e9ba6 .76 c0c8cc 1'],
 ['azul-bahia','granite-blotch',1.4,'15233b 0 24457a .3 3a68a5 .58 6c93bf .8 c3cfdb .95 e6e8e8 1'],
 ['verde-ubatuba-verde-bahia','granite-blotch',1.1,'070a08 0 121a14 .4 1f2c23 .7 3d4c3a .9 7d8558 1'],
 ['verde-maritaca','migmatite',.95,'151a16 0 3a443a .28 67735f .56 8e9882 .8 bfc5b0 1'],
 ['verde-marina-granite','migmatite',1,'131815 0 333f38 .28 5b6a60 .56 8d998f .8 d5d9d1 1'],
 ['imperial-kerala-green','migmatite',.75,'2a1613 0 3b3a2b .15 555b43 .42 747a5c .7 a5a684 1'],
 ['andeer','gneiss',1,'3c463e 0 66736a .28 87938a .58 a9b3a9 .84 dcded6 1'],
 ['verde-spluga','gneiss',1.05,'4c594f 0 76867a .3 95a397 .62 b3beb1 .86 d3d9cf 1'],
 ['sarizzo','gneiss',.9,'222526 0 5c6262 .22 959a98 .48 bdc0bb .76 e0e0da 1'],
 ['silver-cloud','migmatite',1.05,'1f2123 0 55595c .2 94989a .44 bfc1c0 .72 e2e1dc 1'],
 ['silver-grey','gneiss',.9,'43474a 0 6f7477 .28 949899 .58 b3b6b5 .84 d6d7d3 1'],
 ['porfido-valcamonica','granite-dense',1.1,'3a2a2b 0 5f4544 .28 7b5b58 .6 95766f .85 b89f96 1'],
 ['serpentino-poschiavo','marble-net',.8,'141c18 0 22302a .35 33453b .68 4d6354 .9 7d917f 1'],
 // Marble
 ['bianco-carrara,bianco-carrara-c','marble-vein',1,'8d9298 0 b1b5b8 .07 cfd1d2 .22 e0e1e0 .55 ececea 1'],
 ['bianco-carrara-cd','marble-vein',.95,'747b82 0 9ba1a6 .1 c0c4c7 .3 d5d7d8 .65 e5e5e4 1'],
 ['statuarietto','marble-vein',1.15,'7c8186 0 a9adb0 .06 d9dad9 .18 eae9e7 .55 f3f2ef 1'],
 ['statuario-venato-classico','marble-patch',1.4,'5f666d 0 8f959b .06 cfd1d1 .15 eeedea .4 f7f6f2 1'],
 ['calacatta-vagli','marble-patch',1.5,'77736b 0 a8a08f .06 d8d1c2 .15 efece4 .42 f7f5ee 1'],
 ['calacatta-viola-originale','marble-breccia',1.6,'4a2433 0 7a4557 .16 d9cdc6 .34 efeae1 .66 f6f3ec 1'],
 ['arabescato-corchia','marble-breccia',1.7,'5f656c 0 8f959a .16 d5d6d5 .32 ecebe8 .66 f4f3ef 1'],
 ['bianco-lasa','marble-soft',1,'c3c6c8 0 dcddde .12 e9e9e7 .4 f4f3f0 1'],
 ['thassos-extra','marble-soft',1.2,'e6e7e7 0 f0f0ef .3 f7f7f5 1'],
 ['estremoz-super,estremoz-extra,estremoz-branco-extra','marble-soft',1.05,'cdb8a6 0 e2d4c5 .16 efe7dc .45 f6f1e8 1'],
 ['estremoz-branco,estremoz-classico-marble','marble-quiet',1.1,'b39d8e 0 d3c1b2 .12 e7dccf .4 f1eae0 1'],
 ['ruschita-marble','marble-quiet',1.1,'a59a94 0 d2b8a8 .12 e6d2c2 .42 f2e6d8 1'],
 ['covelano-oro','marble-thread',1.4,'a4834f 0 cbb181 .08 e8dfcb .22 f1ece0 .6 f7f4ec 1'],
 ['palissandro-classico-extra','travertine-band',1.35,'6f6a69 0 978f8a .2 b9b0a7 .46 d5cdc2 .74 ebe6dd 1'],
 ['palissandro-bluette-chiaro','travertine-soft',1.4,'747e88 0 9da6ad .22 bfc5c8 .52 dadcdb .8 ebeae5 1'],
 ['bardiglio-imperiale','marble-soft',1.05,'474d53 0 5f666c .22 757c82 .55 8f959a .86 b3b7b9 1'],
 ['preto-perola','marble-soft',1.1,'2c2f32 0 44484b .25 5b5f62 .56 7a7e80 .86 aaacac 1'],
 ['rainforest-brown','marble-thread',1.25,'3b2619 0 6b482f .12 9d8567 .24 bfb29a .5 d8cfba 1'],
 ['rainforest-green','marble-thread',1.15,'3a2119 0 69402b .13 53604a .26 74836a .58 9aa68c 1'],
 ['rosso-levanto','marble-breccia',1.1,'2b1417 0 4d2427 .34 6d3a3a .62 76806f .82 d9d3cb 1'],
 ['rosso-lepanto','marble-net',1.2,'2d1316 0 52232a .36 6f363a .66 a37873 .86 e6ddd6 1'],
 ['verde-alpi','marble-breccia',1.1,'0f1b16 0 1f352b .34 35513f .62 6d8a75 .83 d3ddd1 1'],
 // Limestone
 ['jura-gelb','stone-pore',.85,'9a8260 0 c0a67d .12 d3bd96 .4 dfcdaa .75 ebdec2 1'],
 ['jura-gelb-gebaendert','travertine-soft',1,'b1935f 0 cbb07d .22 d9c293 .55 e5d3ab .85 eee1c4 1'],
 ['jura-grau','stone-pore',.85,'6f7473 0 8e9391 .14 a3a7a3 .42 b4b7b1 .76 c9cac2 1'],
 ['solnhofener','limestone',1.1,'b29e79 0 cdb98f .1 dac8a2 .5 e5d7b7 1'],
 ['muschelkalk-blaubank','limestone-shell',1,'5d6263 0 7c8180 .22 939792 .52 a9aba3 .8 c6c5ba 1'],
 ['belgian-blue-limestone','limestone-shell',1.1,'1f2427 0 32393d .25 434b4f .6 5a6266 .88 9ba1a2 1'],
 ['galilee-grey','limestone',1.1,'8d8d89 0 a5a5a0 .16 b5b5af .52 c6c5be 1'],
 ['crema-marfil','marble-quiet',1.2,'b18f63 0 cdb28a .06 dcc7a4 .24 e6d5b7 .6 eee1c8 1'],
 ['botticino','marble-patch',1.1,'a28a69 0 c4ae8b .08 d5c3a3 .24 e0d1b5 .62 eadfc8 1'],
 ['trani-fiorito','marble-quiet',1.1,'a68472 0 cdb39e .08 dfccb6 .28 e9dbc7 .65 f1e7d7 1'],
 ['perlato-sicilia','limestone-shell',1.3,'b29a78 0 cfba99 .14 ddcbad .48 e8dabf .84 f3eadb 1'],
 ['daino-reale','marble-patch',1.2,'9c805f 0 bba07b .1 cdb693 .32 dbc7a7 .7 e8dac1 1'],
 ['cleopatra-creme','limestone',1.2,'c9b48f 0 dcccab .1 e6d9bd .5 efe5cf 1'],
 ['jerusalem-gold','stone-pore',1,'a67d48 0 c79f64 .14 d6b57d .45 e1c795 .78 ebd8b2 1'],
 ['moleanos','limestone',.9,'a99c86 0 c5baa3 .12 d1c7b1 .5 dfd7c5 1'],
 ['mocca-creme-fine-grain','limestone',.8,'b6a180 0 cbb897 .12 d7c7a8 .5 e3d6bc 1'],
 ['thala-beige','limestone-shell',1,'ae9a7a 0 c8b595 .16 d6c5a7 .5 e4d8c0 1'],
 ['ceppo','stone-pore',1.5,'6b5a44 0 a08c6d .2 bfae90 .45 d3c5a9 .74 e6dcc6 1'],
 ['gris-pulpis','marble-quiet',1,'e0dad0 0 c5bcb0 .025 8f857a .06 82786d .4 92887c .8 a39a8e 1'],
 ['marron-emperador','marble-net',1.05,'2a1b14 0 432d21 .34 5a3f2f .68 7f6250 .87 d8c3a4 1'],
 ['emperador-dark-turco','marble-net',1,'2f2019 0 4a352a .36 624a3b .7 8d7462 .88 dccbb3 1'],
 ['emperador-light-turco','marble-net',1.15,'6d5441 0 8b6e56 .34 a48871 .68 c2ab94 .88 eadfcd 1'],
 ['new-port-saint-laurent','marble-net',1.3,'150f0c 0 281c15 .42 3a291e .76 a8783c .93 e3d0ae 1'],
 ['sahara-black','marble-net',1.25,'0b0b0b 0 161616 .46 232221 .8 a57f45 .945 eadfca 1'],
 ['nero-marquina','marble-net',1.35,'060606 0 0f0f10 .5 191a1b .85 8d8e8f .955 f0efec 1'],
 ['portoro-silver','travertine-fine',1.4,'08080a 0 111113 .55 202123 .8 7e8082 .93 dfdfdc 1'],
 ['grigio-carnico','marble-breccia',1.4,'191b1d 0 2b2e31 .42 3f4346 .74 9a9d9e .9 ecebe7 1'],
 ['indian-black-limestone','limestone',1,'151718 0 232627 .2 2e3132 .6 3f4344 .97 8d9090 1'],
 ['silk-georgette-light','travertine-soft',.8,'8c8880 0 a29d94 .25 b0aba1 .6 c4bfb4 1'],
 ['rojo-alicante','marble-thread',1.2,'efe2d6 0 cf9a84 .035 7f3423 .08 94432f .4 a8553e .75 bd6e54 1'],
 ['rosa-perlino','limestone-shell',1.2,'a9796a 0 c79c8b .14 d8b4a3 .5 e6cbbb 1'],
 ['rosso-asiago','marble-breccia',.9,'5f2f28 0 86463a .28 a4604f .6 bb7d69 .86 d5a995 1'],
 // Travertine
 ['travertin-romano-classico,travertin-beige-v-c','travertine-soft',1,'a68c68 0 c4ab86 .14 d5c0a0 .42 e2d2b6 .75 eee3cf 1'],
 ['travertin-striato','travertine-fine',1,'9f8765 0 bea683 .16 d1bc9b .45 dfcfb2 .76 ece1cd 1'],
 ['travertin-chiaro,travertin-navona','travertine-soft',1.1,'bda584 0 d6c3a5 .14 e3d4ba .45 eee4d0 1'],
 ['travertin-beige-c-c','stone-pore',1.05,'a58b68 0 c5ad89 .14 d6c2a2 .44 e3d3b8 .78 eee3cf 1'],
 ['travertin-giallo-persia,giallo-noce','travertine-band',1,'7d5522 0 ad7d39 .2 c99c54 .46 dcb87a .74 eed8aa 1'],
 ['travertin-noce-v-c-romano','travertine-fine',1,'543b28 0 77573d .2 92704f .48 ab8a68 .76 c9ae8d 1'],
 ['storm-noce','stone-pore',1.1,'563f2d 0 7b5f47 .18 947659 .46 ab8e70 .78 c8b094 1'],
 ['travertin-golden-walnut-c-c','stone-pore',1.1,'6b4c2b 0 98733f .18 b28d56 .46 c6a470 .78 dcc296 1'],
 ['travertin-rosso-persia','travertine-band',1,'612a1b 0 8f4630 .2 ad6348 .48 c38166 .76 dcab93 1'],
 ['travertin-silver-iran-v-c','travertine-band',1,'55504a 0 7e7870 .2 9b958c .48 b5b0a6 .76 d4d0c6 1'],
 ['travertin-titanium','travertine-fine',1,'4d4d4c 0 727271 .2 8e8e8b .48 a8a8a3 .76 c8c7c0 1'],
 // Sandstone
 ['obernkirchener-sandstein','sandstone',1,'93886f 0 b3a78c .16 c2b79c .5 cec4ac .82 ded6c2 1'],
 ['mainsandstein-rot','sandstone',1,'63362b 0 81493b .16 92574a .5 a1675a .82 b8857a 1'],
 ['pietra-serena','sandstone',.9,'54595b 0 6a7072 .18 788082 .5 868d8e .82 9ca2a1 1'],
 ['pietra-di-tahir','sandstone',.95,'878781 0 a1a19b .16 b0b0a9 .5 bebdb6 .82 cfcdc6 1'],
 ['lyon-grey','sandstone',.95,'484a4b 0 5e6061 .18 6d6f70 .5 7c7e7e .82 929393 1'],
 ['desert-stone','sandstone',1,'6e3d28 0 985b3f .16 ae7051 .5 bf8465 .82 d3a184 1'],
 ['pietra-dorata-toscana-2','sandstone-band',.7,'93713f 0 b49058 .2 c6a470 .55 d6b98a .85 e5cfa9 1'],
 ['santa-fiora-venata','sandstone-band',1.2,'857661 0 a3947c .2 b4a68e .55 c3b7a0 .85 d5cbb7 1'],
 ['indian-teak','sandstone-band',.9,'744a22 0 a1743f .2 bd9158 .52 d0a970 .82 e4c795 1'],
 ['tobacco','sandstone-band',.9,'5d3a1c 0 906031 .2 b98a4e .5 d2ab71 .8 e6cb99 1'],
 ['rainbow','sandstone-band',1.1,'6d3130 0 9b5a4a .18 c79871 .42 dcbf97 .66 b98d92 .84 efe2ca 1'],
 ['purple-wood','sandstone-band',.6,'755b5c 0 92777a .22 a68d8e .55 b9a2a1 .85 cebab6 1'],
 ['wenge-gebandert-v-c','sandstone-band',.6,'3f332f 0 5a4a45 .24 6d5c56 .55 7f6e67 .85 98887f 1'],
 ['wenge-gewolkt-c-c','sandstone-band',1.6,'43372f 0 5b4c45 .24 6e5e57 .55 80706a .85 978981 1'],
 // Quartzite
 ['taj-mahal','quartzite',1,'b9986a 0 d2b88f .1 e2d2b6 .32 ebe0cb .65 f3ecde 1'],
 ['mont-blanc-calacatta,super-white-calacatta','marble-soft',1.4,'858a8d 0 b0b3b4 .16 d5d6d4 .4 e9e8e4 .7 f4f3ef 1'],
 ['branco-quarzit','quartzite',1,'a9abab 0 cccdcb .14 dfdfdc .42 ecebe7 .72 f5f4f1 1'],
 ['luna-wave','travertine-soft',1.4,'b49a78 0 d3c1a6 .16 e3d9c7 .45 eee8dc .78 f5f1e8 1'],
 ['rosa-quarzit-chiaro','quartzite',1,'b98379 0 d2a499 .14 dfbbb0 .45 e9cfc5 .75 f3e3db 1'],
 ['azul-macaubas','travertine-soft',1.5,'4a7398 0 7da2bf .2 a8c0d1 .5 cbd6db .8 e8e9e5 1'],
 ['azul-imperial','quartzite',1.05,'2c3c66 0 47598a .2 6b7da8 .48 96a3c2 .74 dcd6cf .95 efe6d3 1'],
 ['caribbean-blue','quartzite',1,'404c57 0 5d6b77 .2 798793 .5 98a4ac .78 c0c7ca 1'],
 ['alta-quarzit','slate',1.2,'3f4744 0 5b6460 .25 707974 .56 878f89 .84 a9afa8 1'],
 ['oppdal-quarzit','slate',1.2,'555a5c 0 73787a .25 8a8f90 .56 a1a5a5 .84 c0c3c1 1'],
 ['san-bernardino-silber','gneiss',1.1,'5b6061 0 7f8484 .26 9b9f9e .56 b7bab7 .84 e0dfd8 1'],
 ['anthrazit-black','gabbro',1.2,'131416 0 1f2123 .25 2a2d2f .58 393c3f .88 585c5e 1'],
 ['belvedere','migmatite',1.5,'0b0b0b 0 161615 .5 252422 .74 8d7a5c .88 e3d9c5 .97 f3efe6 1'],
 ['tropical-storm','migmatite',1.6,'08090a 0 131415 .52 222324 .76 8a7248 .88 e6e1d6 .97 f5f3ee 1'],
 ['patagonia','pegmatite',1,'17120f 0 5a3f28 .1 b18d5d .22 d9cdb6 .42 ebe5d8 .72 f7f4ec 1',{translucent:true}],
 ['verde-ming','marble-soft',1.05,'2c5a48 0 5c8f77 .22 8fb7a0 .5 bcd4c2 .78 e6ede2 1'],
 ['tannoti-velvet-green','marble-net',1.1,'16211a 0 27382c .36 3a4e3d .7 687c65 .89 d5dccd 1'],
 // Slate and schist
 ['mustang-schiefer,iron-black','slate',1,'1b1d1e 0 282b2c .28 323637 .6 3f4344 .88 585d5e 1'],
 ['porto-schiefer','slate',1,'252a2e 0 343a3f .28 3f464b .6 4d555a .88 687075 1'],
 ['otta-phyllit-pillarguri','slate',1,'191c1d 0 272b2c .32 323738 .64 434949 .9 7f8483 1'],
 ['titanium-black-extra','slate',1.1,'0f1011 0 1b1c1d .3 292a2b .6 45433f .86 8f8672 1'],
 ['anden-phyllit-matrix','onyx-fine',.9,'1e2022 0 35383b .25 4e5255 .52 6f7376 .78 a4a7a8 1'],
 ['bambui-grey-slate','slate',1,'4a524d 0 5d6660 .28 6a736c .6 78817a .88 90988f 1'],
 ['bambui-purple-slate','slate',1,'422f33 0 563f43 .28 634a4e .6 715659 .88 8a6e6f 1'],
 ['green-witch-slate','slate',1.6,'4b3f47 0 5d5458 .24 636a60 .5 717a6b .8 8c9483 1'],
 ['fevi-stone','slate',1.2,'40261b 0 633b28 .26 7f5036 .55 986849 .83 b68a67 1'],
 ['multicolor-schiefer','slate',1.7,'3f4547 0 58605f .22 6f7466 .44 95795a .66 b47a48 .84 c9b28b 1'],
 ['golden-lightning','migmatite',1.3,'141a12 0 2b3623 .3 48532f .56 80763d .78 cdb469 .94 e8d79b 1'],
 // Onyx
 ['onyx-sultan','onyx-wave',1,'4b3a22 0 8a6331 .16 c39a52 .38 e2c98e .62 f2e8cd .85 f8f3e4 1',{translucent:true}],
 ['onyx-arco-iris','onyx-swirl',1,'6b3416 0 a85f26 .18 d0913f .42 e7bd6e .68 f3e0ae 1',{translucent:true}],
 ['onyx-vulcano','onyx-swirl',1,'4e130d 0 8a2a19 .22 b85133 .46 d99570 .7 f3e2cc 1',{translucent:true}],
 ['onyx-fantastico','onyx-swirl',1,'5a2415 0 95492b .2 c08a5d .42 dcc39e .66 f2ead9 1',{translucent:true}],
 ['onyx-fuoco','onyx-swirl',1.1,'59200f 0 9d421a .2 cd7330 .44 e6a964 .7 f6dfb4 1',{translucent:true}],
 ['onyx-turchese','onyx-wave',1,'1f4a45 0 3f8177 .2 7db3a4 .44 b5cfae .66 dcc58c .85 f0e9d2 1',{translucent:true}],
 ['onyx-verde-pakistan-light','onyx-fine',1,'6f8f63 0 98b388 .2 b9cea6 .5 d6e2c5 .8 eef2e2 1',{translucent:true}],
 ['onice-glaciale','onyx-fine',1.1,'7f8f99 0 a5b3ba .2 c4ced2 .5 dde3e4 .8 f1f3f2 1',{translucent:true}],
 ['onyx-gunsmoke','onyx-wave',1,'262525 0 4a4744 .22 74706a .48 a09a90 .74 d3ccbf 1',{translucent:true}],
 ['onyx-noisette','onyx-fine',1,'6b4a30 0 957050 .2 b8946f .5 d3b695 .8 eadac3 1',{translucent:true}],
 ['onyx-fantasia-c-c,onyx-schiuma','onyx-swirl',1.2,'93806a 0 bba98f .2 d6c8b0 .5 e8dfcd .8 f5f0e5 1',{translucent:true}],
];

export const stoneLooks:Record<string,StoneLook>={};
for(const[keys,structure,scale,ramp,extra]of rows)for(const key of keys.split(','))stoneLooks[key]={structure,scale,ramp,...extra};

export type RampStop=[position:number,rgb:[number,number,number]];
export function parseRamp(ramp:string):RampStop[]{
 const parts=ramp.trim().split(/\s+/),stops:RampStop[]=[];
 for(let i=0;i+1<parts.length;i+=2){const hex=parts[i]!;stops.push([Number(parts[i+1]),[0,2,4].map(at=>parseInt(hex.slice(at,at+2),16)) as [number,number,number]]);}
 return stops;
}
export function rampColor(stops:RampStop[],at:number):[number,number,number]{
 if(at<=stops[0]![0])return stops[0]![1];
 for(let i=1;i<stops.length;i++){const[b,to]=stops[i]!,[a,from]=stops[i-1]!;if(at<=b){const t=(at-a)/Math.max(1e-6,b-a);return from.map((v,k)=>v+(to[k]!-v)*t) as [number,number,number];}}
 return stops.at(-1)![1];
}
const hex2=(value:number)=>Math.round(Math.max(0,Math.min(255,value))).toString(16).padStart(2,'0');
/** Mean colour of the stone; structure maps have an even brightness distribution. */
export function rampAverage(ramp:string):string{
 const stops=parseRamp(ramp),sum=[0,0,0];for(let i=0;i<64;i++)rampColor(stops,(i+.5)/64).forEach((v,k)=>{sum[k]!+=v/64;});
 return'#'+sum.map(hex2).join('');
}
/** Derives a plausible ramp when only one colour is known (own stone, unnamed supplier). */
export function rampFromColor(color:string,contrast=.3):string{
 const rgb=[1,3,5].map(at=>parseInt(color.slice(at,at+2),16)),shade=(factor:number)=>rgb.map(v=>hex2(v*factor)).join(''),tint=(amount:number)=>rgb.map(v=>hex2(v+(255-v)*amount)).join('');
 return`${shade(1-contrast*1.6)} 0 ${shade(1-contrast*.7)} .2 ${shade(1)} .55 ${tint(contrast*.35)} .82 ${tint(contrast*.8)} 1`;
}

/** What a material record shows: a named trade stone, an own colour, a colour word, or an honest "unknown". */
export type ResolvedLook={known:boolean;key:string|null;look:StoneLook;color:string;origin:'stone'|'own_colour'|'name'|'colour_word'|'unknown'};
export const UNKNOWN_LOOK_COLOR='#d0ccc3';
const slug=(value:string)=>value.toLowerCase().replace(/·.*$/,'').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const colourWords:Array<[RegExp,string]>=[
 [/belgisch|belgian[- ]blue|blue[- ]limestone|blaustein|bluestone|petit granit/,'#3e4548'],
 [/nero|black|schwarz|impala|anthrazit|preto|belvedere|devil|assolut|absolute|graphit|basalt|dunkel/,'#26292a'],
 [/rot\b|rosso|rosa|\bred\b|multicolou?r/,'#b57f70'],[/green|verde|grün|gruen/,'#5d6f5c'],[/azul|blue|blau|turchese/,'#6f8798'],
 [/braun|brown|marrone|mocca|mokka/,'#7d6150'],[/bianco|branco|white|weiß|weiss|carrara|mont blanc|statuario|calacatta|thassos|sivec/,'#ebeae6'],
 [/grau|grey|gray|grigio|silber|silver|argento/,'#9a9e9c'],[/crema|marfil|cream|beige|gelb|giallo|yellow|botticino/,'#d9cbb1'],
];
const familyStructure:Record<string,[structure:string,scale:number]>={granit:['granite-medium',1],marmor:['marble-vein',1],onyx:['onyx-wave',1],quarzit:['quartzite',1],travertin:['travertine-soft',1],kalkstein:['limestone',1],sandstein:['sandstone',1],schiefer:['slate',1]};
const familyColour:Record<string,string>={travertin:'#d9cbb1',schiefer:'#4f585b'};
/** Trade names differ in order and additions; a hit needs every significant word of the shorter name. */
function stoneByName(name:string):string|null{
 const wanted=slug(name);if(!wanted)return null;if(stoneLooks[wanted])return wanted;
 const words=wanted.split('-').filter(word=>word.length>2);if(!words.some(word=>word.length>4))return null;
 let best:string|null=null;for(const key of Object.keys(stoneLooks)){const own=key.split('-').filter(word=>word.length>2),short=own.length<=words.length?own:words,long=short===own?words:own;
  if((short.length>1||short[0]!.length>5&&long.length===1||long[0]===short[0]&&short.length===1&&!genericNames.has(short[0]!))&&short.every(word=>long.includes(word))&&(!best||key.length<best.length))best=key;}
 return best;
}
const genericNames=new Set(['bianco','calacatta','onyx','padang','travertin','travertine','granit','marmor','marble','granite','azul','verde','rosso','porto','super','silver','indian','imperial','multicolor','jura']);
export function resolveStoneLook(material:any):ResolvedLook{
 const p=material?.properties??{},key=String(p.sourceKey??''),family=String(p.family??'').toLowerCase(),named=(stone:string,origin:ResolvedLook['origin']):ResolvedLook=>({known:true,key:stone,look:stoneLooks[stone]!,color:rampAverage(stoneLooks[stone]!.ramp),origin});
 const [structure,scale]=familyStructure[family]??['stone-pore',1],plain=(color:string,origin:ResolvedLook['origin'],known=true):ResolvedLook=>({known,key:null,look:{structure,scale,ramp:rampFromColor(color,origin==='unknown'?.12:.28),...(family==='onyx'?{translucent:true}:{})},color,origin});
 const explicit=[p.color,p.colour,p.appearance?.color].find(value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value));if(explicit)return plain(explicit,'own_colour');
 if(stoneLooks[key])return named(key,'stone');
 for(const name of[material?.name,...(Array.isArray(p.aliases)?p.aliases:[])])if(typeof name==='string'){const hit=stoneByName(name);if(hit)return named(hit,'name');}
 const words=[material?.name,key,p.colour,p.color_name].filter(Boolean).join(' ').toLowerCase(),tone=colourWords.find(([pattern])=>pattern.test(words))?.[1]??familyColour[family];
 return tone?plain(tone,'colour_word'):plain(UNKNOWN_LOOK_COLOR,'unknown',false);
}

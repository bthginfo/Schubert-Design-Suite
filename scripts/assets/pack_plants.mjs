/**
 * Prepares the plants of the 3D surroundings from Poly Haven models (CC0 1.0). Only needed to rebuild the files.
 *
 * Input: <source>/<id>/<id>.gltf with its textures (glTF, 1K) as offered on polyhaven.com/a/<id>. For periwinkle_plant
 * the separate opacity map has to be merged into the alpha channel of the colour picture first.
 * Tools, not part of the application: @gltf-transform/core, /extensions, /functions 4.x, meshoptimizer, sharp.
 *
 *   node scripts/assets/pack_plants.mjs <source> apps/web/static/planning-materials/plants
 *
 * Afterwards enter the printed hash and size in apps/web/src/lib/studio3d/library.json.
 */
import {createHash} from 'node:crypto';import {readFile} from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,prune,quantize,simplify,textureCompress,weld} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';
const [,,source,target]=process.argv;if(!source||!target)throw Error('Usage: pack_plants.mjs <source> <target>');
const plan={
 groundcover:{model:'shrub_sorrel_01',ratio:1,error:0,texture:512},
 periwinkle:{model:'periwinkle_plant',ratio:.3,error:.01,texture:512,cutout:true},
 fern:{model:'fern_02',ratio:1,error:0,texture:512},
 gazania:{model:'flower_gazania',ratio:.7,error:.004,texture:512,cutout:true},
 potted:{model:'potted_plant_02',ratio:.35,error:.004,texture:1024},
};
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);await MeshoptSimplifier.ready;
for(const[id,options]of Object.entries(plan)){
 const document=await io.read(`${source}/${options.model}/${options.model}.gltf`);
 for(const material of document.getRoot().listMaterials()){material.setOcclusionTexture(null);if(options.cutout)material.setAlphaMode('MASK');}
 const steps=[dedup(),weld()];if(options.ratio<1)steps.push(simplify({simplifier:MeshoptSimplifier,ratio:options.ratio,error:options.error,lockBorder:false}));
 steps.push(textureCompress({encoder:sharp,targetFormat:'webp',resize:[options.texture,options.texture],quality:78}),prune(),quantize({quantizePosition:14,quantizeNormal:8,quantizeTexcoord:12}));
 await document.transform(...steps);const path=`${target}/${id}.glb`;await io.write(path,document);const bytes=await readFile(path);
 console.log(id,bytes.length,createHash('sha256').update(bytes).digest('hex'));
}

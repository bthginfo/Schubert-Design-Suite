import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
/**
 * Pictures inside a model file are read through image elements. The security policy of the suite
 * forbids fetching them a second time, which would leave every model without its surface.
 */
export const modelLoader=()=>new GLTFLoader().register(parser=>{(parser as unknown as {textureLoader:THREE.Loader}).textureLoader=new THREE.TextureLoader((parser as unknown as {options:{manager:THREE.LoadingManager}}).options.manager);return{name:'schubert-image-elements'};});

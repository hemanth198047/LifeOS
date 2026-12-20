// Shrinks a GLB avatar for the web. Install once: npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, meshopt, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.argv[2]);
const KEEP = new Set(['eyeBlinkLeft','eyeBlinkRight','eyeLookInLeft','eyeLookInRight','eyeLookOutLeft','eyeLookOutRight','eyeLookUpLeft','eyeLookUpRight','eyeLookDownLeft','eyeLookDownRight','eyeWideLeft','eyeWideRight','eyeSquintLeft','eyeSquintRight','jawOpen','mouthClose','mouthFunnel','mouthPucker','mouthSmileLeft','mouthSmileRight','mouthFrownLeft','mouthFrownRight','browInnerUp','browDownLeft','browDownRight','browOuterUpLeft','browOuterUpRight','cheekSquintLeft','cheekSquintRight','viseme_aa','viseme_E','viseme_I','viseme_O','viseme_U','viseme_PP','viseme_FF','viseme_SS','viseme_DD','viseme_kk','viseme_nn','viseme_TH','viseme_RR','viseme_CH','viseme_sil','mouthOpen','mouthSmile']);
let removed = 0;
for (const mesh of doc.getRoot().listMeshes()) {
  const names = mesh.getExtras()?.targetNames ?? []; const keepIdx = names.map((n, i) => KEEP.has(n) ? i : -1).filter((i) => i >= 0);
  mesh.setExtras({ ...mesh.getExtras(), targetNames: keepIdx.map((i) => names[i]) });
  mesh.setWeights(keepIdx.map(() => 0));
  for (const prim of mesh.listPrimitives()) { const t = prim.listTargets(); t.forEach((tg, i) => { if (!keepIdx.includes(i)) { prim.removeTarget(tg); removed++; } }); }
}
console.log('removed targets', removed);
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(process.argv[3], doc);

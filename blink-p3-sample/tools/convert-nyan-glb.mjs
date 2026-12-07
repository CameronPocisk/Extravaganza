import fs from 'node:fs';
import path from 'node:path';

const input = path.resolve('models/nyan-cat/source/Nyan Cat.glb');
const output = path.resolve('models/nyan-cat/converted');
fs.mkdirSync(output, { recursive: true });
const glb = fs.readFileSync(input);
if (glb.toString('ascii', 0, 4) !== 'glTF') throw new Error('Not a GLB file');
const jsonLength = glb.readUInt32LE(12);
const doc = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength));
const binOffset = 20 + jsonLength + 8;
const bin = glb.subarray(binOffset, binOffset + doc.buffers[0].byteLength);

function accessor(index) {
  const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
  const types = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const components = types[a.type], bytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  const read = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType];
  const stride = view.byteStride || components * bytes, start = (view.byteOffset || 0) + (a.byteOffset || 0);
  const values = new Array(a.count);
  for (let i = 0; i < a.count; i++) {
    values[i] = [];
    for (let c = 0; c < components; c++) values[i].push(bin[read](start + i * stride + c * bytes));
  }
  return values;
}
const ident = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function localMatrix(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  const x2=x+x,y2=y+y,z2=z+z, xx=x*x2,xy=x*y2,xz=x*z2, yy=y*y2,yz=y*z2,zz=z*z2, wx=w*x2,wy=w*y2,wz=w*z2;
  return [(1-yy-zz)*sx,(xy+wz)*sx,(xz-wy)*sx,0,(xy-wz)*sy,(1-xx-zz)*sy,(yz+wx)*sy,0,(xz+wy)*sz,(yz-wx)*sz,(1-xx-yy)*sz,0,tx,ty,tz,1];
}
function point(m, p, w=1) { return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12]*w,m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13]*w,m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]*w]; }
function normal(m, n) {
  const a=m[0],b=m[4],c=m[8],d=m[1],e=m[5],f=m[9],g=m[2],h=m[6],i=m[10];
  const A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,D=c*h-b*i,E=a*i-c*g,F=b*g-a*h,G=b*f-c*e,H=c*d-a*f,I=a*e-b*d,det=a*A+b*B+c*C||1;
  const v=[(A*n[0]+D*n[1]+G*n[2])/det,(B*n[0]+E*n[1]+H*n[2])/det,(C*n[0]+F*n[1]+I*n[2])/det],len=Math.hypot(...v)||1;
  return v.map(x=>x/len);
}

const lines=['# Converted from Nyan Cat.glb','mtllib NyanCat.mtl'];
let vBase=1, vtBase=1, vnBase=1;
const materials=new Set();
function visit(nodeIndex, parent) {
  const node=doc.nodes[nodeIndex], world=multiply(parent,localMatrix(node));
  if (node.mesh !== undefined) for (const primitive of doc.meshes[node.mesh].primitives) {
    if (primitive.mode !== undefined && primitive.mode !== 4) continue;
    const pos=accessor(primitive.attributes.POSITION), uv=primitive.attributes.TEXCOORD_0===undefined?pos.map(()=>[0,0]):accessor(primitive.attributes.TEXCOORD_0);
    const nor=primitive.attributes.NORMAL===undefined?pos.map(()=>[0,1,0]):accessor(primitive.attributes.NORMAL);
    const indices=primitive.indices===undefined?pos.map((_,i)=>i):accessor(primitive.indices).flat();
    const material=primitive.material===undefined?0:primitive.material, name=`material_${material}`; materials.add(material);
    lines.push(`usemtl ${name}`);
    for (const p of pos) lines.push(`v ${point(world,p).join(' ')}`);
    for (const t of uv) lines.push(`vt ${t[0]} ${t[1]}`);
    for (const n of nor) lines.push(`vn ${normal(world,n).join(' ')}`);
    for (let i=0;i+2<indices.length;i+=3) {
      const corners=indices.slice(i,i+3).map(k=>`${vBase+k}/${vtBase+k}/${vnBase+k}`);
      lines.push(`f ${corners.join(' ')}`);
    }
    vBase+=pos.length; vtBase+=uv.length; vnBase+=nor.length;
  }
  for (const child of node.children||[]) visit(child,world);
}
for (const root of doc.scenes[doc.scene||0].nodes) visit(root,ident());

const textureSources = new Map();
for (const index of materials) {
  const material=doc.materials[index], textureIndex=material?.pbrMetallicRoughness?.baseColorTexture?.index;
  const source=textureIndex===undefined?undefined:doc.textures[textureIndex]?.source;
  lines.push(`newmtl material_${index}`, 'Kd 1 1 1');
  if (source !== undefined) {
    if (!textureSources.has(source)) {
      const image=doc.images[source], view=doc.bufferViews[image.bufferView], ext=image.mimeType==='image/jpeg'?'jpg':'png';
      const filename=`texture_${source}.${ext}`, bytes=bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength);
      fs.writeFileSync(path.join(output,filename),bytes); textureSources.set(source,filename);
    }
    lines.push(`map_Kd ${textureSources.get(source)}`);
  }
  lines.push('');
}
fs.writeFileSync(path.join(output,'NyanCat.obj'),lines.slice(0,2).concat(lines.slice(2).filter(x=>!x.startsWith('newmtl ')&&!x.startsWith('Kd ')&&!x.startsWith('map_Kd '))).join('\n')+'\n');
// Keep material definitions in the MTL, separate from geometry in the OBJ.
const mtl=[];
for (const index of materials) {
  const textureIndex=doc.materials[index]?.pbrMetallicRoughness?.baseColorTexture?.index;
  const source=textureIndex===undefined?undefined:doc.textures[textureIndex]?.source;
  mtl.push(`newmtl material_${index}`,'Kd 1 1 1');
  if(source!==undefined) mtl.push(`map_Kd ${textureSources.get(source)}`);
  mtl.push('');
}
fs.writeFileSync(path.join(output,'NyanCat.mtl'),mtl.join('\n'));
console.log(`Wrote ${vBase-1} vertices from ${materials.size} materials to ${output}`);

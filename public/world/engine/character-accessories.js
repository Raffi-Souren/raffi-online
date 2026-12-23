/** Original small carried objects. Grip is the origin; the object hangs below it. A crate rests on both hands, in front. */
import * as THREE from 'three'

export function createCharacterAccessory(kind) {
  if(!['records','groceries','parcel','phone','crate'].includes(kind))return null
  const positions=[],normals=[],colors=[]
  function add(geometry,color,x=0,y=0,z=0,rotateZ=0){
    geometry.rotateZ(rotateZ);geometry.translate(x,y,z)
    const mesh=geometry.index?geometry.toNonIndexed():geometry,p=mesh.getAttribute('position'),n=mesh.getAttribute('normal'),c=new THREE.Color(color)
    for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(c.r,c.g,c.b)}
    if(mesh!==geometry)mesh.dispose();geometry.dispose()
  }
  const box=(w,h,d,color,x,y,z=0)=>add(new THREE.BoxGeometry(w,h,d),color,x,y,z)
  function handles(width,depth,color){for(const z of[-depth/2,depth/2]){for(const side of[-1,1])box(.018,.22,.018,color,side*width/2,-.12,z);box(width+.018,.018,.018,color,0,-.009,z)}}
  if(kind==='phone'){
    box(.079,.153,.013,'#223342',0,0)
    box(.069,.137,.002,'#96e8f5',0,0,-.007)
    box(.025,.023,.003,'#101827',-.02,.054,.007)
  }else if(kind==='records'){
    box(.30,.32,.105,'#bbaa79',0,-.38)
    handles(.20,.085,'#716449')
    // A square sleeve protrudes from the canvas opening; it is not a branded cover.
    box(.27,.29,.016,'#334f5a',0,-.33,.009)
    box(.085,.085,.003,'#d7a35e',.04,-.325,-.002)
  }else if(kind==='groceries'){
    box(.28,.34,.18,'#b58b56',0,-.39)
    handles(.16,.13,'#785c39')
    box(.085,.20,.075,'#dee4d0',-.065,-.225,.015)
    add(new THREE.CylinderGeometry(.034,.034,.22,6,1),'#bb7941',.07,-.19,.02,-.12)
  }else if(kind==='crate'){
    // The same milk crates as the pallet and the cellar hatch (gen/odettes.js), bottles in.
    const z=.12,color='#4b7394'
    box(.38,.03,.34,color,0,.015,z)
    for(const y of [.09,.24]){for(const side of[-1,1]){box(.38,.045,.02,color,0,y,z+side*.16);box(.02,.045,.3,color,side*.18,y,z)}}
    for(const a of[-1,1])box(.34,.09,.012,'#3c5f7b',0,.165,z+a*.155)
    for(let i=0;i<4;i++){const x=(i%2-.5)*.17,q=z+(i<2?-.07:.07);box(.075,.2,.075,'#f4f1e6',x,.14,q);box(.04,.045,.04,i%3?'#b3402f':'#d9a93c',x,.262,q)}
  }else{
    box(.34,.23,.25,'#ad7e4b',0,-.115)
    box(.052,.001,.251,'#dcc390',0,-.001)
    box(.052,.231,.001,'#dcc390',0,-.115,.126)
    box(.115,.065,.001,'#e4dec9',.08,-.112,.127)
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeBoundingBox();geometry.computeBoundingSphere()
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92}),mesh=new THREE.Mesh(geometry,material),group=new THREE.Group()
  mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);group.name='character-accessory:'+kind;group.userData.accessory=true;group.userData.kind=kind;group.userData.bothHands=kind==='crate';group.userData.triangles=positions.length/9
  group.dispose=()=>{geometry.dispose();material.dispose();group.removeFromParent();group.clear()}
  return group
}

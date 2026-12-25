/** Original small carried objects. Grip is the origin; the object hangs below it. A crate rests on both hands, in front. */
import * as THREE from 'three'

export function createCharacterAccessory(kind) {
  if(!['records','groceries','parcel','phone','crate','envelope'].includes(kind))return null
  const {add,box,finish}=assemble()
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
  }else if(kind==='envelope'){
    // Manila, too big for a pocket, with Bea's red stamp over the flap.
    box(.33,.23,.012,'#ecd6a0',0,-.115)
    for(const side of[-1,1])add(new THREE.BoxGeometry(.175,.007,.0145),'#b8965a',side*.0815,-.052,0,side*.42)
    add(new THREE.CylinderGeometry(.03,.03,.02,9).rotateX(Math.PI/2),'#c22f28',0,-.092)
    box(.1,.018,.0135,'#5d5140',-.07,-.185)
  }else{
    box(.34,.23,.25,'#ad7e4b',0,-.115)
    box(.052,.001,.251,'#dcc390',0,-.001)
    box(.052,.231,.001,'#dcc390',0,-.115,.126)
    box(.115,.065,.001,'#e4dec9',.08,-.112,.127)
  }
  const group=finish('character-accessory:'+kind)
  group.userData.accessory=true;group.userData.kind=kind;group.userData.bothHands=kind==='crate'
  return group
}

/**
 * Something for the head: `y` is where it sits above the head bone, `w` and
 * `d` half the head under it. Unlike a carried thing it is worn, so it goes
 * on the bone itself and nods when they do.
 */
export function createHat({kind,y,w,d}){
  const {add,finish}=assemble(),round=(top,bottom,height,at,color,seg=14)=>add(new THREE.CylinderGeometry(top,bottom,height,seg,1).scale(w,1,d),color,0,at+height/2)
  if(kind==='doorman'){
    round(1.02,1.04,.042,0,'#1d2023');round(1.07,1.05,.012,.03,'#d9a441');round(1.36,1.04,.05,.042,'#8f2a2b');round(1.02,1.36,.026,.092,'#a53433')
    // The peak, tipped down over a pair of eyes that miss very little.
    add(new THREE.CylinderGeometry(1,1,.01,10,1,false,-Math.PI/2,Math.PI).scale(w*.98,1,d*.72).rotateX(.3).translate(0,.004,d*.74),'#15171a')
    add(new THREE.BoxGeometry(.034,.036,.012),'#e7b956',0,.05,d*1.2)
  }else if(kind==='porter'){
    round(.97,1,.08,0,'#8a2836');round(1.03,1.03,.012,.004,'#d9a441');round(.995,1.005,.01,.062,'#d9a441')
    round(.14,.16,.014,.08,'#e7b956',6)
  }else if(kind==='headphones'){
    // Over the ears for the take, never off for the coffee.
    const band=new THREE.TorusGeometry(1,.1,4,14,Math.PI);band.scale(w*1.1,.155,.11);add(band,'#23272d',0,.03)
    for(const side of[-1,1]){
      add(new THREE.CylinderGeometry(.044,.044,.03,10).rotateZ(Math.PI/2),'#23272d',side*(w*1.1+.012),.02)
      add(new THREE.CylinderGeometry(.028,.028,.012,8).rotateZ(Math.PI/2),'#e2704a',side*(w*1.1+.03),.02)
    }
  }else return null
  const hat=finish('hat:'+kind);hat.position.y=y
  return hat
}

/** One vertex-coloured mesh out of however many small solids. */
function assemble(){
  const positions=[],normals=[],colors=[]
  function add(geometry,color,x=0,y=0,z=0,rotateZ=0){
    geometry.rotateZ(rotateZ);geometry.translate(x,y,z)
    const mesh=geometry.index?geometry.toNonIndexed():geometry,p=mesh.getAttribute('position'),n=mesh.getAttribute('normal'),c=new THREE.Color(color)
    for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(c.r,c.g,c.b)}
    if(mesh!==geometry)mesh.dispose();geometry.dispose()
  }
  const box=(w,h,d,color,x,y,z=0)=>add(new THREE.BoxGeometry(w,h,d),color,x,y,z)
  function finish(name){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeBoundingBox();geometry.computeBoundingSphere()
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92}),mesh=new THREE.Mesh(geometry,material),group=new THREE.Group()
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);group.name=name;group.userData.triangles=positions.length/9
    group.dispose=()=>{geometry.dispose();material.dispose();group.removeFromParent();group.clear()}
    return group
  }
  return {add,box,finish}
}

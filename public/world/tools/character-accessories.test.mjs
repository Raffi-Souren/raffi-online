import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {createCharacterAccessory} from '../engine/character-accessories.js'
test('carried role objects hang below their grip and stay within150triangles/one draw',()=>{
 for(const kind of ['records','groceries','parcel']){
  const group=createCharacterAccessory(kind),bounds=new THREE.Box3().setFromObject(group)
  assert.ok(group.userData.triangles<=150,kind+' triangles '+group.userData.triangles)
  assert.equal(group.children.length,1);assert.equal(Array.isArray(group.children[0].material),false)
  assert.ok(bounds.max.y<=.001,kind+' extends above grip');assert.ok(bounds.min.y>=-.6);assert.ok(Math.abs(bounds.min.x+bounds.max.x)<.02)
  assert.ok(bounds.max.x-bounds.min.x<.4);assert.equal(group.children[0].material.roughness,.92)
  group.dispose();assert.equal(group.children.length,0)
 }
 assert.equal(createCharacterAccessory('unknown'),null)
})

test('a crate rests on both hands, in front, while the legs keep the walk they had',async()=>{
 const {readFile}=await import('node:fs/promises'),{GLTFLoader}=await import('../vendor/loaders/GLTFLoader.js'),{MeshoptDecoder}=await import('../vendor/utils/meshopt_decoder.module.js'),{createCarryPose}=await import('../engine/carry-pose.js')
 globalThis.self??=globalThis
 const crate=createCharacterAccessory('crate'),bounds=new THREE.Box3().setFromObject(crate),size=bounds.getSize(new THREE.Vector3())
 assert.ok(crate.userData.bothHands&&crate.userData.triangles<=260&&crate.children.length===1)
 assert.ok(Math.abs(bounds.min.y)<.001,'it sits on the hands');assert.ok(size.x<.42&&size.y<.32&&bounds.min.z>-.08,'and clear of the chest')
 assert.ok(!createCharacterAccessory('parcel').userData.bothHands)
 for(const lod of ['far','near']){
  const bytes=await readFile(new URL(`../assets/population/dev-${lod}.glb`,import.meta.url)),loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(parser=>({name:'test-texture',beforeRoot(){parser.loadTextureImage=()=>Promise.resolve(new THREE.Texture())}}))
  const {scene:model,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),''),mixer=new THREE.AnimationMixer(model),pose=createCarryPose(model)
  mixer.clipAction(animations.find(({name})=>name==='walk')).play()
  const at=name=>model.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  for(const time of [.1,.35,.6,.9])for(const yaw of [0,2.1]){
   model.rotation.y=yaw;mixer.setTime(time);model.updateMatrixWorld(true)
   const foot=at('foot_l'),rest=model.getObjectByName('upperarm_l').quaternion.clone()
   pose.update();model.updateMatrixWorld(true)
   const inverse=model.quaternion.clone().invert(),left=at('hand_l').applyQuaternion(inverse),right=at('hand_r').applyQuaternion(inverse),chest=at('spine_03').applyQuaternion(inverse)
   assert.ok(Math.abs(left.y-right.y)<.09,`${lod}: hands level (${left.y.toFixed(2)}, ${right.y.toFixed(2)})`)
   assert.ok(left.z-chest.z>.2&&right.z-chest.z>.2,'in front of the body')
   assert.ok(left.x-right.x>.12&&left.x-right.x<.5,`${lod}: under the crate, not through each other (${(left.x-right.x).toFixed(2)})`)
   assert.ok(left.y>.75&&left.y<1.3)
   assert.ok(at('foot_l').distanceTo(foot)<1e-6)
   pose.restore();assert.ok(model.getObjectByName('upperarm_l').quaternion.angleTo(rest)<1e-6)
  }
 }
})

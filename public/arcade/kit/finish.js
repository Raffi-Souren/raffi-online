// Build a small family of physical finishes. Batch by surface, but keep the
// baked lighting chart and the original dye of every panel, bolt and dial.
window.finishes = function (T, maps, lens, art, title, locations, count, depth) {
  const materials = new Map();
  // Match the fixed seats in the light bake. Register each screen's colour
  // when its artwork arrives. Both banks can then light a single tiled floor.
  const barZ = -1.89 - depth * Math.floor((count - 1) / locations.length);
  const seats = [], colours = [];
  if (lens.atmosphere) {
    for (let i = 0; i < count; i++) {
      const k = i % locations.length;
      const [x, z] = locations[k];
      seats.push(new T.Vector2(x - Math.sign(x) * (k < 2 ? .947 : .822),
        z + (k < 2 ? .54 : .34) - depth * Math.floor(i / locations.length)));
      colours.push(new T.Color());
    }
  }
  function enamel(key, style) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, ...style });
    const floor = key === 'floor',
      tube = key === 'tube';
    const variant = floor ? 'tile' : tube ? 'glass' : 'stock';
    mat.customProgramCacheKey = () => variant;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        incident: { value: maps.light },
        wear: { value: maps.wear },
        oil: { value: maps.oil },
        reflected: { value: lens.reflections },
        viewportSize: { value: lens.dimensions },
        pavement: { value: maps.tile },
        scuff: { value: maps.stoneN },
        seats: { value: seats },
        screens: { value: colours },
        barZ: { value: barZ },
      });
      shader.vertexShader =
        `attribute vec2 bake;
     varying vec2 atlas;
     varying vec3 metric;
     ` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
       #include <begin_vertex>
       atlas=bake;
       metric=(modelMatrix*vec4(transformed,1.)).xyz;
     `,
        );
      shader.fragmentShader =
        `
      varying vec2 atlas;
      varying vec3 metric;
      uniform sampler2D incident, wear, oil;
      uniform float barZ;
      ${floor ? 'uniform sampler2D reflected,pavement,scuff;uniform vec2 viewportSize;' : ''}
      ${floor && lens.atmosphere ? `uniform vec2 seats[${count}]; uniform vec3 screens[${count}];` : ''}
    ` +
        shader.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
       #include <roughnessmap_fragment>
       vec2 realUV=metric.xy+vec2(metric.z*.778,metric.z*.493);
       float patina=texture2D(wear,realUV*.914).r;
       float stains=texture2D(oil,realUV*2.04).r;
       roughnessFactor=clamp(roughnessFactor+(patina-.653)*.397+stains*.327,.075,.94);
       diffuseColor.rgb*=1.+(patina-.644)*.43-stains*.12;
       ${
         floor
           ? `
        vec2 u=metric.xz/.423;
        vec2 cell=floor(u), seam=min(fract(u),1.-fract(u));
        float mortar=smoothstep(.001,.018,min(seam.x,seam.y));
        vec3 tile=texture2D(pavement,u*.134).rgb;
        vec2 bump=texture2D(scuff,u*.21).rg-.5;
        float reflectance=texture2D(wear,u*.377).r;
        float shade=mod(cell.x+cell.y,2.);
        float mottling=fract(sin(dot(cell,vec2(4.3432,23.242)))*2853.91);
        float intensity=dot(tile,vec3(.3333));
        diffuseColor.rgb=vec3(.897,.852,.819)*(.064+intensity*.715)*mix(.439,1.16,shade)*(.754+mottling*.44)*mix(.58,1.,mortar);
        roughnessFactor=.295+stains*.16;
       `
           : ''
       }
     `,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `
       #include <emissivemap_fragment>
       ${
         tube
           ? `
         vec2 center=vEmissiveMapUv-.5;
         float tubeFade=smoothstep(.94,1.0,max(abs(center.x),abs(center.y))*2.);
         float scan=cos(vEmissiveMapUv.y*1507.96)*(1.-smoothstep(.32,.72,fwidth(vEmissiveMapUv.y)*240.));
         totalEmissiveRadiance*=1.00-.71*dot(center,center)+.087*scan-.33*tubeFade;
         totalEmissiveRadiance+=vec3(.006,.010,.018);
       `
           : ''
       }
     `,
          )
          .replace(
            '#include <lights_fragment_end>',
            `
       #include <lights_fragment_end>
       if(atlas.x>.00001){
         vec3 rgb=texture2D(incident,atlas).rgb;
         vec3 energy=(exp2(rgb*5.61470984)-1.)*(1./12.);
         reflectedLight.directDiffuse*=${lens.atmosphere ? '.14' : '.21'};
         reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*${lens.atmosphere ? '.069' : '.24'}+material.diffuseColor*energy*1.19;
         reflectedLight.indirectSpecular*=.68;
       }
       ${lens.atmosphere && !floor && !tube ? `
         // Broad bounce from the shades over the controls and the reading
         // lamp on the bar. Keep the far wall and the high ceiling dark.
         vec3 lamp=metric-vec3(.709,1.54,barZ-3.356);
         float warm=1./(1.+dot(lamp,lamp)*2.45);
         vec3 incoming=normalize(mat3(viewMatrix)*lamp);
         float lambert=max(0.,dot(normal,-incoming));
         float glint=max(0.,dot(reflect(incoming,normal),normalize(vViewPosition)));
         vec2 row=vec2(abs(metric.x)-1.37,metric.y-1.18);
         float booth=(1.-smoothstep(1.2,2.95,metric.z))*smoothstep(barZ-2.,barZ,metric.z)/(1.+dot(row,row)*2.1);
         vec3 bounce=mix(vec3(.104,.19,.26),vec3(.29,.16,.075),smoothstep(-.65,.65,metric.x));
         vec3 amber=warm*vec3(.98,.47,.161);
         reflectedLight.indirectDiffuse+=material.diffuseColor*(bounce*booth+amber*(.19+.96*lambert));
         reflectedLight.directSpecular+=amber*material.specularColor*pow(glint,23.)*3.6;
       ` : ''}
       ${floor && lens.atmosphere ? `
         vec3 spill=vec3(0.);
         float shadeBelow=0.;
         for(int i=0;i<${count};i++){
           vec2 d=metric.xz-seats[i];
           vec2 leg=abs(d)-vec2(.166);
           shadeBelow=max(shadeBelow,.72*exp(-dot(d,d)*10.)+.41*exp(-dot(leg,leg)*185.));
           vec2 pool=d+normalize(vec2(-seats[i].x,.68))*.26;
           float falloff=1./(1.+dot(pool,pool)*2.83);
           spill+=screens[i]*falloff*falloff;
         }
         vec2 stool=vec2(abs(metric.x-.035)-1.295,metric.z-(barZ-2.534));
         shadeBelow=max(shadeBelow,.84*exp(-dot(stool,stool)*10.));
         float dBar=metric.z-barZ+3.;
         float barGlow=1./(1.+dBar*dBar*3.);
         reflectedLight.indirectDiffuse+=material.diffuseColor*(.66*spill+vec3(.44,.19,.052)*barGlow);
         reflectedLight.indirectDiffuse*=1.-shadeBelow;
         reflectedLight.directDiffuse*=1.-shadeBelow;
       ` : ''}
       ${
         floor && lens.reflections
           ? `
         vec2 sampleAt=gl_FragCoord.xy/viewportSize;
         sampleAt.y=1.-sampleAt.y;
         float distanceFade=smoothstep(1.,9.,length(vViewPosition));
         sampleAt+=bump*vec2(.032,.054)+.0037*(reflectance-.63)+.002*vec2(mottling-.5,0.);
         float mip=clamp(2.08+distanceFade*1.37+log2(viewportSize.y/885.)+1.83*(reflectance-.668)+.82*(1.-mortar),.65,5.5);
         vec3 scatter=textureLod(reflected,sampleAt,mip).rgb;
         scatter=mix(scatter,textureLod(reflected,sampleAt,mip+1.66).rgb,.29);
         float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
         float gloss=(.084+edge*.49)*mortar*(.76+.56*mottling)*(1.4-reflectance*.88);
         totalEmissiveRadiance+=min(scatter,vec3(4.6))*gloss;
         reflectedLight.indirectSpecular*=.08;
         reflectedLight.directSpecular*=.31;
       `
           : ''
       }
     `,
          );
    };
    return mat;
  }
  const normal = (map, scale) => ({ normalMap: maps[map], normalScale: new T.Vector2(scale, scale) });
  function print(map, power, lit = false) {
    if (lit)
      return new T.MeshBasicMaterial({ map, color: new T.Color().setScalar(power), vertexColors: true });
    const m = enamel('print', { map, roughness: 0.55, metalness: 0.027 });
    if (power) {
      m.emissiveMap = map;
      m.emissive.setScalar(power);
    }
    return m;
  }
  function cabinet(p, i, poster, d, picture, logo, strip) {
    colours[i]?.set(p.color);
    const tube = enamel('tube', {
      color: 0x09090d,
      roughness: 0.221,
      metalness: 0.009,
      emissiveMap: poster,
      emissive: 0xffffff,
      emissiveIntensity: 0.938,
      envMapIntensity: 0.68,
    });
    const marquee = print(art.marquee(p, i, picture, d, logo, strip), 1.035, true);
    const side = print(art.jacket(p, i, picture, d, logo), 0.044);
    side.roughness = 0.314;
    const body = enamel('body', {
      color: d.paint,
      metalness: d.finish === 'alloy' ? 0.61 : 0.129,
      roughness: d.finish === 'satin' ? 0.532 : 0.247,
      ...normal('metal', 0.209),
    });
    const panel = print(art.panelArt(d, p), 0.06);
    panel.roughness = 0.317;
    const guide = print(art.guide(d), 0.095);
    return { tube, marquee, side, body, panel, guide };
  }
  function stock(key) {
    if (materials.has(key)) return materials.get(key);
    const [type, id] = key.split(':');
    let m;
    if (type === 'contact') {
      m = new T.MeshBasicMaterial({
        map: art.label('contact'), transparent: true, depthWrite: false, toneMapped: false,
        visible: !!lens.atmosphere,
      });
    } else if (type === 'glassPane') {
      m = new T.MeshStandardMaterial({
        color: 0x183451,
        metalness: 0.73,
        roughness: 0.116,
        transparent: true,
        opacity: 0.133,
        envMapIntensity: 2,
        depthWrite: false,
      });
    } else if (type === 'print') m = print(maps[id], 0.049);
    else if (type === 'lamp' || type === 'label') {
      const map =
        id === 'tiny'
          ? art.image({ title: 'Blue Loft', kind: 'game', color: '#9681d5' }, 2)
          : id === 'ad1'
            ? maps.club
            : id === 'ad2'
              ? maps.kobe
              : id === 'neon'
                ? art.sign(title)
                : id === 'retro'
                  ? art.image({ title: 'Borough GP', kind: 'game', color: '#ff616d' }, 0)
                  : art.label(id);
      const power =
        {
          neon: 3.08,
          retro: 0.97,
          monitor: 0.405,
          exchange: 1.7,
          push: 1.84,
          dialRadio: 1.81,
          redLamp: 1.54,
        }[id] ?? 1.04;
      m = print(map, type === 'lamp' ? power : id === 'cloth' ? 0.073 : 0.017, type === 'lamp');
      if (id === 'cloth') {
        m.side = T.DoubleSide;
        m.roughness = 0.883;
      }
    } else if (type === 'litEdge')
      m = new T.MeshBasicMaterial({ color: new T.Color().setScalar(1.54), vertexColors: true });
    else if (type === 'shine' || type === 'glow') {
      m = new T.MeshBasicMaterial({
        color: new T.Color().setScalar(type === 'shine' ? 5.82 : 1.38),
        vertexColors: true,
      });
    } else if (type === 'city') m = print(maps.district, 1.7, true);
    else {
      const finish = {
        stone: { map: maps.stone, ...normal('stoneN', 0.67), roughness: 0.51, color: 0xcacace },
        metal: { metalness: 0.68, roughness: 0.247, ...normal('metal', 0.168), envMapIntensity: 1.28 },
        paint: { metalness: 0.116, roughness: 0.277, ...normal('metal', 0.129) },
        rubber: { roughness: 0.508, ...normal('metal', 0.32) },
        oak: {
          map: maps.wood,
          ...normal('woodN', 0.53),
          roughness: 0.413,
          color: new T.Color(5.7, 6.45, 7.4),
        },
        vinyl: {
          map: maps.vinyl,
          ...normal('vinylN', 0.395),
          roughness: 0.39,
          color: new T.Color(7.8, 10, 12.5),
        },
        brick: {
          map: maps.brick,
          ...normal('brickN', 0.55),
          roughness: 0.737,
          color: new T.Color(2.34, 3, 3.76),
        },
        plaster: { map: maps.plaster, roughness: 0.694, ...normal('stoneN', 0.22) },
        floor: { roughness: 0.29 },
        paper: { map: maps.grain, roughness: 0.76, color: new T.Color(2.6, 2.97, 3.5) },
      };
      m = enamel(key, finish[key] ?? { roughness: 0.244, metalness: 0.137, ...normal('metal', 0.184) });
    }
    materials.set(key, m);
    return m;
  }
  return { stock, cabinet, print };
};

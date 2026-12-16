// Build a small family of physical finishes. Batch by surface, but keep the
// baked lighting chart and the original dye of every panel, bolt and dial.
window.finishes = function (T, maps, lens, art, title) {
  const materials = new Map();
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
      ${floor ? 'uniform sampler2D reflected,pavement,scuff;uniform vec2 viewportSize;' : ''}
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
         reflectedLight.directDiffuse*=.098;
         reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*.043+material.diffuseColor*energy*1.07;
         reflectedLight.indirectSpecular*=.68;
       }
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
         float gloss=(.062+edge*.448)*mortar*(.76+.56*mottling)*(1.4-reflectance*.88);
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
    const tube = enamel('tube', {
      color: 0x09090d,
      roughness: 0.164,
      metalness: 0.017,
      emissiveMap: poster,
      emissive: 0xffffff,
      emissiveIntensity: 0.938,
      envMapIntensity: 1.24,
    });
    const marquee = print(art.marquee(p, i, picture, d, logo, strip), 1.035, true);
    const side = print(art.jacket(p, i, picture, d, logo), 0.016);
    side.roughness = 0.314;
    const body = enamel('body', {
      color: d.paint,
      metalness: d.finish === 'alloy' ? 0.61 : 0.129,
      roughness: d.finish === 'satin' ? 0.532 : 0.247,
      ...normal('metal', 0.209),
    });
    const panel = print(art.panelArt(d, p), 0.033);
    panel.roughness = 0.317;
    const guide = print(art.guide(d), 0.095);
    return { tube, marquee, side, body, panel, guide };
  }
  function stock(key) {
    if (materials.has(key)) return materials.get(key);
    const [type, id] = key.split(':');
    let m;
    if (type === 'glassPane') {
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
          neon: 3.32,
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
          color: new T.Color(4, 5.8, 8.7),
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

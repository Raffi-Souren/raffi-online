// A single composite in scene-linear light. Mips from the HDR scene
// provide the broad scatter around each lamp without a blur pyramid pass.
window.roomLens = function (T, renderer, scene, eye, compact, quality) {
  if (!quality.atmosphere) {
    // Preserve the baked light, with no extra scene pass or post targets.
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    return { floors: [], dimensions: new T.Vector2(), reflections: null,
      resize() {}, draw() { renderer.render(scene, eye); } };
  }
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const target = (depth = false) =>
    new T.WebGLRenderTarget(2, 2, {
      type,
      minFilter: T.LinearMipmapLinearFilter,
      generateMipmaps: true,
      depthTexture: depth ? new T.DepthTexture(2, 2) : null,
    });
  const floor = target(),
    film = target(true),
    reflection = eye.clone();
  const dimensions = new T.Vector2();
  const uniforms = {
    photo: { value: film.texture },
    depthMap: { value: film.depthTexture },
    nearFar: { value: new T.Vector2(eye.near, eye.far) },
    pixels: { value: dimensions },
    gain: { value: hdr ? 1.09 : 1.28 },
  };
  const grade = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec2 screen;
     void main(){screen=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
    fragmentShader: `varying vec2 screen;
    uniform sampler2D photo,depthMap;
    uniform vec2 pixels,nearFar;
    uniform float gain;
    float rangeAt(vec2 p){
      return nearFar.x/(1.0-texture2D(depthMap,p).r*(1.0-nearFar.x/nearFar.y));
    }
    float grain(vec2 p){
      return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
    }
    vec3 halation(vec2 uv,float level){
      vec3 l=textureLod(photo,uv,level).rgb;
      return l*smoothstep(.082,.83,max(l.g,max(l.r,l.b)));
    }
    // The offscreen colour buffer has no browser MSAA. Blend across a
    // diagonal edge along its tangent, leaving straight CRT lettering sharp.
    float luma(vec3 c){
      float l=dot(c,vec3(.2126,.7152,.0722));
      return l/(l+.19);
    }
    vec3 resolveEdge(vec2 uv,vec2 pixel){
      vec3 center=texture2D(photo,uv).rgb;
      float n=luma(texture2D(photo,uv+vec2(0.,pixel.y)).rgb);
      float s=luma(texture2D(photo,uv-vec2(0.,pixel.y)).rgb);
      float e=luma(texture2D(photo,uv+vec2(pixel.x,0.)).rgb);
      float w=luma(texture2D(photo,uv-vec2(pixel.x,0.)).rgb);
      vec2 tangent=vec2(n-s,w-e);
      float amount=smoothstep(.08,.42,min(abs(tangent.x),abs(tangent.y)));
      if(amount<.001)return center;
      vec2 offset=pixel*tangent*(.83*inversesqrt(dot(tangent,tangent)));
      vec3 pair=.5*(textureLod(photo,uv+offset,0.).rgb+textureLod(photo,uv-offset,0.).rgb);
      return mix(center,pair,.63*amount);
    }
    void main(){
     vec2 uv=screen, aspect=1./pixels, edge=uv-.5;
     float vignette=dot(edge,edge), z=rangeAt(uv);
     float noise=grain(gl_FragCoord.xy);
     vec3 c=resolveEdge(uv,aspect);
     float shade=0.;
     vec2 spoke=vec2(cos(noise*6.28),sin(noise*6.28));
     float size=clamp(17./z,2.5,18.)*pixels.y/900.;
     for(int i=0;i<${compact ? 6 : 12};++i){
       float k=(float(i)+.42)/${compact ? '6.' : '12.'};
       spoke=mat2(-.7374,-.6755,.6755,-.7374)*spoke;
       vec2 off=spoke*aspect;
       float delta=z-rangeAt(uv+off*size*k);
       shade+=smoothstep(.003,.038,delta)*(1.-smoothstep(.058,.26,delta));
     }
     c*=1.-min(.48,shade*${compact ? '.109' : '.055'});
     float f=log2(pixels.y/900.);
     vec3 flare=halation(uv,2.75+f)*.125+halation(uv,4.5+f)*.184+
        halation(uv,6.1+f)*.194+halation(uv,7.32+f)*.241;
     c=(c+flare*vec3(.65,.568,.49))*gain*(1.035-vignette*.622);
     // Protect contrast on the tubes while lifting detail in the woodwork.
     c=max(vec3(.0),c*vec3(1.03,1.0,.967));
     c+=.26*c/(1.+c*15.);
     c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
     c=mix(c,vec3(dot(c,vec3(.22,.65,.13))),.082);
     c+=vec3(.0028,.0034,.0059);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
     gl_FragColor.rgb+=(noise-.5)*.009;
    }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), grade);
  quad.frustumCulled = false;
  const floors = [];
  return {
    atmosphere: true,
    floors,
    dimensions,
    reflections: quality.reflections ? floor.texture : null,
    type,
    resize(w, h) {
      dimensions.set(w, h);
      film.setSize(w, h);
      const scale = compact ? 0.39 : 0.54;
      floor.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
      reflection.copy(eye);
    },
    draw(mirror) {
      if (quality.reflections && mirror) {
        reflection.position.copy(eye.position);
        reflection.position.y = 0.002 - eye.position.y;
        reflection.rotation.set(-eye.rotation.x, eye.rotation.y, 0, 'YXZ');
        floors.forEach((m) => (m.visible = false));
        renderer.setRenderTarget(floor);
        renderer.render(scene, reflection);
        floors.forEach((m) => (m.visible = true));
      }
      renderer.setRenderTarget(film);
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      renderer.render(quad, eye);
    },
  };
};

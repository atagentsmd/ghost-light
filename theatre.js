/* A tabletop stage. World units are metres. The same recorded floor tracks
   drive the live replay and the film rig. The 3D bodies are illustrative. */
function createTheatre() {
  if (!window.THREE) return null;
  const T = THREE,
    pi = Math.PI,
    sin = Math.sin,
    cos = Math.cos;
  const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
    clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const buffer = document.createElement("canvas");
  const gl = buffer.getContext("webgl2", {
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({
    canvas: buffer,
    context: gl,
    antialias: true,
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(30, 2, 0.022, 84);
  scene.background = new T.Color(0x121027);
  const common = {
    spot: { value: vec() },
    time: { value: 0 },
    lamp: { value: 1 },
    plan: { value: 0 },
    resolution: { value: new T.Vector2(1080, 608) },
    stageWash: { value: 1 },
    reflected: { value: 0 },
  };
  // Integrate the visible chord of an oblique follow spot between the eye
  // and this surface. A hand, bodice or the floor can terminate the ray.
  const atmosphere = `
    uniform float reflected,stageWash;
    uniform vec2 resolution;
    // A steeper follow spot than the sidelight that throws the dancer shadows.
    vec2 follow(){return vec2(.087,.45*spot.y+.028);}
    vec3 grade(vec3 rgb) {
      if (reflected>.5) return rgb;
      vec3 D=cameraPosition-P;
      float dist=length(D); D/=dist;
      vec2 throwAxis=follow();
      vec2 cut=P.xz-spot.xy+P.y*throwAxis;
      vec2 ray=D.xz+throwAxis*D.y;
      float d2=max(dot(ray,ray),.001);
      float along=-dot(cut,ray)/d2;
      float y=clamp(P.y+D.y*clamp(along,0.,dist),0.,6.);
      float rad=spot.z*(1.-.124*y);
      vec2 norm=cut+along*ray;
      float delta=rad*rad-dot(norm,norm);
      float halfChord=sqrt(max(delta,0.)/d2);
      float inAir=clamp(along+halfChord,0.,dist)-clamp(along-halfChord,0.,dist);
      float scatter=min(2.15,inAir)*(.107+.057*y)*lamp*(1.-.84*smoothstep(.73,.985,abs(D.y)));
      vec3 amber=vec3(1.,.691,.324);
      vec3 air=amber*scatter;
      air+=vec3(.013,.017,.045)*(1.-exp(-.095*dist));
      vec3 colour=rgb*(vec3(.17,.21,.35)+vec3(.83,.79,.65)*stageWash);
      colour=mix(colour,vec3(.115,.094,.18),min(.38,.009*max(0.,dist-4.)));
      return colour*(1.-min(.46,.74*scatter))+air;
    }`;
  const vertexShader = `
    varying vec3 P,N,L;
    void main(){
      P=(modelMatrix*vec4(position,1.)).xyz;
      N=normalMatrix*normal; L=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`;
  function shader(code, extra = {}, props = {}) {
    return new T.ShaderMaterial({
      vertexShader,
      uniforms: { ...common, ...extra },
      ...props,
      fragmentShader: `varying vec3 P,N,L;
      uniform vec3 spot;uniform float time,lamp,plan;
      float grain(vec2 uv){vec3 p=fract(vec3(uv.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      float inside(float d,float rad,float w){return 1.-smoothstep(rad-w,rad+w,d);}
      ${atmosphere}
      ${code.replace(/void\s+main\s*\(/, "void surface(")}
      void main(){surface();gl_FragColor.rgb=grade(gl_FragColor.rgb);}`,
    });
  }
  function mesh(geo, mat, parent = scene) {
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    return m;
  }

  // Separate masks avoid the "floating foot" effect of one oval per body.
  // Project real posed silhouettes onto the horizontal floor. Average their
  // mip levels for the contact, penumbra and the large soft theatre fill.
  function filmTarget(width, height) {
    return new T.WebGLRenderTarget(width, height, {
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
      stencilBuffer: false,
    });
  }
  const shadow = filmTarget(768, 384),
    reflection = filmTarget(512, 256),
    mirror = new T.PerspectiveCamera(),
    sun = new T.OrthographicCamera(-6, 6, 3, -3, 0.01, 22);
  sun.position.set(4, 10, 0);
  sun.up.set(0, 0, -1);
  sun.lookAt(4, 0, 0);
  const mask = new T.ShaderMaterial({
    vertexShader: `varying float height;
      void main(){
        vec4 t=modelMatrix*vec4(position,1.);
        height=t.y; t.xz+=t.y*vec2(.48,.32);
        gl_Position=projectionMatrix*viewMatrix*t;
      }`,
    fragmentShader: `varying float height;
      void main(){gl_FragColor=vec4(1.,clamp(height/1.9,0.,1.),0.,1.);}`,
    side: T.DoubleSide,
  });
  const feet = Array.from({ length: 6 }, () => vec()),
    actors = [vec(), vec(), vec()];
  const deck = mesh(
    new T.PlaneGeometry(56, 32),
    shader(
      `
    uniform vec3 actors[3],feet[6];
    uniform sampler2D castShadow,mirrored;
    float noise2(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
                 mix(grain(i+vec2(0,1)),grain(i+vec2(1)),f.x),f.y);
    }
    void main(){
      vec2 q=P.xz,a=q-spot.xy;
      float d=length(a),r=spot.z;
      float fw=clamp(fwidth(d),.001,.025);
      float cell=(q.y+.065)/.232;
      float board=floor(cell);
      float seam=abs(fract(cell)-.5);
      float join=abs(fract(q.x/3.6+grain(vec2(4.,board)))-.5);
      float age=grain(vec2(board,32.6));
      vec2 woodUV=vec2(.64*q.x,117.*q.y+.72*sin(2.5*q.x+board*1.32)+sin(q.y*16.));
      float pores=noise2(woodUV),grainy=noise2(woodUV*vec2(1.46,2.8));
      float fiber=.62*pores+.26*grainy+.12*age;
      float varnish=(.92+.16*fiber)*(.76+.24*inside(seam,.491,.013))*(.84+.16*inside(join,.499,.0018));
      float fleck=grain(floor(q*vec2(262.,680.)))-.5;
      float rear=max(q.y+4.18,0.);
      vec2 viewRay=cameraPosition.xz-q;
      float wallX=q.x-rear*viewRay.x/max(.35,viewRay.y);
      float foot=pow(abs(cos((wallX+.033*fiber)*3.14159/.82)),18.);
      vec3 floorCol=vec3(.069,.056,.107)+vec3(.043,.059,.106)*exp(-.24*abs(q.y));
      float cool=pow(.5+.5*sin(q.x*1.65+q.y*.21),2.);
      floorCol+=vec3(.045,.048,.089)*cool*exp(-.28*abs(q.y+2.3));
      float upstage=exp(-.63*abs(q.y+4.46));
      floorCol+=vec3(.27,.061,.056)*upstage*(.3+.7*cool);
      vec3 tungsten=vec3(1.,.55,.24);
      float ripple=.45+.55*pores;
      floorCol+=tungsten*(.089*upstage+.39*foot*exp(-1.24*rear))*ripple;
      // A reflected curtain in the darker varnish.
      floorCol+=vec3(.083,.033,.052)*exp(-.63*abs(q.y+2.2))*(1.+sin(q.x*7.2));
      // The bright edge is the *actual* radius, in the same units as the tracks.
      float lit=inside(d,r,.008+fw);
      vec3 light=vec3(.25,.128,.056)*exp(-1.41*d);
      light+=vec3(.86,.639,.36)*lit*(1.-.162*d/r);
      light+=tungsten*(.19*exp(-21.*abs(d-r))+.135*inside(abs(d-r),.006,.004+fw));
      light+=vec3(.052,.041,.027)*lit*exp(-4.*d);
      vec3 c=floorCol+lamp*light;
      // Mirrored camera below the boards. The reflection smears across the
      // grain and loses detail at a glancing angle.
      vec2 uv=gl_FragCoord.xy/resolution;uv.y=1.-uv.y;
      vec3 V=normalize(cameraPosition-P);
      float rough=1.57+1.5*V.y+.62*grainy;
      uv+=vec2(.0025*(pores-.5),.009*(grainy-.5));
      vec4 refl=textureLod(mirrored,uv,rough);
      float sheen=clamp(1.08-V.y,.11,.93)*(.55+.43*fiber);
      c=c*(1.-.31*refl.a*sheen)+.57*refl.rgb*sheen;
      c+=tungsten*lamp*(.009+.074*pores)*exp(-3.7*abs(q.x-spot.x)-.4*abs(q.y));
      c=c*varnish+.018*fleck;
      vec2 st=vec2((q.x-4.)/12.+.5,.5-q.y/6.);
      vec2 sharp=textureLod(castShadow,st,.85).rg;
      float penumbra=textureLod(castShadow,st,2.22).r;
      float fill=textureLod(castShadow,st,3.7).r;
      float silhouette=.21*sharp.r-.13*sharp.g+.19*penumbra+.32*fill;
      c*=1.-vec3(.86,.84,.67)*silhouette*(.6+.4*lit);
      for(int i=0;i<3;i++){
        vec2 h=q-actors[i].xz;
        c*=1.-.27*exp(-dot(h,h)*7.3);
      }
      for(int i=0;i<6;i++){
        vec2 h=q-feet[i].xz; float lift=max(0.,feet[i].y-.038);
        c*=1.-.63*exp(-dot(h,h)/(.008+.083*lift)-10.*lift);
      }
      // A band of brass inlay at the apron, clear of the measured paths.
      float line=abs(q.y-2.64);
      c+=tungsten*(.27*inside(line,.006,.003+fw)+.1*inside(abs(line-.061),.002,.002+fw));
      c+=.23*tungsten*lamp*inside(abs(d-r),.005,.004+fw);
      c*=.74+.26*exp(-.07*dot(a,a));
      gl_FragColor=vec4(c,1.);
    }`,
      {
        actors: { value: actors },
        feet: { value: feet },
        castShadow: { value: shadow.texture },
        mirrored: { value: reflection.texture },
      },
    ),
  );
  deck.rotation.x = -pi / 2;
  // Pleated velour. The helix of the fabric is cut into the geometry, so
  // the highlights travel across the folds as the camera moves.
  const curtain = new T.PlaneGeometry(52, 10, 1820, 30);
  const cloth = curtain.attributes.position;
  for (let i = 0; i < cloth.count; i++) {
    const x = cloth.getX(i),
      y = cloth.getY(i) + 5;
    const u =
      x +
      0.076 * sin(x * 1.71 + y * 0.46) +
      0.024 * sin(3.74 * x + 1.14 * y) +
      0.026 * y;
    const v = 7.81 * u;
    cloth.setXYZ(
      i,
      x + 3.9,
      y,
      -4.72 +
        0.16 * sin(v) +
        0.052 * cos(2 * v - 0.41) +
        0.032 * sin(3.3 * u - 0.38 * y),
    );
  }
  curtain.computeVertexNormals();
  mesh(
    curtain,
    shader(
      `
    void main(){
      vec3 w=normalize((vec4(normalize(N),0.)*viewMatrix).xyz);
      vec3 eye=normalize(cameraPosition-P);
      float x=P.x-.16*P.y;
      float crest=clamp(.49+.43*w.x+.19*w.z,0.,1.);
      float edge=pow(max(0.,1.-abs(dot(w,eye))),2.6);
      float fold=.27+.73*smoothstep(-4.91,-4.56,P.z);
      float up=exp(-.58*P.y),fine=grain(floor(P.xy*478.));
      float fan=pow(.5+.5*cos(2.53*x+1.+P.y*.03),2.8);
      float wash=clamp(.27+.99*up+.35*fan,0.,1.);
      vec3 velvet=mix(vec3(.29,.039,.105),vec3(.48,.103,.138),exp(-.28*abs(P.x-spot.x)));
      velvet=mix(velvet,vec3(.162,.139,.323),.41*(.5+.5*cos(1.25*P.x-1.)));
      vec3 c=vec3(.021,.012,.049)+velvet*fold*wash*(.28+.72*crest);
      c+=vec3(.163,.104,.144)*(edge+.58*max(0.,w.x))*fold*wash;
      c+=vec3(.24,.13,.058)*pow(up,1.5)*crest*fan;
      c+=vec3(.16,.061,.037)*inside(abs(P.y-.28),.005,.005)*fold;
      c+=vec3(.071,.021,.015)*inside(abs(P.y-.329),.002,.003)*fold;
      c*=.94+.12*fine;
      gl_FragColor=vec4(c,1.);
    }`,
      {},
      { side: T.DoubleSide },
    ),
  );
  // Dark side drapes meet the main curtain behind the light channel.
  // They keep a low, oblique shot inside the proscenium.
  const wing = shader(
    `
    void main(){
      float u=P.z+.029*sin(3.*P.z+.21*P.y)+.074*sin(1.86*P.z)-.017*P.y;
      float drape=pow(.5+.5*cos(9.82*u+.37*cos(8.9*u)),1.4);
      float weave=.58+.4*pow(.5+.5*sin(4.53*u),4.);
      vec3 c=vec3(.037,.024,.058)+vec3(.17,.046,.093)*drape*weave;
      c+=vec3(.114,.061,.076)*weave*pow(.5+.5*cos(8.84*u-.92),3.);
      c*=.51+.49*exp(-.17*abs(P.z+4.));
      gl_FragColor=vec4(c,1.);
    }`,
    {},
    { side: T.DoubleSide },
  );
  for (const lateral of [-8.56, 16.76]) {
    const wingCloth = mesh(new T.PlaneGeometry(26, 11), wing);
    wingCloth.position.set(lateral, 5.48, 7.98);
    wingCloth.rotation.y = Math.PI / 2;
  }
  // A shallow brass channel protects the row of practical bulbs.
  const batten = mesh(
    new T.BoxGeometry(50, 0.186, 0.16),
    shader(`
    void main(){
      float x=mod(P.x+.41,.82)-.41;
      float d=length(vec2(x,P.y-.086));
      float rail=inside(abs(P.y-.163),.005,.003)+.62*inside(abs(P.y-.024),.002,.002);
      vec3 c=vec3(.048,.031,.052)+vec3(.31,.146,.058)*rail;
      c+=vec3(1.,.51,.18)*(.09*exp(-7.*d)+.27*inside(d,.046,.003)+.28*inside(abs(d-.059),.003,.002));
      gl_FragColor=vec4(c,1.);
    }`),
  );
  batten.position.set(4, 0.093, -4.35);
  const filament = shader(`
    void main(){gl_FragColor=vec4(vec3(1.65,1.12,.63)*(.7+.3*normalize(N).z),1.);}`);
  const bulb = new T.InstancedMesh(
    new T.SphereGeometry(0.032, 12, 8),
    filament,
    57,
  );
  const position = new T.Matrix4();
  for (let i = 0; i < bulb.count; i++)
    bulb.setMatrixAt(
      i,
      position.makeTranslation((i - 23) * 0.82, 0.086, -4.247),
    );
  // The bulb uses per-instance matrices rather than a uniform model transform.
  filament.vertexShader = vertexShader.replace(
    "modelMatrix*",
    "modelMatrix*instanceMatrix*",
  );
  scene.add(bulb);

  let seed = 7172;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const particles = new T.BufferGeometry(),
    specks = new Float32Array(4280 * 3);
  for (let i = 0; i < specks.length; i += 3) {
    specks[i] = rand() * 14 - 3;
    specks[i + 1] = rand() * 5.2;
    specks[i + 2] = rand() * 5 - 3.35;
  }
  function points(geometry, vertex, fragment, order) {
    const m = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms: common,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        vertexShader: vertex,
        fragmentShader: fragment,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
  }
  particles.setAttribute("position", new T.BufferAttribute(specks, 3));
  points(
    particles,
    `
    uniform float time,lamp,stageWash;uniform vec3 spot;uniform vec2 resolution;varying float a;
    void main(){
      vec3 p=position;
      p.y=mod(.068*time+p.y,5.2);
      p.x+=.11*sin(2.6*p.z+time*.6+p.y);
      p.z+=.092*cos(time*.58+p.y);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
      float d=length(p.xz-spot.xy+vec2(.087,.45*spot.y+.028)*p.y);
      float hit=1.-smoothstep(.77,1.33,d/(spot.z*(1.-.124*p.y)));
      float blink=.55+.45*sin(position.x*51.+time*.9);
      a=(.094*stageWash+lamp*(.084*exp(-d*d*1.8)+.69*hit))*(.33+.67*blink)*smoothstep(.04,.23,p.y);
      gl_PointSize=clamp((resolution.y*.019)*(1.+blink)/-v.z,1.,resolution.y*.006);
    }`,
    `varying float a;
    void main(){
      float d=length(gl_PointCoord-.5);
      gl_FragColor=vec4(1.,.865,.64,a*(1.-smoothstep(.05,.48,d)));
    }`,
    3,
  );
  const lenses = new T.BufferGeometry();
  lenses.setAttribute(
    "position",
    new T.BufferAttribute(
      Float32Array.from(
        Array.from({ length: 57 }, (_, i) => [
          (i - 23) * 0.82,
          0.086,
          -4.188,
        ]).flat(),
      ),
      3,
    ),
  );
  points(
    lenses,
    `uniform vec2 resolution;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;
      gl_PointSize=resolution.y*.33*projectionMatrix[1][1]/-v.z;
    }`,
    `uniform float stageWash;void main(){
      vec2 f=gl_PointCoord-.5;float d=length(f);
      gl_FragColor=vec4(1.,.53,.226,(.34*exp(-8.*d)+.53*exp(-18.*d))*(.25+.75*stageWash)*(1.-smoothstep(.35,.5,d)));
    }`,
    2,
  );

  const cast = createDancers({
    T,
    scene,
    common,
    shader,
    mesh,
    vec,
    clamp,
    atmosphere,
  });
  for (const { rig } of cast)
    rig.traverse((obj) => {
      if (!obj.material?.transparent) obj.layers.enable(1);
    });
  const target = vec();
  // Render the same frozen pose, never a second simulation tick.
  function passes(offline, w, h) {
    const size = offline ? 1536 : 640;
    shadow.setSize(size, size / 2);
    const rw = offline
      ? Math.round(w * 0.5)
      : Math.max(320, Math.round(w * 0.42));
    reflection.setSize(rw, Math.round((rw * h) / w));
    const bg = scene.background;
    scene.background = null;
    renderer.setClearColor(0, 0);
    sun.layers.set(1);
    scene.overrideMaterial = mask;
    renderer.setRenderTarget(shadow);
    renderer.render(scene, sun);
    scene.overrideMaterial = null;
    mirror.copy(cam);
    mirror.position.y = -cam.position.y;
    mirror.lookAt(target.x, -target.y, target.z);
    mirror.layers.set(1);
    common.reflected.value = 1;
    renderer.setRenderTarget(reflection);
    renderer.render(scene, mirror);
    common.reflected.value = 0;
    renderer.setRenderTarget(null);
    scene.background = bg;
  }
  // Offline only. The live controls do not pay for the lens pass.
  // Distance to the focus plane is measured along the optical axis. The
  // signed circle of confusion is zero there and scales in screen pixels.
  let lens;
  function createLens(w, h) {
    const colour = filmTarget(w, h);
    colour.samples = 4;
    colour.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    const post = new T.Scene(),
      ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      negative: { value: colour.texture },
      depth: { value: colour.depthTexture },
      resolution: common.resolution,
      focus: { value: 4 },
      aperture: { value: 0.015 },
      limits: { value: new T.Vector2(cam.near, cam.far) },
      haze: { value: 1 },
    };
    const kernel = Array.from({ length: 18 }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / 18),
        a = i * 2.399963;
      return `tap(vec2(${(cos(a) * r).toFixed(7)},${(sin(a) * r).toFixed(7)}),uv,blur,accum);`;
    }).join("\n");
    mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        depthWrite: false,
        depthTest: false,
        vertexShader: `void main(){gl_Position=vec4(position,1.);}`,
        fragmentShader: `
        uniform vec2 resolution,limits;
        uniform float focus,aperture,haze;
        uniform sampler2D negative,depth;
        float coc(vec2 st){
          float z=texture(depth,st).r;
          float di=(1.-z)/limits.x+z/limits.y;
          return clamp(aperture*(1.-focus*di),-.022,.022)*resolution.y;
        }
        void tap(vec2 offset,vec2 uv,float blur,inout vec4 acc){
          vec2 at=uv+offset*abs(blur)/resolution;
          float local=coc(at);
          float w=smoothstep(-.18,.18,abs(local)/(abs(blur)+.0001)-length(offset)+.32);
          float level=max(0.,log2(abs(blur)*.43));
          vec3 b=textureLod(negative,at,level).rgb;
          w*=1.+2.9*smoothstep(.56,.94,b.r);
          acc+=vec4(b*w,w);
        }
        vec3 highlight(vec2 uv,float level){
          vec3 col=textureLod(negative,uv,level).rgb;
          return col*col*max(0.,col.r-.28);
        }
        void main(){
          vec2 uv=gl_FragCoord.xy/resolution;
          vec3 src=textureLod(negative,uv,0.).rgb;
          float blur=coc(uv);
          vec4 accum=vec4(src,1.);
          if(abs(blur)>.57){
            ${kernel}
            src=mix(src,accum.rgb/accum.a,smoothstep(.57,1.27,abs(blur)));
          }
          float lod=log2(resolution.y/1080.);
          // Diffusion in the brightest fabric and the practicals. Preserve
          // the density of the black velvet and the dark figures.
          vec3 halo=.13*highlight(uv,3.05+lod)+.17*highlight(uv,4.9+lod)+.22*highlight(uv,6.62+lod);
          src+=haze*halo*vec3(1.,.93,.88)*(1.-.56*src);
          vec2 centre=uv*2.-1.;
          src*=1.-.127*dot(centre,centre);
          gl_FragColor=vec4(src,1.);
        }`,
      }),
      post,
    );
    return (width, height, focus, aperture, haze) => {
      colour.setSize(width, height);
      uniforms.focus.value = focus;
      uniforms.aperture.value = aperture;
      uniforms.haze.value = haze;
      renderer.setRenderTarget(colour);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.render(post, ortho);
    };
  }

  function paint(c, w, h, ms, key, m, at, o = {}) {
    if (gl.isContextLost()) return false;
    if (w !== buffer.width || h !== buffer.height)
      renderer.setSize(w, h, false);
    const x = m.c[0] / 1000,
      z = m.c[1] / 1000,
      r = m.rr / 1000;
    const {
      width = 8.95,
      yaw = 0.73,
      angle = 0.57,
      aim = [3.71 + 0.49 * (x - 3), 0.72, 0],
      light = 1,
      time = ms / 1000,
      wash = 0.28 + 0.72 * light,
      fov = 30,
      offline = false,
    } = o;
    cam.aspect = w / h;
    cam.fov = fov;
    const dist = width / (2 * cam.aspect * Math.tan((fov * pi) / 360));
    cam.position.set(
      aim[0] + dist * sin(yaw) * cos(angle),
      aim[1] + dist * sin(angle),
      aim[2] + dist * cos(yaw) * cos(angle),
    );
    target.set(...aim);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    common.resolution.value.set(w, h);
    common.spot.value.set(x, z, r);
    common.time.value = time;
    common.lamp.value = light;
    common.stageWash.value = wash;
    cast.forEach(({ pose, feet: contacts }, i) => {
      const path = (t) => {
        const b = at(t, key),
          a = i ? b.points[i - 1] : [2 * t, 0];
        return vec(a[0] / 1000, 0, a[1] / 1000);
      };
      const p = path(ms),
        vel = path(ms + 120).sub(path(ms - 120));
      pose(
        p,
        ms,
        path,
        i ? pi + clamp(Math.atan2(vel.z, -vel.x), -1.37, 1.37) : 0,
        m.points,
      );
      actors[i].copy(p);
      for (let f = 0; f < 2; f++) feet[2 * i + f].copy(contacts?.[f] ?? p);
    });
    passes(offline, w, h);
    if (offline) {
      if (!lens) lens = createLens(w, h);
      lens(w, h, o.focus ?? dist, o.aperture ?? 0.014, o.haze ?? 1);
    } else renderer.render(scene, cam);
    c.drawImage(buffer, 0, 0, w, h);
    return true;
  }
  return paint;
}

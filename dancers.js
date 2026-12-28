/*
 * The cast of Ghost Light. Stage coordinates in metres (+x forward, +y up).
 * Every pose, including the cloth, is a function of stage time. A seek, a
 * reversal and a live run visit exactly the same geometry. None of the meshes
 * participate in the clearance calculation.
 */
function createDancers({
  T,
  scene,
  common,
  mesh,
  vec,
  clamp,
  atmosphere = "vec3 grade(vec3 c){return c;}",
}) {
  const { PI, sin, cos, sqrt, abs, exp } = Math,
    turn = 2 * PI;
  const Y = vec(0, 1, 0),
    Z = vec(0, 0, 1),
    X = vec(1, 0, 0);
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (f) => ((f = clamp(f)), f * f * (3 - 2 * f));
  const V = (v, d, n = 1) => v.clone().addScaledVector(d, n);
  const rgb = (h) => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const group = (parent) => {
    const g = new T.Group();
    parent.add(g);
    return g;
  };
  const colours = [
    // Porcelain, cheek, hair, silk, shadow silk, leaf, tights, eyes, lip, shoe.
    [
      0xffdfc1, 0xed9467, 0x351725, 0xffeed4, 0xd25a3a, 0xffbc5d, 0xefd1ba,
      0x291425, 0x952934, 0xe1845a,
    ],
    [
      0xefbbb1, 0xc07886, 0x241932, 0xba96ec, 0x48236a, 0xffb891, 0x665181,
      0x231427, 0x792345, 0x9e6da9,
    ],
    [
      0x9fcbc8, 0x5194a2, 0x122339, 0x66c9d2, 0x153658, 0x9cf4e6, 0x1e3046,
      0x0f1830, 0x384065, 0x20425c,
    ],
  ];

  // Painted porcelain, lacquer, silk and metal share the same stage lamps.
  // Each surface carries its own tint, lustre, pattern and crease occlusion.
  function costume(who, colours) {
    const vecRGB = (i) => vec(...colours[i]);
    return new T.ShaderMaterial({
      uniforms: {
        ...common,
        gaze: { value: vec() },
        principal: { value: who === 0 ? 1 : 0 },
        spill: { value: 0 },
        silk: { value: vecRGB(3) },
        lining: { value: vecRGB(4) },
        foil: { value: vecRGB(5) },
      },
      side: T.DoubleSide,
      vertexShader: `
      attribute vec4 paint, cut;
      varying vec4 ink, motif;
      varying vec3 P, N;
      void main(){
        ink=paint; motif=cut;
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=vec3(vec4(normalMatrix*normal,0.)*viewMatrix);
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
      fragmentShader: `
      varying vec4 ink,motif; varying vec3 P,N;
      uniform vec3 spot,silk,lining,foil,gaze;
      uniform float principal,lamp,spill;
      ${atmosphere}
      float sat(float x){return clamp(x,0.,1.);}
      float line(float x,float w) {
        float aa=max(fwidth(x)*.56,.0002);
        return 1.-smoothstep(w-aa,w+aa,abs(x));
      }
      // The painted eyes live in face coordinates. The upper lash and
      // gilding follow the lids as they open. Use screen derivatives to
      // soften the strokes at replay scale.
      float edge(float d) {
        float aa=clamp(.58*fwidth(d),.0002,.005);
        return 1.-smoothstep(-aa,aa,d);
      }
      vec3 mask(vec3 skin,vec2 yz,float facing){
        if(facing<.025) return skin;
        float x=yz.x, y=yz.y, u=abs(x);
        float dx=(u-.0435)/.029;
        float v=y+.0036-.0046*dx;
        float shape=max(0.,1.-dx*dx);
        float lift=gaze.x;
        float top=mix(-.008,.0132,lift)*shape;
        float base=-.0097*shape;
        float wing=.013*pow(sat((dx-.73)/.68),2.);
        top+=wing;
        vec3 wine=vec3(.22,.072,.103);
        vec3 kohl=vec3(.094,.04,.075);
        vec2 cheek=vec2((u-.061)/.029,(y+.032)/.018);
        vec3 face=mix(skin,vec3(.955,.35,.23),
          (.078+.18*principal)*exp(-dot(cheek,cheek)));
        vec2 rouge=vec2(x/.017,(y+.03)/.012);
        face=mix(face,vec3(.90,.31,.23),.19*principal*exp(-dot(rouge,rouge)));
        float shadow=sat(1.-abs(v-.009)/.018)*sat(1.16-dx*dx*.86);
        face=mix(face,wine,.32*shadow);
        float gold=pow(sat(1.-abs(v-.012)/.014),2.)*sat(1.-dx*dx);
        face+=foil*gold*.16;
        float aperture=edge(max(max(v-top,base-v),.03*(abs(dx)-1.)));
        float foot=line(v-base,.00096)*smoothstep(.0,.42,shape)*lift;
        face=mix(face,wine,.73*foot);
        float side=sign(x);
        vec2 local=vec2((u-.0435)-gaze.y*side,y-gaze.z+.0027);
        float radial=length(local);
        vec3 pupil=mix(vec3(.29,.134,.086),vec3(.65,.341,.155),
                       sat(.46-local.y*53.));
        pupil=mix(pupil,kohl,edge(radial-.007));
        pupil=mix(pupil,kohl,1.-edge(radial-.0109));
        vec3 sclera=vec3(.992,.909,.839)*(.83+.17*sat((top-v)*135.));
        vec3 eye=mix(sclera,pupil,edge(radial-.0133));
        eye+=vec3(1.,.995,.96)*edge(length(local-vec2(.004*side,.0043))-.0032);
        eye+=vec3(.74,.57,.48)*edge(length(local+vec2(.005*side,.0046))-.0013);
        face=mix(face,eye,aperture*lift);
        float lash=sat(1.-pow(abs((dx-.14)/1.25),3.));
        float liner=line(v-top,.0034*lash)*smoothstep(0.,.28,lash);
        float gilding=line(v-top-.006,.0015)*smoothstep(.05,.63,lash);
        face=mix(face,foil,gilding);
        float flick=line(v-top-.013*sat(dx-.53),.0014)*smoothstep(.55,.91,dx)*(1.-smoothstep(.9,1.22,dx));
        face=mix(face,kohl,max(flick,liner));
        float bow=.024+(.006+.0026*lift)*max(0.,1.-dx*dx)+.001*dx;
        float taper=sat(1.-pow(abs(dx-.01)*.905,3.));
        float brow=line(y-bow,.0037*taper*sat(.96-dx*.46))*smoothstep(.0,.35,taper);
        face=mix(face,kohl,brow);
        float lip=u/.028,lipShape=sat(1.-lip*lip);
        float mouth=y+.062-.0042*lip*lip;
        float cupid=.0044+.0017*sin(min(lip,1.)*6.);
        vec3 red=vec3(.63,.119,.151)+vec3(.17,.073,.052)*sat(-mouth*300.);
        red+=vec3(.3,.17,.12)*exp(-lip*lip*8.)*line(mouth+.004,.0008);
        face=mix(face,red,edge(max(mouth-cupid*lipShape,-mouth-.006*lipShape))*smoothstep(.0,.35,lipShape));
        face=mix(face,wine,line(mouth,.001)*smoothstep(.0,.35,lipShape));
        return face;
      }
      void main(){
        vec3 view=normalize(cameraPosition-P);
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        vec3 dye=ink.rgb;
        float shine=ink.w;
        float u=motif.x, v=motif.y, part=motif.z, fold=motif.w;
        float leaf=0.;
        if(part>.5&&part<1.5){
          // Appliqued bodice, mirrored leaf shapes and a narrow gold belt.
          float c=abs(u), a=v-.32*c;
          float waist=1.-smoothstep(.311,.324,v-.014*c);
          float bib=smoothstep(.58,.595,a);
          dye=mix(dye,lining,waist*.84+bib*.70);
          leaf=max(line(a-.58,.016),line(a-.635,.006));
          leaf=max(leaf,line(v-.314-.014*c,.012));
          leaf=max(leaf,line(v-.232-.014*c,.009));
          leaf=max(leaf,line(c-.25-.44*(v-.37),.016)*smoothstep(.34,.4,v)*(1.-bib));
          leaf=max(leaf,line(c,.028)*smoothstep(.36,.62,v));
          float fan=smoothstep(.38,.54,v)*(1.-smoothstep(.69,.80,v));
          leaf=max(leaf,line(c-1.42*(v-.49),.009)*fan);
          leaf=max(leaf,line(c-2.86*(v-.44),.010)*fan);
          dye*=.968+.032*cos(23.*u+.6*sin(21.*v));
        }else if(part>1.5&&part<2.5){
          // Scalloped silk hem and two rows of piping.
          float arc=v+.021*u;
          float hem=smoothstep(.89,.98,arc);
          dye=mix(dye,lining,.12+.45*hem);
          leaf=max(line(v-.983,.009),line(arc-.893,.006));
          leaf=max(leaf,line(arc-.852,.004)*smoothstep(-.25,.1,u));
          leaf=max(leaf,line(v-.782,.016)*smoothstep(.77,.95,u));
          leaf=max(leaf,line(v-.812,.008)*smoothstep(.79,.95,u));
          leaf=max(leaf,line(v-.928+.009*u,.003));
          dye*=.94+.06*smoothstep(.05,.45,v);
        }else if(part>2.5&&part<3.5){
          // Cross lacing on the ankle.
          float band=abs(v-.853)-.052*u;
          float wrap=max(line(band,.014),line(v-.932,.013));
          dye=mix(dye,lining,wrap*.64);
          leaf=max(line(band-.012,.004),line(v-.921,.003));
        }else if(part>3.5&&part<4.5){
          leaf=max(line(v-.935,.018),line(v-.885,.007));
          float cuff=.144+.053*u;
          float seam=1.-smoothstep(cuff-.012,cuff,v);
          dye=mix(dye,silk,seam);
          leaf=max(leaf,line(v-cuff,.014));
          dye=mix(dye,lining,smoothstep(.87,.9,v)*.8);
        }
        shine=mix(shine,1.,leaf);
        dye=mix(dye,foil,leaf);

        vec3 key=normalize(vec3(-.48,1.,-.32));
        vec3 fill=normalize(vec3(.73,.33,.76));
        float front=dot(view,n);
        float sky=sat(.6+.4*n.y);
        float f=pow(1.-sat(front),3.);
        float beam=exp(-1.06*dot(P.xz-spot.xy+P.y*vec2(.18,.10),P.xz-spot.xy+P.y*vec2(.18,.10)));
        float power=lamp*mix(.45+.29*beam,1.,principal);
        float a=sat(dot(n,key)*.84+.16), b=sat(dot(n,fill)*.78+.22);
        vec3 gold=vec3(1.,.766,.506), blue=vec3(.56,.71,1.);
        vec3 keyColor=mix(blue,gold,.24+.76*principal);
        vec3 light=vec3(.255,.178,.29)+vec3(.11,.135,.154)*sky;
        light+=vec3(.23,.115,.036)*sat(-n.y)*beam;
        light+=blue*b*mix(.33,.25,principal);
        light+=mix(vec3(.68,.73,1.),vec3(.98,.84,.66),principal)*a*power;
        vec3 color=dye*light;
        color+=dye.r*vec3(.11,.027,.032)*principal;
        float spec=pow(sat(dot(n,normalize(key+view))),mix(10.,58.,shine));
        float silkSpec=pow(sat(dot(n,normalize(fill+view))),mix(14.,46.,shine));
        color+=(spec*keyColor+silkSpec*blue*.42)*(.09+shine*.66)*(.49+.51*power);
        color+=keyColor*f*(.28+.25*shine);
        color+=keyColor*pow(sat(dot(n,key)),2.)*(.11+.69*f)*power;
        color+=blue*pow(sat(dot(n,normalize(vec3(.3,.64,-1.)))),2.)*(.055+.28*f);
        float skin=float(part>4.5 || (part>3.5 && principal>.5));
        color+=skin*dye*vec3(.169,.122,.061)*(.50+.50*principal)*(.45+.55*sat(front));
        if(part>5.5){
          color+=dye*vec3(.089,.059,.021)*sat(front)*principal;
          color=mask(color,motif.xy,motif.z-6.);
        }
        // The point model decides when a dancer is exposed. Rake warm
        // light across the near cheek and folds, including their reflection.
        if (spill > 0.) {
          vec2 d=spot.xy-P.xz;
          float open=1.-smoothstep(-.12,.28,length(d)-spot.z);
          vec3 ray=normalize(vec3(d.x,.82,d.y));
          float diffuse=sat(.27+.73*dot(ray,n));
          float rim=pow(sat(dot(n,normalize(ray+view))),16.);
          float wrap=spill*lamp*(.12+.88*open);
          color+=wrap*vec3(1.,.68,.35)*(
            dye*(.24+.94*diffuse)+(.19+.34*shine)*rim+.31*f
            +(.11+.18*skin)*(.46+.69*diffuse)+.11*leaf
          );
        }
        // Highlight roll-off keeps the brightest ivory folds distinct.
        color*=fold*mix(.78+.12*beam,1.,principal)*(.54+.46*lamp);
        color=min(color,vec3(.81))+.19*(1.-exp(-5.*max(vec3(0.),color-.81)));
        gl_FragColor=vec4(grade(color),1.);
      }`,
    });
  }

  // Indexed rings share vertices along the closing seam. Static details on
  // each articulated piece are batched into one mesh, including all fingers.
  function surfaces(parent, material, colour, build) {
    const vertices = [],
      indices = [],
      dye = [],
      cuts = [];
    function rings(n, rows, sample, loop = true) {
      const start = vertices.length / 3,
        count = loop ? n : n + 1;
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i < count; i++) {
          const [x, y, z, c, g = 0.2, u = 0, v = 0, part = 0, ao = 1] = sample(
            (i / n) * turn,
            j / rows,
            i,
            j,
          );
          vertices.push(x, y, z);
          dye.push(...colour[c], g);
          cuts.push(u, v, part === 0 && c === 0 ? 5 : part, ao);
          if (j === rows || i >= n) continue;
          const k = start + j * count + i,
            b = start + j * count + ((i + 1) % count);
          indices.push(k, k + count, b, b, k + count, b + count);
        }
    }
    function bead(centre, radius, c, g = 0.35, n = 10, m = 7, rot = 0) {
      rings(n, m, (a, t) => {
        const xy = PI * (t - 0.5),
          h = sin(xy),
          r = cos(xy);
        const x = radius[0] * r * cos(a),
          y = radius[1] * h;
        return [
          centre[0] + x * cos(rot) - y * sin(rot),
          centre[1] + x * sin(rot) + y * cos(rot),
          centre[2] + radius[2] * r * sin(a),
          c,
          g,
          0,
          0,
          0,
          0.94 + h * 0.06,
        ];
      });
    }
    // Tapered sweep with a parallel-transported frame.
    function stroke(points, c, g = 0.2, n = 6) {
      let normal;
      const frames = points.map(([x, y, z, r], i) => {
        const last = points[Math.max(0, i - 1)],
          next = points[Math.min(points.length - 1, i + 1)];
        const dir = vec(
          next[0] - last[0],
          next[1] - last[1],
          next[2] - last[2],
        ).normalize();
        if (!i) normal = abs(dir.y) < 0.83 ? Y : Z;
        normal = V(normal, dir, -normal.dot(dir)).normalize();
        return [
          vec(x, y, z),
          normal.clone().multiplyScalar(r),
          dir.cross(normal).multiplyScalar(r),
        ];
      });
      rings(n, points.length - 1, (a, t, i, j) => {
        const [origin, b, d] = frames[j],
          p = V(origin, b, cos(a)).addScaledVector(d, sin(a));
        return [p.x, p.y, p.z, c, g];
      });
    }
    build({ rings, stroke, bead });
    const geo = new T.BufferGeometry();
    const attr = (name, a, size) =>
      geo.setAttribute(name, new T.Float32BufferAttribute(a, size));
    attr("position", vertices, 3);
    attr("paint", dye, 4);
    attr("cut", cuts, 4);
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const model = mesh(geo, material, parent);
    model.castShadow = true;
    return model;
  }
  // For the moving sweeps only vertex positions and normals change per pose.
  function moving(body) {
    const geo = body.geometry,
      pos = geo.attributes.position;
    pos.setUsage(T.DynamicDrawUsage);
    geo.attributes.normal.setUsage(T.DynamicDrawUsage);
    body.frustumCulled = false;
    return (draw) => {
      let at = 0;
      draw((x, y, z) => pos.setXYZ(at++, x, y, z));
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    };
  }

  function character(who) {
    const lead = who === 0,
      violet = who === 1,
      coat = who === 2;
    const cloth = colours[who].map(rgb),
      material = costume(who, cloth);
    const sculpt = (parent, build) => surfaces(parent, material, cloth, build);
    const rig = group(scene),
      spine = group(rig),
      neck = group(spine);
    const feet = [vec(), vec()];
    const stretch = coat ? 1.034 : violet ? 0.978 : 1;
    const broad = coat ? 1.13 : 1;
    const shoulder = 0.151 * broad;

    // Height, centre, depth, breadth. The bodice, clavicle and nape share a
    // contour at the neck, leaving room for the shoulders to roll.
    const chest = [
      [-0.088, -0.014, 0.078, 0.086],
      [-0.061, -0.013, 0.11, 0.127],
      [0.004, -0.009, 0.128, 0.149],
      [0.08, -0.007, 0.111, 0.133],
      [0.137, -0.002, 0.092, 0.113],
      [0.178, 0.002, 0.087, 0.108],
      [0.235, 0.002, 0.092, 0.114],
      [0.29, 0.007, 0.106, 0.131],
      [0.339, 0.011, 0.12, 0.145],
      [0.38, 0.014, 0.124, 0.154],
      [0.423, 0.007, 0.115, 0.166],
      [0.452, 0.0, 0.097, 0.184],
      [0.477, -0.007, 0.082, 0.183],
      [0.493, -0.006, 0.074, 0.155],
      [0.506, -0.005, 0.065, 0.118],
      [0.522, -0.003, 0.055, 0.077],
      [0.556, 0.006, 0.049, 0.052],
      [0.59, 0.013, 0.048, 0.05],
      [0.638, 0.014, 0.056, 0.057],
      [0.66, 0.017, 0.046, 0.046],
    ];
    sculpt(spine, ({ rings, stroke, bead }) => {
      rings(40, chest.length - 1, (a, t, i, j) => {
        const [y, x, r, b] = chest[j],
          exposed = j >= 15;
        const fit = !coat && j < 4 ? 0.82 : 1;
        const h = clamp((y + 0.01) / 0.55);
        return [
          x + cos(a) * r * fit,
          y,
          b * sin(a) * broad * fit,
          exposed ? 0 : 3,
          exposed ? 0.1 : 0.53,
          sin(a),
          h,
          exposed ? 0 : 1,
          exposed ? 0.81 : 0.88 + 0.09 * cos(a),
        ];
      });
      // Piped belt, fitted to both the bodice and the moving waist.
      rings(44, 6, (a, t, i, j) => {
        const r = [0.111, 0.112, 0.111, 0.106, 0.102, 0.101, 0.098][j];
        return [
          r * cos(a) - 0.003,
          0.105 + 0.056 * t - 0.008 * cos(a),
          r * 1.205 * broad * sin(a),
          j <= 1 || j >= 5 ? 5 : 4,
          0.68,
        ];
      });
      // Leaf collar.
      rings(30, 4, (a, t, i, j) => {
        const s = [0.06, 0.065, 0.058, 0.056, 0.052][j];
        return [0.001 + s * cos(a), 0.538 + t * 0.032, s * sin(a), 5, 0.88];
      });
      for (const side of [-1, 1]) {
        const s = side * broad;
        stroke(
          [
            [0.115, 0.38, 0.015 * s, 0.002],
            [0.121, 0.394, 0.026 * s, 0.007],
            [0.109, 0.424, 0.065 * s, 0.011],
            [0.077, 0.462, 0.097 * s, 0.014],
            [0.04, 0.493, 0.115 * s, 0.012],
            [-0.024, 0.499, 0.136 * s, 0.009],
            [-0.064, 0.467, 0.145 * s, 0.003],
          ],
          5,
          0.83,
        );
      }
      bead([0.125, 0.404, 0], [0.015, 0.033, 0.021], 5, 0.95, 8, 4, 0.36);
      bead([0.136, 0.4, 0], [0.01, 0.021, 0.012], 4, 0.87, 8, 4, 0.36);
    });

    // A carved, painted theatre mask. The profile is modelled as sections
    // through chin, lips, nose, cheekbones and brow. Eye and lip paint follows
    // the resulting surface rather than floating in front of the face.
    function makeHead() {
      const head = [
        [-0.112, 0.058, 0.004, 0.012],
        [-0.108, 0.044, 0.032, 0.029],
        [-0.101, 0.03, 0.055, 0.046],
        [-0.093, 0.018, 0.07, 0.058],
        [-0.081, 0.009, 0.08, 0.069],
        [-0.072, 0.004, 0.09, 0.075],
        [-0.062, 0.002, 0.094, 0.084],
        [-0.051, 0.001, 0.095, 0.091],
        [-0.042, 0, 0.096, 0.095],
        [-0.036, -0.001, 0.097, 0.098],
        [-0.029, -0.002, 0.1, 0.1],
        [-0.021, -0.003, 0.102, 0.102],
        [-0.014, -0.003, 0.102, 0.102],
        [-0.005, -0.003, 0.101, 0.102],
        [0.006, -0.004, 0.101, 0.101],
        [0.019, -0.004, 0.104, 0.1],
        [0.028, -0.005, 0.107, 0.1],
        [0.043, -0.005, 0.107, 0.098],
        [0.062, -0.008, 0.103, 0.094],
        [0.079, -0.013, 0.094, 0.086],
        [0.1, -0.021, 0.074, 0.071],
        [0.119, -0.023, 0.045, 0.047],
        [0.125, -0.028, 0.002, 0.002],
      ];
      const ridge = [
        0, 0, 0, 0, 0, 0, 0, 0, 0.004, 0.016, 0.022, 0.018, 0.013, 0.009, 0.005,
        0.002, 0, 0, 0, 0, 0, 0, 0,
      ];
      const shape = (x, z, y, j) => {
        const eye = exp(
          -(((abs(z) - 0.043) / 0.026) ** 2) - ((y + 0.002) / 0.014) ** 2,
        );
        const cheek = exp(
          -(((abs(z) - 0.046) / 0.03) ** 2) - ((y + 0.032) / 0.025) ** 2,
        );
        const nose = ridge[j] * exp(-((z / (j === 10 ? 0.015 : 0.012)) ** 2));
        return [
          x + nose + 0.01 * cheek - 0.0065 * eye,
          0.985 -
            0.068 * eye -
            0.018 * cheek -
            (j === 9 ? 0.1 * exp(-((z / 0.024) ** 2)) : 0),
        ];
      };
      const at = (y, z, d = 0) => {
        const i = head.findIndex(([h]) => h >= y);
        const cut = (j) => {
          const [h, x, r, w] = head[j];
          return shape(x + r * sqrt(clamp(1 - (z / w) ** 2)), z, y, j)[0];
        };
        return (
          mix(
            cut(i - 1),
            cut(i),
            (y - head[i - 1][0]) / (head[i][0] - head[i - 1][0]),
          ) + d
        );
      };
      const detail = (points, side = 1, raise = 0.0015) =>
        points.map(([y, z, w]) => [at(y, z, raise), y, side * z, w]);
      sculpt(neck, ({ rings, bead, stroke }) => {
        rings(72, head.length - 1, (a, t, i, j) => {
          const [y, x, r, w] = head[j];
          const z = w * sin(a),
            h = x + r * cos(a);
          const [xx, ao] = cos(a) > 0 ? shape(h, z, y, j) : [h, 0.88];
          return [xx, y, z, 0, 0.075, z, y, 6 + xx, ao];
        });
        for (const k of [-1, 1]) {
          // Raised gold cheek ornament.
          stroke(
            detail(
              [
                [-0.025, 0.054, 0.0003],
                [-0.021, 0.068, 0.0018],
                [-0.008, 0.085, 0.0004],
              ],
              k,
            ),
            5,
            0.9,
          );
          bead(
            [at(-0.024, 0.043, 0.002), -0.024, k * 0.043],
            [0.002, 0.004, 0.003],
            5,
            0.81,
            5,
            4,
          );
          bead([0.0005, -0.024, k * 0.096], [0.018, 0.029, 0.014], 0, 0.15);
          bead([0.004, -0.045, k * 0.106], [0.01, 0.01, 0.01], 5, 1);
          bead(
            [0.004, -0.068, k * 0.108],
            [0.007, 0.018, 0.007],
            5,
            0.93,
            6,
            4,
          );
        }
        bead(
          [at(0.043, 0, 0.002), 0.045, 0],
          [0.0038, 0.011, 0.006],
          5,
          1,
          6,
          4,
        );

        // The hair flows from a low hairline into the knot. Use the same
        // curved surface to lay individual leaves on the circlet.
        function hair(a, t, lift = 0) {
          const front = cos(a),
            side = sin(a);
          const lower =
            -0.017 +
            0.092 * front +
            0.017 * side * front -
            0.012 * exp(-((side / 0.2) ** 2));
          const p = mix(
            Math.asin(clamp((lower - 0.027) / 0.137, -1, 1)),
            PI / 2,
            t,
          );
          const phase = 27 * a + sin(t * 3.42) * 2.1;
          const ridges = 1 + 0.011 * cos(phase) + 0.008 * sin(phase * 0.667);
          return [
            -0.016 + front * (0.13 + lift) * cos(p) * ridges,
            0.026 + (0.135 + lift) * sin(p),
            side * (0.116 + lift) * cos(p) * ridges,
          ];
        }
        rings(78, 16, (a, t) => {
          const phase = 27 * a + sin(t * 3.42) * 2.1;
          return [...hair(a, t), 2, 0.41, 0, 0, 0, 0.91 + 0.087 * cos(phase)];
        });
        if (!coat) {
          const bx = lead ? -0.119 : -0.15,
            by = lead ? 0.123 : 0.018,
            size = lead ? 0.078 : 0.076;
          rings(54, 14, (a, t) => {
            const p = t * PI,
              h = cos(p);
            const ridge = 1 + 0.053 * cos(15 * a + 1.6 * h);
            return [
              bx + size * 0.92 * cos(a) * sin(p) * ridge,
              by + h * size * 0.98,
              size * 1.07 * sin(a) * sin(p) * ridge,
              2,
              0.38,
              0,
              0,
              0,
              0.9 + 0.08 * cos(15 * a + 1.6 * h),
            ];
          });
          for (const k of [-1, 1]) {
            const path = [];
            for (let j = 0; j <= 18; j++) {
              const a = j * 0.135;
              const height = 0.19 + 0.074 * sin(a * 1.9);
              path.push([...hair(a * k, height, 0.003), 0.003]);
              if (lead && j % 2 === 1) {
                stroke(
                  [
                    [...hair((a - 0.12) * k, height - 0.01, 0.004), 0.001],
                    [...hair((a - 0.035) * k, height + 0.064, 0.007), 0.006],
                    [...hair((a + 0.083) * k, height + 0.128, 0.01), 0.0068],
                    [...hair((a + 0.157) * k, height + 0.204, 0.019), 0.0006],
                  ],
                  5,
                  0.98,
                  6,
                );
                bead(
                  hair((a - 0.066) * k, height - 0.034, 0.005),
                  [0.005, 0.005, 0.005],
                  3,
                  0.71,
                  6,
                  5,
                );
              }
            }
            stroke(path, 5, 0.83, 7);
            if (violet) {
              // A narrower tiara, two side combs and a low knot.
              const pearls = [];
              for (let j = 0; j <= 16; j++) {
                const a = j * 0.126;
                const h = 0.26 + 0.046 * sin(a * 2.8);
                pearls.push([...hair(k * a, h, 0.004), 0.0019]);
                if (j % 2 === 0)
                  bead(
                    hair(k * a, h + 0.01, 0.005),
                    [0.005, 0.005, 0.005],
                    3,
                    0.8,
                    6,
                    4,
                  );
              }
              stroke(pearls, 5, 0.82, 6);
              const [x, y, z] = hair(k * 1.38, 0.23, 0.009);
              for (let j = 0; j < 5; j++) {
                const angle = -0.36 - j * 0.36;
                const dx = 0.048 * sin(angle),
                  dy = 0.048 * cos(angle);
                stroke(
                  [
                    [x, y, z, 0.002],
                    [x + 0.65 * dx, y + 0.65 * dy, z + k * 0.005, 0.008],
                    [x + dx, y + dy, z, 0.0003],
                  ],
                  5,
                  0.85,
                  6,
                );
              }
              bead([x, y, z], [0.015, 0.014, 0.009], 3, 0.86, 8, 6);
            }
            const lock = [];
            for (let i = 0; i <= 10; i++) {
              const r = i / 10;
              const xyz = hair(
                k * (1.19 + 0.31 * (1 - r) + 0.072 * cos(5 * r)),
                0.35 - 0.42 * r,
                0.0005,
              );
              lock.push([...xyz, 0.007 * sin(r * PI) + 0.0004]);
            }
            stroke(lock, 2, 0.36, 8);
          }
          if (lead)
            bead(hair(0, 0.185, 0.011), [0.008, 0.013, 0.01], 5, 0.96, 7, 5);
        } else {
          // Swept quiff with a clean side part.
          rings(44, 14, (a, t) => {
            const r = sin(t * PI),
              z = 0.106 * cos(t * PI);
            const wave = 0.026 * sin(PI * t) ** 2;
            return [
              0.021 + 0.106 * r * cos(a) - wave,
              0.084 + 0.071 * r * sin(a) + 0.032 * t,
              z,
              2,
              0.35,
              0,
              0,
              0,
              0.93 + 0.062 * cos(23 * a + 0.7 * sin(PI * t)),
            ];
          });
          for (let k of [-1, 1]) {
            const trim = [];
            for (let j = 0; j <= 14; j++) {
              const a = k * (1.04 + 0.148 * j);
              trim.push([
                ...hair(a, 0.16 + 0.03 * sin(a), 0.003),
                0.005 * sin((PI * j) / 14) + 0.0007,
              ]);
            }
            stroke(trim, 5, 0.84);
            bead(
              hair(1.25 * k, 0.14, 0.005),
              [0.008, 0.012, 0.006],
              5,
              0.84,
              7,
              5,
            );
          }
        }
      });
    }
    makeHead();
    neck.position.set(0.03, 0.657, 0);

    // Each limb is one jointed surface. The frame turns gradually through
    // elbow or knee. Taper, muscle and heel remain visible in silhouette.
    const legProfile = [
      [-0.032, 0.042, 0.049, 0],
      [0, 0.071, 0.07, -0.004],
      [0.072, 0.084, 0.076, -0.009],
      [0.14, 0.082, 0.077, -0.009],
      [0.22, 0.078, 0.073, -0.004],
      [0.303, 0.069, 0.065, 0.001],
      [0.38, 0.058, 0.055, 0.002],
      [0.445, 0.049, 0.05, -0.001],
      [0.477, 0.049, 0.049, 0.001],
      [0.5, 0.05, 0.048, 0.002],
      [0.525, 0.048, 0.045, 0.001],
      [0.57, 0.05, 0.046, -0.004],
      [0.635, 0.058, 0.053, -0.011],
      [0.69, 0.058, 0.054, -0.014],
      [0.75, 0.052, 0.049, -0.012],
      [0.814, 0.043, 0.04, -0.007],
      [0.878, 0.034, 0.033, -0.003],
      [0.933, 0.03, 0.029, -0.001],
      [0.976, 0.03, 0.029, 0.001],
      [1, 0.031, 0.032, 0.001],
      [1.02, 0.026, 0.027, 0],
      [1.036, 0.009, 0.01, 0],
    ];
    const armProfile = [
      [-0.061, 0.008, 0.009, 0],
      [-0.044, 0.034, 0.035, 0],
      [-0.013, 0.047, 0.046, 0],
      [0.04, 0.054, 0.053, 0],
      [0.09, 0.053, 0.052, 0],
      [0.16, 0.047, 0.045, 0],
      [0.23, 0.046, 0.043, 0],
      [0.305, 0.045, 0.042, 0],
      [0.38, 0.041, 0.039, 0],
      [0.45, 0.035, 0.035, 0],
      [0.482, 0.034, 0.034, 0],
      [0.5, 0.035, 0.035, 0],
      [0.53, 0.034, 0.034, 0],
      [0.59, 0.039, 0.037, 0],
      [0.65, 0.04, 0.037, 0],
      [0.735, 0.035, 0.033, 0],
      [0.82, 0.029, 0.028, 0],
      [0.895, 0.024, 0.023, 0],
      [0.96, 0.021, 0.022, 0],
      [1, 0.021, 0.022, 0],
      [1.02, 0.017, 0.021, 0],
      [1.034, 0.007, 0.01, 0],
    ];
    function limb(profile, leg) {
      const n = 14;
      const rings = profile.map(([h, w, d, offset]) => {
        const width = coat ? 1.15 : 1;
        return {
          h,
          roll: ease((h - 0.431) / 0.138),
          points: Array.from({ length: n }, (_, i) => {
            const a = (turn * i) / n;
            return [cos(a) * w * width + offset, sin(a) * d * width];
          }),
        };
      });
      const draw = moving(
        sculpt(rig, ({ rings }) =>
          rings(n, profile.length - 1, (a, t, i, j) => {
            const [h] = profile[j];
            const c = leg ? 6 : lead ? 0 : 3;
            const occlusion = leg
              ? 0.69 + 0.31 * ease(h * 2.5)
              : 0.86 + 0.14 * ease(h * 6);
            return [
              0,
              0,
              0,
              c,
              leg ? 0.246 : lead ? 0.088 : 0.43,
              cos(a),
              h,
              leg ? (coat ? 0 : 3) : 4,
              occlusion,
            ];
          }),
        ),
      );
      return (start, hinge, end) => {
        const hi = hinge.clone().sub(start),
          lo = end.clone().sub(hinge);
        const upper = hi.clone().normalize(),
          lower = lo.clone().normalize();
        const side = lower.clone().cross(upper).normalize(),
          front = vec(),
          dir = vec(),
          o = vec();
        if (side.lengthSq() < 0.5) side.copy(Z);
        draw((add) => {
          for (const { h, roll, points } of rings) {
            dir.copy(upper).lerp(lower, roll).normalize();
            front.crossVectors(side, dir);
            if (h < 0.426) o.copy(start).addScaledVector(hi, 2 * h);
            else if (h > 0.574) o.copy(hinge).addScaledVector(lo, 2 * h - 1);
            else {
              const u = (h - 0.426) / 0.148;
              o.copy(hinge)
                .addScaledVector(hi, -0.148 * (1 - u) ** 2)
                .addScaledVector(lo, 0.148 * u * u);
            }
            for (const [r, b] of points)
              add(
                o.x + front.x * r + side.x * b,
                o.y + front.y * r + side.y * b,
                o.z + front.z * r + side.z * b,
              );
          }
        });
      };
    }

    function hand(k) {
      const g = group(rig);
      // Palm and five articulated fingers with a soft fan at the fingertips.
      const contour = [
        [-0.013, 0.017, 0.019, 0],
        [0, 0.019, 0.022, 0],
        [0.025, 0.018, 0.029, 0.002],
        [0.049, 0.017, 0.034, 0.004],
        [0.074, 0.014, 0.034, 0.003],
        [0.086, 0.011, 0.031, 0.001],
        [0.095, 0.004, 0.019, -0.001],
      ];
      sculpt(g, ({ rings, stroke }) => {
        rings(12, contour.length - 1, (a, t, i, j) => {
          const [x, h, w, dy] = contour[j];
          return [x, h * cos(a) + dy, w * sin(a), 0, 0.12];
        });
        for (let j = 0; j < 4; j++) {
          const length = [0.15, 0.164, 0.157, 0.135][j];
          const z1 = (j - 1.5) * 0.016 * k,
            z2 = z1 * 1.31;
          const dip = [0.001, -0.009, -0.018, -0.011][j];
          stroke(
            [
              [0.07, 0.003, z1, 0.009],
              [0.087, 0.002, z1, 0.0086],
              [
                mix(0.087, length, 0.4),
                0.002 + dip * 0.35,
                mix(z1, z2, 0.39),
                0.0078,
              ],
              [length - 0.01, dip, z2, 0.006],
              [length - 0.003, dip - 0.002, z2, 0.005],
              [length, dip - 0.004, z2, 0.0009],
            ],
            0,
            0.096,
            7,
          );
        }
        stroke(
          [
            [0.024, -0.002, -k * 0.016, 0.014],
            [0.042, -0.009, -k * 0.026, 0.013],
            [0.069, -0.02, -k * 0.04, 0.01],
            [0.086, -0.02, -k * 0.045, 0.008],
            [0.1, -0.017, -k * 0.047, 0.006],
            [0.104, -0.016, -k * 0.047, 0.001],
          ],
          0,
          0.11,
          8,
        );
      });
      return g;
    }

    // The support point is found on the actual sole at every shoe angle.
    const slipper = [
      [-0.049, -0.033, 0.009, 0.011],
      [-0.045, -0.031, 0.026, 0.021],
      [-0.032, -0.026, 0.036, 0.03],
      [-0.009, -0.02, 0.045, 0.035],
      [0.018, -0.019, 0.043, 0.036],
      [0.046, -0.024, 0.033, 0.034],
      [0.072, -0.031, 0.033, 0.037],
      [0.102, -0.042, 0.028, 0.042],
      [0.13, -0.046, 0.025, 0.044],
      [0.162, -0.048, 0.022, 0.036],
      [0.184, -0.048, 0.021, 0.027],
      [0.19, -0.048, 0.018, 0.023],
    ];
    function shoe() {
      const g = group(rig);
      sculpt(g, ({ rings }) => {
        rings(16, slipper.length - 1, (a, t, i, j) => {
          const [x, y, h, w] = slipper[j];
          return [
            x,
            y + h * cos(a),
            w * sin(a),
            9,
            0.54,
            0,
            0,
            0,
            0.87 + 0.13 * cos(a),
          ];
        });
        rings(16, 2, (a, t) => {
          const size = 1 - t * 0.998;
          return [
            0.19 + 0.002 * t,
            -0.048 + 0.018 * size * cos(a),
            0.023 * size * sin(a),
            5,
            0.57,
          ];
        });
        rings(16, 2, (a, t) => {
          const x = 0.079 + t * 0.016;
          return [x, -0.033 + 0.032 * cos(a), 0.042 * sin(a), 5, 0.74];
        });
      });
      return g;
    }
    const limbs = [-1, 1].map((k, i) => ({
      k,
      leg: limb(legProfile, true),
      arm: limb(armProfile, false),
      hand: hand(k),
      shoe: shoe(),
      foot: feet[i],
      knee: vec(),
      hip: vec(),
      ankle: vec(),
    }));

    // The teal tailcoat has two open panels, split at centre back.
    function tails() {
      const rows = 11,
        cols = 24;
      const drape = moving(
        sculpt(rig, ({ rings }) => {
          for (const k of [-1, 1])
            rings(
              cols,
              rows,
              (a, u, i) => {
                const c = sin(a * 2.59);
                return [
                  0,
                  0,
                  0,
                  i === 0 || i === cols ? 5 : 4,
                  0.4,
                  c,
                  u,
                  2,
                  0.92 + 0.07 * c,
                ];
              },
              false,
            );
        }),
      );
      return (t, energy, sway) => {
        const q = spine.quaternion,
          origin = spine.position,
          p = vec();
        drape((add) => {
          for (const k of [-1, 1])
            for (let j = 0; j <= rows; j++) {
              const u = j / rows,
                v = u * u;
              for (let i = 0; i <= cols; i++) {
                const h = i / cols,
                  a = mix(0.84 + 0.44 * u, PI - 0.038, h);
                const ripple = 0.023 * sin(16 * h - 1.2 * u + 2.5 * t) * u;
                const edge = ease(h * 1.29);
                const drop =
                  0.154 + 0.522 * edge - 0.094 * ease((h - 0.76) / 0.24);
                const depth = 0.105 + 0.061 * ease(2 * u) + 0.053 * v;
                const billow = sin(t * 5.6 + k * 0.82) * v;
                const x =
                  (depth + ripple) * cos(a) -
                  0.19 * v * edge -
                  0.025 * u -
                  0.037 * billow;
                const z =
                  (0.141 + 0.046 * ease(2 * u) + ripple + 0.029 * v) *
                    k *
                    sin(a) +
                  0.073 * k * v * edge +
                  0.048 * billow;
                const y =
                  0.133 - drop * u + 0.034 * billow + 0.029 * energy * v;
                p.set(x, y, z).applyQuaternion(q);
                const blend = 1 - ease(u / 0.82);
                add(
                  mix(x, p.x, blend) + origin.x,
                  mix(y, p.y, blend) + origin.y,
                  mix(z, p.z, blend) + origin.z,
                );
              }
            }
        });
      };
    }
    // The skirt is cut in two layers. A lower facing rides beneath the
    // pleated silk. Sample a moving envelope around the two thighs to lift
    // the skirt in front of the high knee, preserving the underlying folds.
    function skirt() {
      const n = lead ? 96 : 72;
      const layers = [
        { rows: lead ? 16 : 13, start: 0, lining: false },
        { rows: 5, start: 0.655, lining: true },
      ];
      const drape = moving(
        sculpt(rig, ({ rings }) => {
          for (const { rows, start, lining } of layers)
            rings(n, rows, (a, h) => {
              const u = mix(start, 1, h),
                pleat = cos(a * (lead ? 12 : 10));
              const ao =
                (lining ? 0.735 : 0.997) + 0.049 * pleat - 0.15 * exp(-u * 3);
              return [
                0,
                0,
                0,
                lining ? 4 : 3,
                lining ? 0.36 : 0.47,
                pleat,
                u,
                lining ? 0 : 2,
                ao,
              ];
            });
        }),
      );
      const p = vec();
      return (t, energy, sway) => {
        const q = spine.quaternion,
          origin = spine.position;
        const drift = sin(t * 4.5 + who + 0.31) * 0.112;
        const spring = Math.max(
          0,
          0.37 - Math.min(...limbs.map((l) => l.hip.y - l.knee.y)),
        );
        const legs = limbs.map(({ hip, knee }) => ({
          ax: hip.x,
          az: hip.z - origin.z,
          dx: knee.x - hip.x,
          dz: knee.z - hip.z,
          depth: Math.max(0.1, hip.y - knee.y),
        }));
        drape((add) => {
          for (const { rows, start, lining } of layers)
            for (let j = 0; j <= rows; j++) {
              const u = mix(start, 1, j / rows),
                v = u * u;
              const waist = 1 - ease(u / 0.38);
              const fullness = ease(u / 0.44);
              const width =
                0.104 + 0.052 * fullness + (lead ? 0.217 : 0.151) * v;
              const breadth =
                0.124 + 0.054 * fullness + (lead ? 0.185 : 0.135) * v;
              const wind = (0.021 * energy + 0.017) * v;
              const twist = 0.24 * sin(3.3 * t + who - u * 1.7) * u + drift * v;
              for (let i = 0; i < n; i++) {
                const a = (turn * i) / n + twist;
                const s = sin(a),
                  c = cos(a);
                const bunch =
                  (lead ? 12 : 10) * a +
                  0.82 +
                  sin(3 * a + t) +
                  0.38 * sin(7 * a - t * 2);
                const pleat =
                  (0.026 * sin(bunch) +
                    0.009 * cos(2 * bunch) +
                    0.014 * sin(5 * a + 3 * t)) *
                  u;
                const edge =
                  0.044 * sin(3 * a - t * 4.7) +
                  0.028 * cos(4 * a + t * 2.8) +
                  0.016 * sin(bunch);
                const ripple =
                  0.019 * sin(a + 4 * t) + 0.023 * cos(2 * a + 3 * t);
                const train = v * (0.105 - 0.097 * c) * (0.77 + 0.23 * energy);
                const length = lead ? 0.458 : 0.357;
                let x = c * (width + wind + ripple * v) - train;
                let y =
                  0.135 -
                  u * length * (1 - 0.182 * c) +
                  v *
                    (edge +
                      0.036 * energy +
                      0.37 * spring * Math.max(0, c) ** 2);
                let z =
                  s * (breadth + wind + ripple * v) +
                  drift * v * 0.38 +
                  u * sway * 0.027;
                p.set(x, y, z).applyQuaternion(q);
                x = mix(x, p.x, waist);
                y = mix(y, p.y, waist);
                z = mix(z, p.z, waist);
                // Intersect a rounded thigh with the current section of the
                // skirt. Its projected radius increases as the knee lifts.
                const r = sqrt(x * x + z * z),
                  nx = x / r,
                  nz = z / r;
                let enclosure = r;
                for (const l of legs) {
                  const reach = l.dx * nx + l.dz * nz;
                  const d =
                    Math.min(l.depth, -y) -
                    Math.max(0.071 - abs(l.depth + y), 0) ** 2 / 0.284;
                  const along = clamp(
                    (d +
                      (0.085 * reach) /
                        sqrt(reach * reach + l.depth * l.depth)) /
                      l.depth,
                  );
                  const thickness = 0.091 - 0.016 * along;
                  const radius = sqrt(
                    Math.max(
                      0,
                      thickness * thickness - (along * l.depth - d) ** 2,
                    ),
                  );
                  const extent =
                    nx * l.ax +
                    nz * l.az +
                    reach * along +
                    radius +
                    0.014 +
                    0.059 * u +
                    0.041 * v;
                  const gap = enclosure - extent;
                  enclosure +=
                    0.5 *
                    (sqrt(gap * gap + 0.0016) - gap) *
                    ease((0.087 - y) / 0.073);
                }
                const fold = pleat * (0.66 + 0.62 * u) + (lining ? -0.027 : 0);
                const swell = enclosure - r;
                x += nx * (fold + swell);
                z += nz * (fold + swell);
                if (lining) y -= 0.041 + 0.009 * cos(7 * a + 3 * t);
                add(x + origin.x, y + origin.y, z + origin.z);
              }
            }
        });
      };
    }
    const dress = coat ? tails() : skirt();

    // Cubic interpolation through choreographed attitudes and foot positions.
    function phrase(keys, t) {
      let i = 0;
      while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
      const b = keys[i],
        c = keys[i + 1],
        a = keys[Math.max(0, i - 1)],
        d = keys[Math.min(keys.length - 1, i + 2)];
      const h = c[0] - b[0],
        f = clamp((t - b[0]) / h),
        w = f * f * (3 - 2 * f);
      const start = (h * f * (1 - f) * (1 - f)) / (c[0] - a[0]),
        end = (-h * f * f * (1 - f)) / (d[0] - b[0]);
      return b
        .slice(1)
        .map(
          (x, j) =>
            mix(x, c[j + 1], w) +
            (c[j + 1] - a[j + 1]) * start +
            (d[j + 1] - x) * end,
        );
    }
    // Three phrases. Each arm is written as upper and lower azimuth and
    // elevation (degrees). The spine and gaze have their own timing.
    const solo = [
      [-0.22, 28, -39, 78, -16, 33, -38, 78, -15, -0.43, -0.22, -0.22, -0.32],
      [0.15, 52, -12, 87, 8, -4, -24, 27, -36, -0.15, -0.17, -0.27, -0.08],
      [0.48, 33, 13, 71, 34, -42, -14, -18, -28, -0.28, -0.105, -0.14, 0.1],
      [0.76, 46, 31, 69, 48, -54, -6, -40, -21, -0.32, -0.13, -0.18, 0.13],
      [0.995, 61, 24, 95, 31, -27, 16, -4, 9, -0.18, -0.056, -0.2, 0.045],
      [1.19, 24, 28, 67, 41, -14, 2, 11, -17, -0.28, -0.03, -0.37, -0.016],
      [1.41, 22, 56, 78, 78, -51, 7, -28, -12, -0.39, -0.098, -0.2, 0.19],
      [1.635, 31, 47, 78, 71, -34, -18, -4, -26, -0.38, -0.114, -0.23, 0.13],
      [1.91, 21, 13, 67, 20, 8, -37, 46, -46, -0.23, -0.242, -0.38, -0.19],
      [2.2, 3, -17, 34, -37, 16, -12, 51, -2, -0.41, -0.16, -0.19, -0.1],
      [2.42, 34, -19, 67, -16, 9, 31, 55, 51, -0.2, 0.036, -0.27, 0.08],
      [2.7, 33, 5, 64, 32, 24, 58, 81, 77, -0.5, 0.054, -0.29, 0.19],
      [3.03, -8, 10, 16, 1, 35, 37, 62, 52, -0.33, -0.048, -0.14, 0.14],
      [3.32, 15, 42, 73, 68, 32, 52, 80, 70, -0.12, 0.023, -0.2, 0.17],
      [3.68, 26, 31, 51, 52, -36, 14, -13, 1, -0.33, -0.035, -0.15, 0.085],
      [4.1, 62, -4, 91, -18, -41, -31, -6, -35, -0.22, -0.27, -0.26, -0.21],
    ];
    const counterpoint = [
      [-0.25, 4, 1, 35, -11, 25, -52, 57, -31, 0.14, -0.03, 0.22, 0.06],
      [0.39, 26, 44, 71, 61, -25, -42, -5, -59, 0.32, -0.15, 0.25, 0.12],
      [0.82, 27, 36, 56, 41, 24, -34, 60, -22, 0.24, -0.04, 0.17, 0.12],
      [1.15, 7, -13, 38, -26, 42, -23, 86, -6, 0.16, -0.18, 0.16, -0.05],
      [1.42, 11, -23, 32, -45, 29, 24, 72, 43, 0.33, -0.136, 0.13, 0.1],
      [1.67, 2, 6, 37, -9, 25, 47, 76, 69, 0.3, -0.032, 0.15, 0.18],
      [2.14, 19, 9, 31, 5, 14, 15, 45, 16, 0.18, 0.02, 0.38, 0.03],
      [2.56, 25, 42, 64, 61, 16, -21, 41, -38, 0.38, -0.04, 0.27, 0.071],
      [3.13, 24, 17, 43, 36, 11, 23, 25, 16, 0.09, -0.08, 0.2, 0.11],
      [3.73, 43, -23, 68, -12, 13, -12, 51, -28, 0.25, -0.19, 0.23, -0.13],
      [4.25, 23, 26, 56, 51, 24, 28, 51, 42, 0.16, 0.08, 0.17, 0.17],
    ];
    const echo = [
      [-0.25, -11, -38, 12, -49, 32, 11, 57, 31, 0.35, -0.08, 0.26, 0.07],
      [0.52, 13, -3, 35, -16, 18, 42, 48, 55, 0.51, 0.023, 0.22, 0.15],
      [1.15, 22, 37, 51, 59, 21, -24, 37, -39, 0.38, -0.16, 0.19, 0.04],
      [1.55, -15, 27, 8, 18, 34, -34, 75, -19, 0.53, -0.126, 0.23, 0.04],
      [1.91, 21, 1, 52, -19, 24, 5, 51, 18, 0.39, -0.117, 0.14, -0.06],
      [2.34, -9, 45, 32, 65, 22, 38, 75, 52, 0.21, 0.055, 0.28, 0.23],
      [2.87, 17, 3, 43, -11, 17, 34, 45, 49, 0.47, -0.106, 0.22, 0.14],
      [3.41, 36, -22, 71, -14, 41, -19, 83, -17, 0.22, -0.25, 0.33, -0.1],
      [3.99, 24, 27, 62, 43, -15, -6, 1, -18, 0.53, -0.153, 0.13, 0.079],
    ];

    function reach(l, az, el, az2, el2, wrist) {
      const { k } = l;
      const ray = (a, b) => {
        a *= PI / 180;
        b *= PI / 180;
        return vec(
          cos(b) * sin(a),
          sin(b),
          k * cos(b) * cos(a),
        ).applyQuaternion(spine.quaternion);
      };
      const start = vec(-0.001, 0.452, k * shoulder)
        .applyQuaternion(spine.quaternion)
        .add(spine.position);
      const upper = ray(az, el),
        fore = ray(az2, el2);
      const elbow = V(start, upper, 0.302 * stretch),
        end = V(elbow, fore, 0.257 * stretch);
      l.arm(start, elbow, end);
      const x = ray(az2 + 6, el2 - 8 + wrist);
      // Use a tangent to the arm arc. This keeps the palms relaxed as the
      // fingers trace a path through fifth position above the head.
      const y = ray(az2 + 6, el2 + 82 + wrist),
        z = x.clone().cross(y);
      const basis = new T.Matrix4().makeBasis(x, y, z);
      l.hand.position.copy(end);
      l.hand.quaternion.setFromRotationMatrix(basis);
      l.hand.rotateX(k * (0.12 + wrist * 0.03));
    }

    // Swing trajectory measured relative to the interpolation between two
    // planted toes. The rear leg extends before the knee comes through.
    const swing = [
      [0, 0, 0, 1.19],
      [0.09, -0.147, 0.041, 1.69],
      [0.18, -0.314, 0.097, 1.905],
      [0.265, -0.398, 0.156, 1.945],
      [0.4, -0.306, 0.201, 1.81],
      [0.51, -0.146, 0.181, 1.51],
      [0.627, 0.037, 0.153, 1.22],
      [0.753, 0.157, 0.139, 1.026],
      [0.834, 0.172, 0.104, 0.893],
      [0.924, 0.059, 0.034, 0.733],
      [1, 0, 0, 0.59],
    ];
    const stride = lead ? 0.37 : violet ? 0.43 : 0.46;
    const base = lead ? 0.127 : violet ? 0.589 : 0.826;
    const support = lead ? 0.11 : violet ? 0.209 : 0.227;
    function pose(p, ms, path, forward, marks) {
      // A soft 70 mm fade on the inside only. The brightening is an
      // illustration, never an input to the clearance calculation.
      const lamp = common.spot.value;
      const depth = lamp.z - Math.hypot(p.x - lamp.x, p.z - lamp.y);
      material.uniforms.spill.value = lead ? 0 : ease(depth / 0.07);
      const t = ms * 0.001,
        phase = (PI * (t - base)) / stride;
      const airborne = 0.5 - 0.5 * cos(2 * phase),
        sway = cos(phase),
        reachBeat = 0.5 - 0.5 * sin(phase);
      const delta = (time, span) =>
        path((time + span) * 1000).sub(path((time - span) * 1000));
      // The corps can travel sideways. Look through turns on the measured
      // paths so the feet stay planted when a track changes direction.
      function heading(time) {
        if (lead) return forward;
        const velocity = delta(time, 0.37);
        return (
          PI + (violet ? 0.08 : 0.093) + (violet ? 0.57 : 0.53) * velocity.z
        );
      }
      const yaw = heading(t);
      rig.position.copy(p);
      rig.rotation.y = yaw;
      const attitude = phrase(lead ? solo : violet ? counterpoint : echo, t);
      // In the two-wing blocking the dancers pass shoulder to shoulder.
      // Fold the inside arms in as the opposing hands sweep overhead.
      const wings = marks && marks[1][0] - marks[0][0] > 4000;
      const cross = (begin, end) =>
        ease((t - begin + 0.31) / 0.31) * (1 - ease((t - end) / 0.31));
      const early = wings ? cross(0.655, 1.07) : 0,
        late = wings ? cross(2.98, 3.6) : 0;
      function soften(target, amount) {
        if (amount > 0)
          target.forEach(
            (value, i) => (attitude[i] = mix(attitude[i], value, amount)),
          );
      }
      const opening = ease((t - 0.525) / 0.62),
        exit = ease((t - 2.87) / 0.78);
      if (lead) {
        soften(
          [
            54 - 48 * opening,
            38 - 46 * opening,
            73 - 29 * opening,
            51 - 54 * opening,
            -64 + 26 * opening,
            46 + 21 * opening,
            7 + 34 * opening,
            68 + 15 * opening,
            -0.23 - 0.21 * opening,
            -0.144 + 0.096 * opening,
            -0.11 - 0.31 * opening,
            0.21 - 0.206 * opening,
          ],
          early,
        );
        soften(
          [
            3 + 27 * exit,
            57 + 9 * exit,
            72 + 26 * exit,
            76 + 12 * exit,
            41 - 47 * exit,
            24 - 41 * exit,
            61 - 44 * exit,
            39 - 56 * exit,
            -0.15 - 0.18 * exit,
            -0.06,
            -0.19,
            0.08 + 0.077 * exit,
          ],
          late,
        );
      } else if (violet) {
        soften(
          [
            -13 + 31 * opening,
            12 + 33 * opening,
            28 + 18 * opening,
            6 + 45 * opening,
            78 + 14 * opening,
            -23 + 20 * opening,
            112 + 9 * opening,
            -10 + 29 * opening,
            0.13 + 0.188 * opening,
            -0.125 + 0.089 * opening,
            0.11 + 0.12 * opening,
            0.1 - 0.11 * opening,
          ],
          early,
        );
      } else {
        soften(
          [
            -72 + 15 * exit,
            13 - 39 * exit,
            -59 + 14 * exit,
            -3 - 28 * exit,
            47 - 25 * exit,
            17 + 14 * exit,
            66 + 8 * exit,
            31 + 19 * exit,
            0.27 + 0.094 * exit,
            -0.095,
            0.24,
            0.177,
          ],
          late,
        );
      }
      const [turnout, lean, look, chin] = attitude.slice(8);
      const weight = lead ? 0.024 : 0.036;
      const centre = spine.position;
      centre.set(
        0,
        (lead
          ? 0.9 + (0.114 + 0.022 * reachBeat) * airborne
          : 0.902 + 0.076 * airborne) * stretch,
        -weight * sway,
      );
      spine.rotation.set(
        0.062 * sin(t * 5 + who) + 0.026 * sway,
        turnout + 0.055 * sin(phase),
        lean + 0.024 * cos(2 * phase - 0.2),
        "YXZ",
      );
      const blink = (start, end) =>
        ease((t - start) / 0.08) * (1 - ease((t - end) / 0.118));
      const open = lead
        ? ease((t - 0.56) / 0.152) -
          blink(0.951, 1.05) -
          blink(1.86, 2.12) -
          blink(3.14, 3.22)
        : 1 - blink(0.63 * who + 1, 0.63 * who + 1.07);
      const lift = lead
        ? 0.048 +
          0.085 * ease((t - 0.56) / 0.16) +
          0.056 * ease((t - 1.13) / 0.24)
        : 0.048;
      neck.rotation.set(
        0.053 * cos(4 * t + who),
        look + 0.039 * sin(phase - 0.63),
        chin - lean * 0.45 + lift,
        "YXZ",
      );
      material.uniforms.gaze.value.set(
        open,
        0.0031 * cos(t * 4.27),
        0.0022 + 0.0016 * sin(t * 5.7 + 0.48),
      );

      // Determine both contacts for a sidestep at the instant of weight
      // transfer. Place the supporting feet far enough apart to let the
      // free knee pass through, even when the path turns across the stage.
      function stepMark(time, k) {
        const headingAtStep = heading(time);
        const placement = vec(
          lead ? 0.097 : 0.131,
          0,
          k * (lead ? 0.092 : 0.149),
        ).applyAxisAngle(Y, headingAtStep);
        return placement.add(path(time * 1000));
      }
      function contact(time, k) {
        const mark = stepMark(time, k);
        if (lead) return mark;
        for (const direction of [-1, 1]) {
          const next = time + direction * stride,
            axis = Z.clone().applyAxisAngle(Y, heading((time + next) * 0.5));
          const other = stepMark(next, -k);
          const separation = k * (mark.dot(axis) - other.dot(axis));
          mark.addScaledVector(axis, k * 0.5 * Math.max(0, 0.22 - separation));
        }
        return mark;
      }
      for (const l of limbs) {
        const { k } = l;
        const cycle = stride * 2,
          shift = base + (k > 0 ? stride : 0);
        const middle =
          shift + Math.floor((t - shift + support) / cycle) * cycle;
        const since = t - middle;
        const f = clamp((since - support) / (cycle - 2 * support));
        const travel = ease(f);
        const [sweep, heel, angle] = phrase(swing, f);
        const draw =
          lead && sweep < 0
            ? sweep * (1 + (0.306 * reachBeat - 0.045) * airborne)
            : sweep;
        const progress = clamp((since + support) / (support * 2));
        const pitch =
          f > 0
            ? angle
            : 0.17 +
              0.42 * (1 - ease(progress / 0.45)) +
              1.02 * ease((progress - 0.39) / 0.61);
        const flex = lead ? 1 : 0.68;
        const toeAngle = pitch * flex;
        const facing = mix(heading(middle), heading(middle + cycle), travel);
        const s = sin(toeAngle),
          c = cos(toeAngle);
        let clearance = 0;
        for (const [x, y, h] of slipper)
          clearance = Math.max(clearance, s * x - c * y + abs(h * c));
        const toe = l.foot;
        toe.copy(contact(middle, k)).lerp(contact(middle + cycle, k), travel);
        toe.add(
          vec(
            draw * (lead ? 1 : 0.46),
            heel * (lead ? 1 : 0.51),
            k * 0.043 * sin(PI * f),
          ).applyAxisAngle(Y, facing),
        );
        l.air = sin(PI * f);
        if (!lead) {
          const sweepBack = violet && !wings && k > 0 ? cross(1.328, 1.438) : 0;
          const style = vec(
            0.12 + draw * 0.59 - 0.138 * sweepBack,
            0.51 * heel,
            k * (0.109 - (coat ? 0.083 * late : 0)) - 0.17 * sweepBack,
          )
            .applyAxisAngle(Y, yaw)
            .add(p);
          toe.lerp(style, ease(l.air * 1.16));
        }
        l.shoe.rotation.set(
          0,
          facing - yaw - k * (lead ? 0.24 : 0.264),
          -toeAngle,
          "YXZ",
        );
        l.ankle.copy(toe).sub(p).applyAxisAngle(Y, -yaw);
        l.ankle.add(
          vec(-(0.189 * c - 0.067 * s), clearance, 0).applyAxisAngle(
            Y,
            l.shoe.rotation.y,
          ),
        );
      }
      if (!lead) {
        const overlap = 0.117 - (limbs[1].ankle.z - limbs[0].ankle.z);
        for (const l of limbs) {
          const nudge =
            l.k *
            0.5 *
            (overlap + sqrt(overlap * overlap + 0.000011)) *
            ease(l.air / 0.18);
          l.ankle.z += nudge;
          l.foot.add(vec(0, 0, nudge).applyAxisAngle(Y, yaw));
        }
      }
      for (const l of limbs) {
        const k = l.k;
        l.shoe.position.copy(l.ankle);
        const legLength = 0.896 * stretch;
        l.hip
          .set(-0.008, 0, k * 0.081 * broad)
          .applyAxisAngle(Y, 0.113 * sin(phase) + 0.28 * turnout);
        const radius =
          (l.hip.x - l.ankle.x) ** 2 + (centre.z + l.hip.z - l.ankle.z) ** 2;
        // A short easing section before maximum reach avoids popping the knee
        // in and out of extension when the other foot takes the weight.
        const limit =
          l.ankle.y + sqrt(Math.max(0.03, legLength * legLength - radius));
        centre.y =
          Math.min(centre.y, limit) -
          Math.max(0.034 - abs(centre.y - limit), 0) ** 2 / 0.136;
      }
      for (const l of limbs) {
        const { k, hip, knee, ankle } = l;
        hip.add(centre);
        const leg = ankle.clone().sub(hip),
          axis = leg.clone().normalize();
        const bend = vec(1, 0, k * (lead ? 0.315 : 0.54 - 0.4 * early));
        bend.addScaledVector(axis, -bend.dot(axis)).normalize();
        const half = 0.449 * stretch;
        const forward = sqrt(
          Math.max(0.00003, half * half - leg.lengthSq() * 0.25),
        );
        knee.copy(hip).lerp(ankle, 0.5).addScaledVector(bend, forward);
        l.leg(hip, knee, ankle);
        const j = k < 0 ? 0 : 4;
        reach(l, ...attitude.slice(j, j + 4), 6 * sin(t * 4.8 - k));
      }
      dress(t, airborne, sway);
    }
    return { rig, pose, feet };
  }
  return [0, 1, 2].map(character);
}

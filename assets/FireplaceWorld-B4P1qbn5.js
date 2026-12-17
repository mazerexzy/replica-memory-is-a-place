import{$ as e,A as t,B as n,F as r,G as i,J as a,M as o,P as s,R as c,T as l,Z as ee,_ as u,et as d,t as f,u as p,x as m,z as h}from"./three-core-DpkKsfQw.js";import{c as te,i as ne,n as re,r as ie,t as ae,u as g}from"./index-BtkcXJK4.js";import{n as oe,r as se,t as ce}from"./atmosphere-D7DRTb8v.js";var _=class{id=`fireplace`;group=new l;bottleAnchor=new d(0,1.45,0);bottleRotationY=-.16;theme=`dark`;defaultCamera={position:[-1.05,3.45,11.4],target:[-1.18,3.02,0],fov:31};lighting={bgColor:`#120b07`,fogColor:`#140c08`,fogDensity:.024,ambientColor:`#5c3d2a`,ambientIntensity:.58,keyColor:`#ffb16b`,keyIntensity:1.78,keyPosition:[-8.5,6.2,5.5],rimColor:`#9fb3c7`,rimIntensity:.72,rimPosition:[9.5,5.8,-5.2],fillColor:`#d9a476`,fillIntensity:.44,exposure:1.05,bloomStrength:.16,bloomThreshold:1.24,grainAmount:.028};fireLight=null;hearthBounceLight=null;flameMaterials=[];smokeMaterials=[];hearthRayMaterials=[];alpineViewMat=null;blizzard=null;particleFields=[];emberBedMat=null;fgLeftPost=null;fgRightPost=null;textures=[];init(n){this.group.name=`FireplaceWorld`;let d=g(`#281910`,`#0d0704`,8,4,4),_=g(`#1e130c`,`#0a0502`,6,3,2),v=g(`#332014`,`#120a05`,3,2,1),y=te(`#2e2a27`,2,2.4),b=te(`#252220`,1,1),x=ne();this.textures.push(d.map,d.normalMap,d.roughnessMap,_.map,_.normalMap,_.roughnessMap,v.map,v.normalMap,v.roughnessMap,y.map,y.normalMap,y.roughnessMap,b.map,b.normalMap,b.roughnessMap);let le=new r({map:d.map,normalMap:d.normalMap,normalScale:new e(.85,.85),roughnessMap:d.roughnessMap,roughness:.86,metalness:.01,envMapIntensity:.24}),S=new r({map:_.map,normalMap:_.normalMap,normalScale:new e(1.05,1.05),roughnessMap:_.roughnessMap,roughness:.78,metalness:.02,envMapIntensity:.38}),C=new r({map:v.map,normalMap:v.normalMap,normalScale:new e(1.2,1.2),roughnessMap:v.roughnessMap,roughness:.72,metalness:.02,envMapIntensity:.45}),ue=new r({map:y.map,normalMap:y.normalMap,normalScale:new e(1.35,1.35),roughnessMap:y.roughnessMap,roughness:.88,metalness:.04,envMapIntensity:.36}),de=new r({map:b.map,normalMap:b.normalMap,normalScale:new e(.65,.65),color:new u(`#2c2825`),roughness:.88,metalness:.02,envMapIntensity:.2}),w=new r({color:1709845,roughness:.5,metalness:.82,roughnessMap:x,envMapIntensity:.9}),T=new r({color:new u(`#b68b46`),metalness:.88,roughness:.34,roughnessMap:x,envMapIntensity:1.25}),E=new o(new c(38,38),le);E.rotation.x=-Math.PI/2,E.receiveShadow=!0,this.group.add(E);let D=new o(new c(38,38),S);D.rotation.x=Math.PI/2,D.position.y=12.2,this.group.add(D);for(let e=-8;e<=6;e+=4.2){let t=new o(new f(34,.56,.46,3,.04),C);t.position.set(0,11.7,e),this.group.add(t)}let O=new o(new f(.75,13,.85,2,.04),C);O.position.set(-5.45,6.5,5.1),this.fgLeftPost=O,this.group.add(O);let k=new o(new f(.78,13,.85,2,.04),C);k.position.set(3.25,6.5,5.1),this.fgRightPost=k,this.group.add(k);let A=new o(new p(11,13,1.2),S);A.position.set(-12.2,6.5,-8.8),A.receiveShadow=!0,this.group.add(A);let j=new o(new p(5.6,13,1.4),S);j.position.set(.4,6.5,-8.8),j.receiveShadow=!0,this.group.add(j);let et=new o(new p(10,13,1.2),S);et.position.set(14,6.5,-8.8),this.group.add(et);let tt=new o(new f(6.3,2.6,1.45,3,.04),S);tt.position.set(6.1,11.2,-8.8),this.group.add(tt);let M=new o(new f(6.4,.34,1.75,4,.04),C);M.position.set(6.1,1.32,-8.65),M.receiveShadow=!0,this.group.add(M);let N=new o(new p(6.2,1.2,1.5),S);N.position.set(6.1,.6,-8.75),this.group.add(N);for(let e of[3.26,8.94]){let t=new o(new f(.24,8.8,.36,3,.03),C);t.position.set(e,5.75,-8.25),this.group.add(t)}let P=new o(new f(.16,8.6,.22,2,.02),w);P.position.set(6.1,5.75,-8.32),this.group.add(P);for(let e of[3.65,6.95]){let t=new o(new f(5.8,.12,.2,2,.02),w);t.position.set(6.1,e,-8.32),this.group.add(t)}let F=new o(new f(.06,.22,.06,2,.01),T);F.position.set(5.96,4.35,-8.18);let I=new o(new f(.05,.32,.05,2,.01),T);I.position.set(5.92,4.22,-8.1),this.group.add(F,I);let nt=new i({transparent:!0,depthWrite:!1,uniforms:{uFrostColor:{value:new u(`#c8dff2`)}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform vec3 uFrostColor;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
        }
        void main() {
          // Frost clings naturally to outer window frame & mullion corners
          float borderX = max(smoothstep(0.14, 0.0, vUv.x), smoothstep(0.86, 1.0, vUv.x));
          float borderY = max(smoothstep(0.12, 0.0, vUv.y), smoothstep(0.88, 1.0, vUv.y));
          float mull = smoothstep(0.045, 0.0, abs(vUv.x - 0.5)) * 0.55;
          float n = noise(vUv * 28.0) * 0.6 + noise(vUv * 65.0) * 0.4;
          float frost = clamp((max(borderX, borderY) + mull) * (0.55 + n * 0.8), 0.0, 1.0);
          float alpha = 0.07 + frost * 0.24;
          gl_FragColor = vec4(uFrostColor, alpha);
        }
      `}),L=new o(new c(5.6,8.5),nt);L.position.set(6.1,5.75,-8.42),this.group.add(L);let R=new i({uniforms:{uTime:{value:0},uLightSwell:{value:1}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform float uLightSwell;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float hash1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        float noise1(float x) {
          float i = floor(x), f = fract(x);
          return mix(hash1(i), hash1(i + 1.0), f * f * (3.0 - 2.0 * f));
        }
        float fbm1(float x) {
          return noise1(x) * 0.55 + noise1(x * 2.3 + 4.1) * 0.28 + noise1(x * 5.7 + 9.2) * 0.17;
        }

        // Soft organic spruce treeline height silhouette (varied widths & misty alpine boughs)
        float pineCanopy(float x, float density, float seed) {
          float warpedX = x + fbm1(x * 3.5 + seed) * 0.045;
          float col = floor(warpedX * density);
          float fx = fract(warpedX * density) - 0.5;
          float h = 0.32 + hash1(col + seed) * 0.68;
          float wScale = 1.65 + hash1(col * 2.3 + seed) * 1.35;
          float lean = (hash1(col * 3.1 + seed) - 0.5) * 0.16;
          float taper = max(0.0, 1.0 - abs(fx - lean) * wScale);
          float boughs = 0.78 + 0.22 * sin(taper * 18.0 + hash1(col) * 10.0);
          return pow(taper, 1.25) * h * boughs;
        }

        void main() {
          vec2 uv = vUv;
          // Deep velvety Chamonix midnight alpine twilight gradient
          vec3 skyTop = vec3(0.032, 0.062, 0.105);
          vec3 skyMid = vec3(0.078, 0.138, 0.215);
          vec3 skyMist = vec3(0.165, 0.245, 0.335);
          vec3 col = mix(skyMist, skyMid, smoothstep(0.08, 0.52, uv.y));
          col = mix(col, skyTop, smoothstep(0.48, 0.94, uv.y));

          // Crisp circular pinpoint alpine stars high in night sky (no square grid cells!)
          vec2 starUv = uv * vec2(130.0, 100.0);
          vec2 sg = floor(starUv);
          vec2 sf = fract(starUv) - 0.5;
          float starDot = smoothstep(0.18, 0.02, length(sf));
          float star = step(0.9955, hash(sg)) * starDot * smoothstep(0.55, 0.9, uv.y);
          col += vec3(0.75, 0.86, 0.98) * star * 0.65;

          // Far jagged snow-covered Mont Blanc peak ridge bathed in pale blue moonlight
          float farPeak = 0.36 + fbm1(uv.x * 3.6 + 0.8) * 0.32 + abs(sin(uv.x * 5.8 + 0.4)) * 0.08;
          float farMask = smoothstep(farPeak + 0.014, farPeak - 0.012, uv.y);
          float slopeShade = smoothstep(farPeak - 0.07, farPeak, uv.y);
          float snowVeins = fbm1(uv.x * 22.0 + uv.y * 8.0);
          vec3 farMtn = mix(vec3(0.08, 0.14, 0.21), vec3(0.28, 0.39, 0.50), slopeShade * (0.55 + snowVeins * 0.45));
          // Atmospheric valley mist lifting near mountain base
          farMtn = mix(farMtn, vec3(0.18, 0.26, 0.35), smoothstep(0.38, 0.12, uv.y) * 0.55);
          col = mix(col, farMtn, farMask);

          // Mid-distance misty snow-dusted spruce hillside
          float midHill = 0.24 + fbm1(uv.x * 4.5 + 3.2) * 0.11 + pineCanopy(uv.x, 26.0, 11.0) * 0.09;
          float midMask = smoothstep(midHill + 0.01, midHill - 0.008, uv.y);
          vec3 midCol = mix(vec3(0.055, 0.098, 0.148), vec3(0.15, 0.22, 0.30), smoothstep(0.12, midHill, uv.y) * 0.6);
          col = mix(col, midCol, midMask);

          // Foreground dark nocturnal Chamonix fir silhouettes (soft out-of-focus bokeh feel)
          float nearTrees = 0.14 + fbm1(uv.x * 6.0 + 7.4) * 0.06 + pineCanopy(uv.x, 15.0, 42.0) * 0.14;
          float nearMask = smoothstep(nearTrees + 0.012, nearTrees - 0.01, uv.y);
          vec3 nearCol = mix(vec3(0.025, 0.045, 0.072), vec3(0.07, 0.11, 0.16), smoothstep(nearTrees - 0.03, nearTrees, uv.y));
          col = mix(col, nearCol, nearMask);

          // Soft wintry mist rising along the bottom snowy slope
          col = mix(col, vec3(0.16, 0.23, 0.31), smoothstep(0.16, 0.0, uv.y) * 0.45);

          gl_FragColor = vec4(col * uLightSwell, 1.0);
          #include <colorspace_fragment>
        }
      `});this.alpineViewMat=R;let z=new o(new c(16,13),R);z.position.set(6.4,5.7,-14.8),this.group.add(z);let rt=Math.round(420*n.quality.particleMultiplier);this.blizzard=re({count:rt,bounds:[8.8,9.4,4.8],center:[6.1,5.5,-10.4]}),this.group.add(this.blizzard.points);let B=new l;B.position.set(-4.5,0,-8);let V=new o(new f(4.5,8.6,1.9,3,.05),ue);V.position.set(0,7.75,0),V.castShadow=!0,V.receiveShadow=!0,B.add(V);for(let e of[-1.78,1.78]){let t=new o(new f(.95,3.3,1.9,3,.04),ue);t.position.set(e,1.65,0),t.receiveShadow=!0,B.add(t)}let H=new o(new f(5.3,.38,2.75,4,.04),de);H.position.set(0,.19,.42),H.receiveShadow=!0,B.add(H);let U=new o(new f(5.15,.38,2.32,4,.045),C);U.position.set(0,3.48,.24),U.castShadow=!0,U.receiveShadow=!0,B.add(U);for(let e of[-1.85,1.85]){let t=new o(new f(.14,.48,.45,2,.015),w);t.position.set(e,3.12,.96),B.add(t)}let it=[[0,0],[.24,0],[.34,.28],[.32,.56],[.16,.78],[.19,.88],[.14,.88],[.12,.76]].map(([t,n])=>new e(t,n)),at=new o(new t(it,32),new r({color:2761759,roughness:.74,metalness:.06}));at.position.set(1.65,3.67,.72),B.add(at);let ot=[[0,0],[.16,0],[.15,.05],[.05,.14],[.04,.44],[.1,.52],[.08,.54]].map(([t,n])=>new e(t,n)),st=new o(new t(ot,24),T);st.position.set(1.12,3.67,.82);let ct=new o(new m(.036,.042,.56,14),new r({color:0xe2d8c5,roughness:.72}));ct.position.set(1.12,3.67+.52+.27,.82),B.add(st,ct);let lt=new o(new p(3.45,3.45,1.1),new r({color:591365,roughness:.98}));lt.position.set(0,1.75,-1.25),B.add(lt);let ut=new r({color:1512466,roughness:.88,metalness:.35}),dt=new o(new f(2.75,2.85,.14,2,.02),ut);dt.position.set(0,1.72,-.74),B.add(dt);let en=new o(new ee(.75,.04,8,28,Math.PI),w);en.position.set(0,1.95,-.71),B.add(en),this.emberBedMat=ce();let W=new c(2.35,1.15,32,18),G=W.attributes.position;for(let e=0;e<G.count;e++){let t=G.getX(e),n=G.getY(e),r=Math.hypot(t*.85,n*1.65),i=Math.max(0,1-r*r)*.24,a=(Math.sin(t*9.5+n*6.2)*.04+Math.cos(t*15-n*11)*.022)*Math.max(.2,1-r);G.setZ(e,i+a)}W.computeVertexNormals();let K=new o(W,this.emberBedMat);K.rotation.x=-Math.PI/2,K.position.set(0,.39,-.08),B.add(K);for(let e of[-.72,.72]){let t=new o(new m(.036,.048,.62,12),w);t.position.set(e,.66,.36);let n=new o(new a(.068,16,12),T);n.position.set(e,.99,.36);let r=new o(new f(.06,.07,.92,2,.01),w);r.position.set(e,.5,-.08),B.add(t,n,r)}let tn=new o(new p(1.65,.05,.05),w);tn.position.set(0,.54,.24),B.add(tn);let nn=new r({map:v.map,normalMap:v.normalMap,normalScale:new e(1.4,1.4),color:new u(`#23160e`),emissive:new u(`#802404`),emissiveIntensity:.42,roughness:.94});for(let e of[{pos:[-.28,.62,-.02],rot:[.16,.34,1.46],len:1.54,rad:.115},{pos:[.34,.66,-.14],rot:[-.2,-.44,1.36],len:1.46,rad:.12},{pos:[.02,.84,-.12],rot:[.24,.14,1.66],len:1.34,rad:.095},{pos:[-.14,.56,.16],rot:[-.12,.52,1.54],len:1.14,rad:.085}]){let t=new m(e.rad*.85,e.rad*1.1,e.len,12,8),n=t.attributes.position;for(let e=0;e<n.count;e++){let t=n.getX(e),r=n.getY(e),i=n.getZ(e),a=1+Math.sin(r*14+t*22)*.1+Math.cos(i*18)*.05;n.setXYZ(e,t*a,r,i*a)}t.computeVertexNormals();let r=new o(t,nn);r.position.set(...e.pos),r.rotation.set(...e.rot),B.add(r)}let rn=new r({map:v.map,normalMap:v.normalMap,normalScale:new e(1.1,1.1),color:new u(`#472e1e`),roughness:.88}),an=new r({color:new u(`#9c7954`),roughness:.82});for(let e of[[2.12,.48,.85],[2.35,.48,.87],[2.23,.67,.86]]){let t=new o(new m(.1,.11,.92,10),[rn,an,an]);t.rotation.x=Math.PI/2,t.rotation.z=(e[0]-2.25)*.4,t.position.set(...e),B.add(t)}for(let e of[{w:2.05,h:1.9,x:0,z:-.08,ry:0,seed:0},{w:1.55,h:1.58,x:-.42,z:.04,ry:.28,seed:1.7},{w:1.48,h:1.52,x:.44,z:-.1,ry:-.26,seed:3.1},{w:1.32,h:1.34,x:-.12,z:.1,ry:.12,seed:5.4}]){let t=oe();t.uniforms.uSeed.value=e.seed;let n=new o(new c(e.w,e.h),t);n.position.set(e.x,.52+e.h*.45,e.z),n.rotation.y=e.ry,this.flameMaterials.push(t),B.add(n)}this.fireLight=new h(`#ff7e2e`,17,24,1.45),this.fireLight.position.set(.15,1.55,1.18),B.add(this.fireLight),this.hearthBounceLight=new h(`#d96820`,4.8,18,1.65),this.hearthBounceLight.position.set(1.6,3.6,3.6),B.add(this.hearthBounceLight);let on=ae(`#ff9642`,.045),q=new o(new c(3.8,11.5),on);q.position.set(2.1,2.2,2.4),q.rotation.set(.18,.25,-1.12);let sn=ae(`#ffb066`,.036),J=new o(new c(2.6,9.5),sn);J.position.set(1.6,1.8,1.8),J.rotation.set(.12,-.18,-1.24),this.hearthRayMaterials.push(on,sn),B.add(q,J),this.group.add(B);let Y=new l,cn=new o(new f(2.15,.14,2.15,3,.015),w);cn.position.y=.07,Y.add(cn);let X=new o(new f(2.44,1.16,2.44,3,.03),C);X.position.y=.72,X.castShadow=!0,X.receiveShadow=!0,Y.add(X);let ln=new o(new f(2.5,.032,2.5,2,.008),T);ln.position.y=1.32,Y.add(ln);let Z=new o(new f(2.74,.115,2.74,5,.025),de);Z.position.y=1.392,Z.castShadow=!0,Z.receiveShadow=!0,Y.add(Z);let un=new s({color:new u(`#4a1f0c`),roughness:.24,metalness:.04,clearcoat:.65,clearcoatRoughness:.28}),dn=(e,t,n,r)=>{let i=new a(.14,20,16),s=i.attributes.position;for(let e=0;e<s.count;e++){let t=s.getX(e),n=s.getY(e),r=s.getZ(e);n<0&&(n*=.62);let i=Math.max(0,n/.14);t*=1.12-i*.45,r*=.88-i*.35,s.setXYZ(e,t,n,r)}i.computeVertexNormals();let c=new o(i,un);return c.position.set(e,1.525,t),c.rotation.set(.25,n,.18),c.scale.setScalar(r),c};Y.add(dn(-.96,.82,.5,1)),Y.add(dn(-.74,.98,-.9,.86));let Q=new o(new f(.36,.075,.24,3,.01),T);Q.position.set(.95,1.488,.86),Q.rotation.y=-.34,Y.add(Q);let $=new o(new p(.28,.016,.016),new r({color:0x9c7b55,roughness:.85}));$.position.set(.84,1.458,1.06),$.rotation.y=.22;let er=new o(new a(.016,8,8),new r({color:1446416,roughness:.95}));er.position.set(.98,1.458,1.03),Y.add($,er),this.group.add(Y);for(let e of[{w:6.5,h:6.2,pos:[-3.8,4.4,-5.8],opacity:.085,speed:.17},{w:7.2,h:5.5,pos:[-1.2,4,-4.6],opacity:.07,speed:.14}]){let t=se(`#c9a789`,e.opacity,e.speed),n=new o(new c(e.w,e.h),t);n.position.set(...e.pos),this.smokeMaterials.push(t),this.group.add(n)}let tr=ie({species:`hearth-sparks`,count:Math.round(95*n.quality.particleMultiplier),bounds:[5.5,5.2,4.5],center:[-3.8,2.6,-5.8],color:`#ff9d42`,secondaryColor:`#ffd488`,size:6.5,opacity:.44,speed:.34,lightFocus:[-4.4,1.4,-7],lightRadius:4.8}),nr=ie({species:`sun-dust`,count:Math.round(85*n.quality.particleMultiplier),bounds:[11,6.8,7.5],center:[-.8,3.3,.6],color:`#ffd09e`,secondaryColor:`#b8c9dc`,size:12,opacity:.26,speed:.11,lightFocus:[-1.5,2.4,-1.5],lightRadius:6.2});this.particleFields.push(tr,nr),this.group.add(tr.points,nr.points);let rr=new h(`#000000`,0,.01);rr.position.set(0,-100,0),this.group.add(rr)}update(e,t,n,r,i=0){let a=.86+Math.sin(t*5.7)*.075+Math.sin(t*11.3+1.4)*.048+Math.cos(t*3.1)*.055;this.fireLight&&(this.fireLight.intensity=17.5*a,this.fireLight.position.x=.15+Math.sin(t*4.6)*.13,this.fireLight.position.y=1.55+Math.cos(t*6.1)*.07),this.hearthBounceLight&&(this.hearthBounceLight.intensity=5*a),this.emberBedMat&&(this.emberBedMat.uniforms.uTime.value=t,this.emberBedMat.uniforms.uPulse.value=a);for(let e=0;e<this.flameMaterials.length;e++)this.flameMaterials[e].uniforms.uTime.value=t+e*1.9,this.flameMaterials[e].uniforms.uIntensity.value=a;let o=[.045,.036];for(let e=0;e<this.hearthRayMaterials.length;e++)this.hearthRayMaterials[e].uniforms.uTime.value=t+e*1.5,this.hearthRayMaterials[e].uniforms.uOpacity.value=o[e]*a*(1-r*.7);let s=[.085,.07];for(let e=0;e<this.smokeMaterials.length;e++)this.smokeMaterials[e].uniforms.uTime.value=t+e*3.2,this.smokeMaterials[e].uniforms.uOpacity.value=s[e]*(1-r*.65);this.blizzard&&this.blizzard.update(t),this.alpineViewMat&&(this.alpineViewMat.uniforms.uLightSwell.value=.93+.12*Math.sin(t*.32+.8));let c=1-r*.45;for(let e of this.particleFields)e.update(t,n.x,n.y,i,c);if(this.fgLeftPost&&this.fgRightPost){let e=r*4.4;this.fgLeftPost.position.x=-5.45-e,this.fgRightPost.position.x=3.25+e;let t=r<.88;this.fgLeftPost.visible=t,this.fgRightPost.visible=t}}dispose(){this.textures.forEach(e=>e.dispose()),this.textures=[],this.group.traverse(e=>{(e instanceof o||e instanceof n)&&(e.geometry.dispose(),Array.isArray(e.material)?e.material.forEach(e=>e.dispose()):e.material.dispose())})}};export{_ as FireplaceWorld};
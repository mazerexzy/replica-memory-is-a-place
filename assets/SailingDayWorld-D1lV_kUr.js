import{$ as e,B as t,C as n,F as r,G as i,J as a,K as o,M as s,O as ee,R as c,T as l,_ as u,et as d,q as f,t as p,u as te,x as ne,z as re}from"./three-core-DpkKsfQw.js";import{l as m,r as h,s as g}from"./index-BtkcXJK4.js";function ie(){return new i({uniforms:{uTime:{value:0},uSunDir:{value:new d(-.38,.52,-.76).normalize()},uDeepColor:{value:new u(`#082a44`)},uShallowColor:{value:new u(`#1d6c8c`)},uSkyColor:{value:new u(`#b6d8eb`)},uSunColor:{value:new u(`#fff7e4`)},uFogColor:{value:new u(`#b8d6e6`)},uFogDensity:{value:.019}},vertexShader:`
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;

      float wave(vec2 p, float t) {
        float w = 0.0;
        w += sin(p.x * 0.42 + p.y * 0.18 + t * 1.15) * 0.085;
        w += sin(p.x * -0.28 + p.y * 0.55 + t * 0.92) * 0.065;
        w += sin(p.x * 0.85 - p.y * 0.62 + t * 1.65) * 0.028;
        w += cos(p.x * 1.45 + p.y * 1.12 - t * 2.1) * 0.014;
        return w;
      }

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        // Calm ripples slightly closer to the stone plinth so it feels like a serene sea basin
        float dist = length(worldPos.xz);
        float calmFactor = smoothstep(1.2, 6.5, dist) * 0.85 + 0.15;
        float h = wave(worldPos.xz, uTime) * calmFactor;
        worldPos.y += h;
        vWorldPos = worldPos.xyz;
        vWaveH = h;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying float vWaveH;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float waterDetail(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 0.42 + p.y * 0.18 + t * 1.15) * 0.085;
        h += sin(p.x * -0.28 + p.y * 0.55 + t * 0.92) * 0.065;
        h += noise(p * 1.6 + vec2(t * 0.35, -t * 0.25)) * 0.06;
        h += noise(p * 4.5 - vec2(t * 0.55, t * 0.45)) * 0.03;
        h += noise(p * 10.5 + vec2(-t * 0.8, t * 0.65)) * 0.012;
        return h;
      }

      // Shimmering cellular sea caustics visible in clear Mediterranean shallows
      float caustics(vec2 p, float t) {
        vec2 p1 = p * 0.85 + vec2(t * 0.18, -t * 0.12);
        vec2 p2 = p * 1.15 - vec2(t * 0.14, t * 0.19);
        float c1 = abs(sin(p1.x + sin(p1.y + t * 0.4)) * cos(p1.y + cos(p1.x - t * 0.3)));
        float c2 = abs(sin(p2.x - cos(p2.y - t * 0.5)) * cos(p2.y + sin(p2.x + t * 0.35)));
        float net = pow(1.0 - min(c1, c2), 5.0);
        return net;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float eps = 0.08;
        float hC = waterDetail(xz, uTime);
        float hX = waterDetail(xz + vec2(eps, 0.0), uTime);
        float hZ = waterDetail(xz + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3(hC - hX, eps * 1.35, hC - hZ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.6);

        // Shallow turquoise near central stone plinth -> deep Aegean sapphire toward horizon
        float plinthDist = length(xz);
        float shallowMask = exp(-plinthDist * 0.16);
        vec3 waterCol = mix(uDeepColor, uShallowColor, clamp(shallowMask * 0.9 + vWaveH * 2.2, 0.0, 1.0));

        // Luminous underwater caustics near the submerged limestone steps
        float caust = caustics(xz, uTime) * smoothstep(14.0, 1.5, plinthDist);
        waterCol += vec3(0.45, 0.84, 0.96) * caust * 0.28;

        // Sky Fresnel reflection
        vec3 col = mix(waterCol, uSkyColor, fresnel * 0.72);

        // Crisp sun sparkle specular glints across sunlit Mediterranean micro-ripples
        vec3 H = normalize(uSunDir + V);
        float specTight = pow(max(dot(N, H), 0.0), 190.0);
        float specSparkle = pow(max(dot(N, H), 0.0), 42.0);
        float specBroad = pow(max(dot(N, H), 0.0), 14.0);
        col += uSunColor * (specTight * 2.4 + specSparkle * 0.32 + specBroad * 0.14);

        // Delicate organic waterline sea-foam lapping around central limestone plinth
        vec2 boxD = abs(xz) - vec2(1.42);
        float sdBox = length(max(boxD, 0.0)) + min(max(boxD.x, boxD.y), 0.0);
        float foamNoise = noise(xz * 3.8 + vec2(uTime * 0.25, -uTime * 0.2));
        float ripple = sin(sdBox * 13.0 - uTime * 2.2 + foamNoise * 3.0) * 0.5 + 0.5;
        float foam = smoothstep(0.45, 0.0, abs(sdBox)) * (0.35 + 0.65 * ripple * foamNoise) * 0.46;
        col = mix(col, vec3(0.94, 0.97, 0.99), foam);

        // Luminous atmospheric sea-horizon mist blend (softens far edge seamlessly into sky)
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 1.95));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `})}function ae(){return new i({transparent:!0,depthWrite:!1,blending:2,uniforms:{uTime:{value:0},uColor:{value:new u(`#a4e3fa`)},uOpacity:{value:.24}},vertexShader:`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 6.5;
        float t = uTime * 0.75;
        float a = sin(p.x + sin(p.y + t)) * cos(p.y + cos(p.x - t * 0.8));
        float b = sin(p.x * 1.4 - cos(p.y * 1.3 - t * 1.1)) * cos(p.y * 1.2 + sin(p.x * 1.1 + t * 0.7));
        float net = pow(1.0 - min(abs(a), abs(b)), 4.5);
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x)
                   * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float alpha = net * edge * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `})}function oe(){return new i({side:1,depthWrite:!1,uniforms:{uSunDir:{value:new d(-.45,.42,-.78).normalize()},uZenithColor:{value:new u(`#19496e`)},uMidColor:{value:new u(`#4c85a8`)},uHorizonColor:{value:new u(`#b6d4e3`)},uSunColor:{value:new u(`#fff6e5`)}},vertexShader:`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,fragmentShader:`
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, y));
        col = mix(col, uZenithColor, smoothstep(0.22, 0.82, y));

        // Soft Mediterranean afternoon sun glow
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.28;
        col += uSunColor * pow(sunDot, 180.0) * 0.85;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `})}var _=class{id=`sailing-day`;group=new l;bottleAnchor=new d(0,1.32,0);bottleRotationY=-.14;theme=`light`;defaultCamera={position:[-1.1,3.38,11.4],target:[-1.18,2.94,0],fov:31};lighting={bgColor:`#285675`,fogColor:`#8eb5cb`,fogDensity:.011,ambientColor:`#9ac6de`,ambientIntensity:.72,keyColor:`#fff6e4`,keyIntensity:1.88,keyPosition:[-9.2,11.8,6.4],rimColor:`#6dc4e2`,rimIntensity:.92,rimPosition:[7.5,4.8,-7.2],fillColor:`#9ec4d6`,fillIntensity:.44,exposure:.98,bloomStrength:.12,bloomThreshold:1.34,grainAmount:.02};waterMat=null;causticMat=null;mistFields=[];sailboatGroup=null;textures=[];init(t){this.group.name=`SailingDayWorld`;let d=oe(),_=new s(new a(88,36,24),d);this.group.add(_),this.waterMat=ie();let v=t.quality.tier===`high`?96:t.quality.tier===`medium`?72:48,se=new c(140,140,v,v),y=new s(se,this.waterMat);y.rotation.x=-Math.PI/2,y.position.y=0,this.group.add(y);let b=m(`#e5dfd4`,1.6,1.4),x=m(`#657980`,1.5,1.2),S=g(`#f0ece4`,.12,.12),C=g(`#eeeae1`,1,1);this.textures.push(b.map,b.normalMap,b.roughnessMap,x.map,x.normalMap,x.roughnessMap,S.map,S.normalMap,S.roughnessMap,C.map,C.normalMap,C.roughnessMap);let w=new r({map:b.map,normalMap:b.normalMap,normalScale:new e(1.05,1.05),roughnessMap:b.roughnessMap,roughness:.82,metalness:.01,envMapIntensity:.42}),T=new r({map:x.map,normalMap:x.normalMap,normalScale:new e(.95,.95),roughness:.24,metalness:.06,envMapIntensity:.88}),ce=new r({map:S.map,normalMap:S.normalMap,normalScale:new e(.22,.22),roughnessMap:S.roughnessMap,roughness:.9,metalness:0,envMapIntensity:.36}),le=new r({map:C.map,normalMap:C.normalMap,normalScale:new e(.24,.24),roughnessMap:C.roughnessMap,roughness:.9,metalness:0,envMapIntensity:.36}),E=new l,ue=new s(new p(3.4,.5,3.4,3,.05),new r({map:x.map,color:new u(`#205064`),roughness:.55,metalness:.04}));ue.position.y=-.34,E.add(ue);let D=new s(new p(2.88,.5,2.88,4,.045),T);D.position.y=.07,D.receiveShadow=!0,E.add(D);let O=new s(new te(2.74,.032,2.74),new r({color:4543321,roughness:.9}));O.position.y=.33,E.add(O);let k=new s(new p(2.76,.48,2.76,4,.04),w);k.position.y=.58,k.castShadow=!0,k.receiveShadow=!0,E.add(k);let A=new s(new p(2.68,.39,2.68,4,.038),w);A.position.y=1.015,A.castShadow=!0,A.receiveShadow=!0,E.add(A);let j=new s(new p(2.8,.11,2.8,5,.03),w);j.position.y=1.265,j.castShadow=!0,j.receiveShadow=!0,E.add(j);let de=new r({map:b.map,normalMap:b.normalMap,normalScale:new e(.4,.4),color:new u(`#dbd4c6`),roughness:.56}),et=new r({color:new u(`#6f8590`),roughness:.38}),M=(e,t,n,r,i,a)=>{let o=new ee(.14,3),c=o.attributes.position;for(let e=0;e<c.count;e++){let t=c.getX(e),a=c.getY(e),o=c.getZ(e),s=1+Math.sin(t*11+o*9)*.08;c.setXYZ(e,t*n*s,a*r,o*i*s)}o.computeVertexNormals();let l=new s(o,a);return l.position.set(e,1.32+r*.09,t),l.rotation.y=e*2.1,l.castShadow=!0,l};E.add(M(-.98,.88,1.25,.52,.95,de)),E.add(M(-.78,1.04,.82,.44,.72,et)),this.causticMat=ae();let N=new s(new c(2.68,1.05),this.causticMat);N.position.set(0,.66,1.405),E.add(N);let P=new s(new c(2.72,2.72),this.causticMat);P.rotation.x=-Math.PI/2,P.position.set(0,1.325,0),E.add(P),this.group.add(E);let F=new l;F.position.set(6.9,0,-15.5),F.rotation.y=-.28;let I=new o,L=3.75,R=8.4,z=2.05,B=4.95;I.moveTo(-3.75,-2.2),I.lineTo(-3.75,R),I.lineTo(L,R),I.lineTo(L,-2.2),I.lineTo(z,-2.2),I.lineTo(z,B),I.absarc(0,B,z,0,Math.PI,!1),I.lineTo(-2.05,-2.2),I.closePath();let V=new n(I,{depth:1.35,bevelEnabled:!0,bevelThickness:.22,bevelSize:.18,bevelSegments:6,curveSegments:40});V.translate(0,0,-.675);let H=new s(V,ce);H.position.y=-.35,H.castShadow=!0,H.receiveShadow=!0,F.add(H);let U=new s(new p(1.15,6.2,6.4,5,.14),le);U.position.set(3.55,2.3,-3.3),U.castShadow=!0,U.receiveShadow=!0,F.add(U);let tt=new s(new p(4.6,1.3,3.2,4,.12),le);tt.position.set(4.5,.22,-.5),F.add(tt);let nt=new i({transparent:!0,depthWrite:!1,uniforms:{uColor:{value:new u(`#eef7fc`)}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float ring = smoothstep(1.0, 0.45, d) * smoothstep(0.15, 0.62, d);
          gl_FragColor = vec4(uColor, ring * 0.58);
        }
      `});for(let e of[-2.9,2.9]){let t=new s(new p(1.96,.62,1.82,3,.08),T);t.position.set(e,.12,0),F.add(t);let n=new s(new c(4.2,3.6),nt);n.rotation.x=-Math.PI/2,n.position.set(e,.13,0),F.add(n)}this.group.add(F);let rt=new i({transparent:!0,depthWrite:!1,uniforms:{uColor:{value:new u(`#7aa2ba`)}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float ridge = 0.05
            + exp(-pow((vUv.x - 0.72) * 5.0, 2.0)) * 0.28
            + exp(-pow((vUv.x - 0.56) * 4.2, 2.0)) * 0.16
            + exp(-pow((vUv.x - 0.18) * 3.8, 2.0)) * 0.11;
          float mask = smoothstep(ridge + 0.015, ridge - 0.015, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
          float fade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          gl_FragColor = vec4(uColor, mask * fade * 0.45);
          #include <colorspace_fragment>
        }
      `}),W=new s(new c(96,12),rt);W.position.set(0,4.8,-56),this.group.add(W),this.sailboatGroup=new l,this.sailboatGroup.position.set(8.8,.12,-22.5),this.sailboatGroup.rotation.y=-.22;let G=new o;G.moveTo(-.95,.22),G.lineTo(.95,.24),G.quadraticCurveTo(.86,.02,.68,-.02),G.lineTo(-.78,-.02),G.quadraticCurveTo(-.92,.04,-.95,.22);let K=new n(G,{depth:.36,bevelEnabled:!0,bevelThickness:.03,bevelSize:.02,bevelSegments:2});K.translate(0,0,-.18);let it=new s(K,new r({color:1848391,roughness:.42})),q=new s(new te(1.88,.055,.38),new r({color:0xf4f1ea,roughness:.52}));q.position.y=.24;let J=new s(new ne(.02,.028,2.65,8),new r({color:0xd9d4cb,metalness:.5,roughness:.4}));J.position.set(-.08,1.54,0);let Y=new o;Y.moveTo(0,0),Y.lineTo(1.12,.06),Y.quadraticCurveTo(.42,1.35,0,2.52),Y.closePath();let X=new f(Y,12),Z=X.attributes.position;for(let e=0;e<Z.count;e++){let t=Z.getX(e),n=Z.getY(e);Z.setZ(e,Math.sin(Math.min(1,t)*Math.PI)*Math.sin(Math.min(1,n/2.5)*Math.PI)*.16)}X.computeVertexNormals();let at=new r({color:0xf7f4ed,emissive:new u(`#dbd6cc`),emissiveIntensity:.16,roughness:.72,side:2}),ot=new s(X,at);ot.position.set(-.06,.3,0);let Q=new o;Q.moveTo(-.14,.06),Q.lineTo(-.92,0),Q.lineTo(-.14,2.02),Q.closePath();let st=new s(new f(Q),at);st.position.set(-.02,.3,0);let ct=new i({transparent:!0,depthWrite:!1,uniforms:{uSailCol:{value:new u(`#e8f3f9`)},uHullCol:{value:new u(`#132c40`)}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform vec3 uSailCol, uHullCol;
        varying vec2 vUv;
        void main() {
          float stripes = 0.55 + 0.45 * sin(vUv.y * 38.0);
          float hullBand = smoothstep(0.24, 0.04, vUv.y) * smoothstep(0.0, 0.06, vUv.y);
          float sailBand = smoothstep(0.18, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          float horiz = smoothstep(0.0, 0.32, vUv.x) * smoothstep(1.0, 0.68, vUv.x);
          vec3 col = mix(uSailCol, uHullCol, hullBand * 0.85);
          float alpha = (hullBand * 0.45 + sailBand * 0.32) * horiz * stripes;
          gl_FragColor = vec4(col, alpha);
        }
      `}),$=new s(new c(2.1,3.6),ct);$.rotation.x=-Math.PI/2,$.position.set(.02,-.02,1.9),this.sailboatGroup.add(it,q,J,ot,st,$),this.group.add(this.sailboatGroup);let lt=h({species:`sea-mist`,count:Math.round(130*t.quality.particleMultiplier),bounds:[15,6.5,10],center:[0,2.8,-2.5],color:`#e3f6ff`,secondaryColor:`#fff9e6`,size:15,opacity:.34,speed:.2,lightFocus:[-1.5,3.2,-1],lightRadius:7.5}),ut=h({species:`sea-mist`,count:Math.round(45*t.quality.particleMultiplier),bounds:[10,5.2,5],center:[0,2.4,3.8],color:`#ffffff`,secondaryColor:`#bce8fa`,size:18,opacity:.24,speed:.15,lightFocus:[0,2.6,1.5],lightRadius:6});this.mistFields.push(lt,ut),this.group.add(lt.points,ut.points);for(let e=0;e<3;e++){let e=new re(`#000000`,0,.01);e.position.set(0,-100,0),this.group.add(e)}}update(e,t,n,r,i=0){this.waterMat&&(this.waterMat.uniforms.uTime.value=t),this.causticMat&&(this.causticMat.uniforms.uTime.value=t,this.causticMat.uniforms.uOpacity.value=.24*(1-r*.45));let a=1-r*.45;for(let e of this.mistFields)e.update(t,n.x,n.y,i,a);this.sailboatGroup&&(this.sailboatGroup.position.x=8.95+Math.sin(t*.055)*.65,this.sailboatGroup.rotation.z=Math.sin(t*.9)*.03,this.sailboatGroup.position.y=.14+Math.sin(t*1.2)*.035)}dispose(){this.textures.forEach(e=>e.dispose()),this.textures=[],this.group.traverse(e=>{(e instanceof s||e instanceof t)&&(e.geometry.dispose(),Array.isArray(e.material)?e.material.forEach(e=>e.dispose()):e.material.dispose())})}};export{_ as SailingDayWorld};
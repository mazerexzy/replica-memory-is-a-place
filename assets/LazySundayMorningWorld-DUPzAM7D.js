import{$ as e,A as t,B as n,F as r,G as i,I as a,J as o,M as s,P as c,R as l,T as u,Z as ee,_ as d,et as f,g as te,k as ne,t as p,u as m,x as h,z as re}from"./three-core-DpkKsfQw.js";import{a as ie,i as ae,l as oe,o as se,r as ce,s as le,t as ue}from"./index-BtkcXJK4.js";function de(e=0){return new i({transparent:!0,side:2,depthWrite:!1,uniforms:{uTime:{value:0},uPhase:{value:e},uBaseColor:{value:new d(`#eae5dc`)},uSunColor:{value:new d(`#fff9ee`)},uShadowColor:{value:new d(`#c2bbb0`)}},vertexShader:`
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying float vFold;
      varying float vBreeze;

      void main() {
        vUv = uv;
        vec3 p = position;

        // Hang factor: 0 at curtain rod (top), 1 at loose bottom hem
        float hang = pow(1.0 - uv.y, 1.25);

        // Permanent tailored vertical linen pleats
        float pleats = sin(uv.x * 24.0 + uPhase) * 0.16 + sin(uv.x * 46.0) * 0.05;

        // Slow organic morning breeze billowing inward into the bedroom
        float t = uTime * 0.65 + uPhase;
        float billow = (
          sin(uv.y * 2.8 - t * 1.1 + uv.x * 2.2) * 0.42 +
          cos(uv.y * 4.5 - t * 0.75 - uv.x * 3.1) * 0.18 +
          0.25
        ) * hang;

        float swayX = sin(uv.y * 2.2 - t * 0.85) * 0.22 * hang;

        p.x += swayX;
        p.z += pleats + billow;

        vFold = pleats;
        vBreeze = billow;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,fragmentShader:`
      uniform vec3 uBaseColor;
      uniform vec3 uSunColor;
      uniform vec3 uShadowColor;
      varying vec2 vUv;
      varying float vFold;
      varying float vBreeze;

      void main() {
        // Subtle woven sheer linen grain
        float weaveX = sin(vUv.x * 320.0) * 0.5 + 0.5;
        float weaveY = sin(vUv.y * 420.0) * 0.5 + 0.5;
        float weave = 0.94 + (weaveX * 0.03 + weaveY * 0.03);

        // Deep soft shadow inside concave folds, luminous backlit glow on outward crests
        float crest = smoothstep(-0.18, 0.2, vFold + vBreeze * 0.3);
        vec3 col = mix(uShadowColor, uBaseColor, crest);

        // Warm translucent morning sunlight pouring through sheer center folds
        float backlight = smoothstep(0.15, 0.85, 1.0 - abs(vUv.x - 0.5) * 1.4) * smoothstep(0.0, 0.75, vUv.y);
        col = mix(col, uSunColor, backlight * 0.32 * crest);
        col *= weave;

        // Slightly more opaque in deep pleats, airily sheer on stretched fabric
        float alpha = mix(0.84, 0.62, crest) * smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `})}var g=class{id=`lazy-sunday`;group=new u;bottleAnchor=new f(0,1.45,0);bottleRotationY=-.14;theme=`light`;defaultCamera={position:[-1.1,3.46,11.6],target:[-1.22,3.04,0],fov:31};lighting={bgColor:`#cfc9bf`,fogColor:`#d9d3c9`,fogDensity:.017,ambientColor:`#f2ece2`,ambientIntensity:.62,keyColor:`#fff5e0`,keyIntensity:1.68,keyPosition:[-9.8,10.6,5.2],rimColor:`#eae3d6`,rimIntensity:.64,rimPosition:[7.5,5.2,-6.8],fillColor:`#dcd6cb`,fillIntensity:.36,exposure:.99,bloomStrength:.05,bloomThreshold:1.55,grainAmount:.02};curtainMaterials=[];rayMaterials=[];dustFields=[];duvetMesh=null;sunPatchMesh=null;textures=[];init(n){this.group.name=`LazySundayMorningWorld`;let f=le(`#ded8ce`,1.6,1.2),g=se(`#ccc4b5`,3.4,3.4),_=oe(`#d2cbc0`,1.3,1.3),v=ie(`#e6e1d7`,10,10),y=ie(`#c2b7a5`,14,14),et=ae();this.textures.push(f.map,f.normalMap,f.roughnessMap,g.map,g.normalMap,g.roughnessMap,_.map,_.normalMap,_.roughnessMap,v.map,v.normalMap,v.roughnessMap,y.map,y.normalMap,y.roughnessMap);let b=new r({map:f.map,normalMap:f.normalMap,normalScale:new e(.28,.28),roughnessMap:f.roughnessMap,roughness:.92,metalness:0,envMapIntensity:.3}),x=new r({color:new d(`#d2ccc2`),roughness:.86,metalness:0,envMapIntensity:.34}),tt=new r({map:f.map,color:new d(`#c2bcb1`),roughness:.94,metalness:0,envMapIntensity:.25}),nt=new r({map:g.map,normalMap:g.normalMap,normalScale:new e(.45,.45),roughnessMap:g.roughnessMap,roughness:.64,metalness:.02,envMapIntensity:.45}),S=new r({map:_.map,normalMap:_.normalMap,normalScale:new e(.85,.85),roughnessMap:_.roughnessMap,roughness:.72,metalness:.02,envMapIntensity:.46}),C=new r({color:new d(`#8e7a5e`),metalness:.86,roughness:.34,roughnessMap:et,envMapIntensity:1.15}),w=new r({color:new d(`#c4bdb0`),roughness:.74,metalness:.04,envMapIntensity:.38}),rt=new c({map:v.map,normalMap:v.normalMap,normalScale:new e(.62,.62),roughnessMap:v.roughnessMap,roughness:.96,metalness:0,sheen:.45,sheenColor:new d(`#fffdf8`),sheenRoughness:.85,envMapIntensity:.26}),T=new c({map:y.map,normalMap:y.normalMap,normalScale:new e(.85,.85),roughness:.97,metalness:0,sheen:.35,sheenColor:new d(`#efe9dd`),sheenRoughness:.9,envMapIntensity:.22}),E=new s(new l(42,42),nt);E.rotation.x=-Math.PI/2,E.receiveShadow=!0,this.group.add(E);let D=new s(new l(42,42),tt);D.rotation.x=Math.PI/2,D.position.y=13.8,this.group.add(D);let O=new s(new m(16,14.5,1.2),b);O.position.set(-9.2,7.25,-10.2),O.receiveShadow=!0,this.group.add(O);let it=(e,t,n,r)=>{let i=.075,a=.055,o=new s(new p(n,i,a,2,.015),x);o.position.set(e,t+r/2,-9.58);let c=new s(new p(n,i,a,2,.015),x);c.position.set(e,t-r/2,-9.58);let l=new s(new p(i,r,a,2,.015),x);l.position.set(e-n/2,t,-9.58);let u=new s(new p(i,r,a,2,.015),x);u.position.set(e+n/2,t,-9.58),this.group.add(o,c,l,u)};it(-5.6,5.4,5.2,6.8),it(-5.6,1.15,5.2,1.15);let at=new s(new p(16.2,.34,.12,2,.015),x);at.position.set(-9.2,.17,-9.56);let ot=new s(new p(16.2,.05,.16,2,.015),x);ot.position.set(-9.2,.35,-9.54),this.group.add(at,ot);let k=new s(new m(12,14.5,1.2),tt);k.position.set(13.8,7.25,-10.2),k.receiveShadow=!0,this.group.add(k);let st=new s(new m(9.6,3.2,1.2),b);st.position.set(3.3,12.6,-10.2),this.group.add(st);let ct=new s(new m(9.6,.85,1.3),b);ct.position.set(3.3,.425,-10.15),this.group.add(ct);let lt=new s(new p(9.5,.12,1.65,3,.025),S);lt.position.set(3.3,.91,-9.98),this.group.add(lt);for(let e of[-1.14,7.74]){let t=new s(new p(.2,10.2,.34,3,.025),w);t.position.set(e,5.95,-9.92),this.group.add(t)}let ut=new s(new p(.16,10.2,.22,3,.02),w);ut.position.set(3.3,5.95,-9.96),this.group.add(ut);for(let e of[4.2,7.8]){let t=new s(new p(8.9,.1,.16,2,.018),w);t.position.set(3.3,e,-9.96),this.group.add(t)}let dt=new s(new p(.055,.28,.04,2,.01),C);dt.position.set(3.26,4.65,-9.82);let en=new s(new p(.04,.3,.045,2,.012),C);en.position.set(3.24,4.5,-9.74),this.group.add(dt,en);let tn=new i({uniforms:{uTop:{value:new d(`#cfdbe3`)},uMid:{value:new d(`#efeae0`)},uWarm:{value:new d(`#fff5df`)}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform vec3 uTop, uMid, uWarm;
        varying vec2 vUv;
        void main() {
          vec3 c = mix(uWarm, uMid, smoothstep(0.05, 0.55, vUv.y));
          c = mix(c, uTop, smoothstep(0.5, 0.95, vUv.y));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }
      `}),nn=new s(new l(18,14),tn);nn.position.set(3.3,6.2,-14.8),this.group.add(nn);let A=new s(new h(.036,.036,11.4,16),C);A.rotation.z=Math.PI/2,A.position.set(3.3,10.95,-9.08),this.group.add(A);for(let e of[-2.42,9.02]){let t=new s(new o(.085,16,12),C);t.position.set(e,10.95,-9.08),this.group.add(t)}for(let e of[-1.7,3.3,8.3]){let t=new s(new h(.024,.028,.65,10),C);t.rotation.x=Math.PI/2,t.position.set(e,10.95,-9.38),this.group.add(t)}let rn=new ee(.058,.012,8,16),j=new ne(rn,C,22),M=new a;for(let e=0;e<11;e++)M.position.set(-1.55+e*.34,10.92,-9.08),M.rotation.y=Math.PI/2,M.updateMatrix(),j.setMatrixAt(e,M.matrix),M.position.set(4.55+e*.37,10.92,-9.08),M.updateMatrix(),j.setMatrixAt(11+e,M.matrix);j.instanceMatrix.needsUpdate=!0,this.group.add(j);let an=n.quality.tier===`low`?20:38,on=n.quality.tier===`low`?24:46,sn=de(0),cn=new s(new l(3.8,10.8,an,on),sn);cn.position.set(.15,5.5,-9.05),this.curtainMaterials.push(sn),this.group.add(cn);let ln=de(2.4),un=new s(new l(4.2,10.8,an,on),ln);un.position.set(6.45,5.5,-9.05),this.curtainMaterials.push(ln),this.group.add(un);let N=new u;N.position.set(5.2,0,-4.5),N.rotation.y=-.18;let P=new s(new p(5.55,2.35,.32,4,.08),T);P.position.set(0,1.32,-2.02),P.castShadow=!0,P.receiveShadow=!0,N.add(P);let F=new s(new p(5.1,.38,3.9,3,.04),S);F.position.y=.19,F.receiveShadow=!0,N.add(F);let I=new l(6.1,4.9,34,28),L=I.attributes.position;for(let e=0;e<L.count;e++){let t=L.getX(e),n=L.getY(e),r=Math.max(0,Math.abs(t)-2.45)/.6,i=Math.max(0,Math.abs(n)-1.85)/.6,a=Math.min(1,Math.hypot(r,i)),o=a**1.65*.72,s=Math.sin(t*1.65+n*.85)*.095+Math.cos(t*3.1-n*1.45)*.048+Math.sin(t*5.2+n*4)*.016,c=(1-Math.min(1,a))*.16+s-o;L.setZ(e,c)}I.computeVertexNormals(),this.duvetMesh=new s(I,rt),this.duvetMesh.rotation.x=-Math.PI/2,this.duvetMesh.position.y=.96,this.duvetMesh.receiveShadow=!0,N.add(this.duvetMesh);let R=new l(5.95,1.75,34,16),z=R.attributes.position;for(let e=0;e<z.count;e++){let t=z.getX(e),n=z.getY(e),r=Math.max(0,Math.abs(t)-2.42)/.56,i=Math.max(0,n-.35)/.52,a=Math.min(1,Math.hypot(r,i))**1.6*.68,o=Math.sin(t*2.2+n*1.9)*.065+Math.cos(t*4.1)*.024;z.setZ(e,.18+o-a)}R.computeVertexNormals();let B=new s(R,T);B.rotation.x=-Math.PI/2,B.position.set(.05,1,1.35),B.castShadow=!0,B.receiveShadow=!0,N.add(B);let dn=(e,t)=>{let n=new m(1.78,.4,1.08,18,6,14),r=n.attributes.position;for(let e=0;e<r.count;e++){let t=r.getX(e),n=r.getY(e),i=r.getZ(e),a=t/.89,o=i/.54,s=Math.max(.16,1-(a*a*.5+o*o*.5)),c=Math.exp(-(a*a*3.2+o*o*3.2))*-.058,l=Math.sin(t*6.5+i*4.2)*.016;r.setY(e,n*s+(n>0?c+l:0))}n.computeVertexNormals();let i=new s(n,rt);return i.position.set(e,1.18,-1.24),i.rotation.set(.18,t,0),i.castShadow=!0,i.receiveShadow=!0,i};N.add(dn(-1.12,.09)),N.add(dn(1.08,-.12)),this.group.add(N);let V=new u,er=new s(new p(2.06,.12,2.06,3,.015),new r({color:7301214,roughness:.88}));er.position.y=.06,V.add(er);let H=new s(new p(2.38,1.22,2.38,3,.025),S);H.position.y=.73,H.castShadow=!0,H.receiveShadow=!0,V.add(H);let tr=new h(.082,.082,1.19,10),U=new ne(tr,S,36);U.receiveShadow=!0;let W=new a,G=0,nr=1.18,K=.73;for(let e=0;e<9;e++){let t=-1+e/8*2;W.position.set(t,K,nr),W.updateMatrix(),U.setMatrixAt(G++,W.matrix),W.position.set(t,K,-1.18),W.updateMatrix(),U.setMatrixAt(G++,W.matrix),W.position.set(-1.18,K,t),W.updateMatrix(),U.setMatrixAt(G++,W.matrix),W.position.set(nr,K,t),W.updateMatrix(),U.setMatrixAt(G++,W.matrix)}U.instanceMatrix.needsUpdate=!0,V.add(U);let rr=new s(new p(2.44,.025,2.44,2,.006),C);rr.position.y=1.35,V.add(rr);let q=new s(new p(2.64,.095,2.64,5,.026),new r({map:_.map,normalMap:_.normalMap,normalScale:new e(.55,.55),color:new d(`#e0dbd2`),roughness:.62,metalness:.01,envMapIntensity:.45}));q.position.y=1.402,q.castShadow=!0,q.receiveShadow=!0,V.add(q);let J=new u;J.position.set(-.88,1.45,.78),J.rotation.y=.28;let Y=new s(new p(.52,.078,.68,2,.012),T);Y.position.y=.039,Y.castShadow=!0;let ir=new s(new m(.49,.056,.65),new r({color:0xf4f0e6,roughness:.92}));ir.position.set(.018,.039,0),J.add(Y,ir),V.add(J);let X=new u;X.position.set(.95,1.45,.82);let Z=new c({color:new d(`#ece7de`),roughness:.52,metalness:0,clearcoat:.25,clearcoatRoughness:.4}),ar=[[0,0],[.14,0],[.24,.025],[.26,.042],[.245,.046],[.12,.018],[0,.018]].map(([t,n])=>new e(t,n)),or=new s(new t(ar,32),Z);or.castShadow=!0;let sr=[[0,.018],[.09,.018],[.135,.09],[.148,.22],[.134,.224],[.122,.09],[0,.04]].map(([t,n])=>new e(t,n)),cr=new s(new t(sr,32),Z);cr.castShadow=!0;let Q=new s(new ee(.055,.012,8,20,Math.PI*1.15),Z);Q.position.set(.145,.135,0),Q.rotation.z=-Math.PI*.55;let lr=new s(new te(.132,24),new r({color:3875088,roughness:.14}));lr.rotation.x=-Math.PI/2,lr.position.y=.205,X.add(or,cr,Q,lr),V.add(X),this.group.add(V);let ur=new i({transparent:!0,depthWrite:!1,blending:2,uniforms:{uColor:{value:new d(`#fff4db`)}},vertexShader:`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float sx = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          float sy = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float mullion = smoothstep(0.02, 0.055, abs(vUv.x - 0.5));
          float a = sx * sy * (0.45 + 0.55 * mullion) * 0.22;
          gl_FragColor = vec4(uColor * a, a);
        }
      `}),dr=new s(new l(6.8,7.6),ur);dr.position.set(-4.6,4.9,-9.52),dr.rotation.z=-.16,this.group.add(dr);let $=new s(new l(9.4,6.6),ur);$.rotation.x=-Math.PI/2,$.rotation.z=.18,$.position.set(1,.012,-2.2),this.sunPatchMesh=$,this.group.add($);for(let e of[{w:5.2,h:15.5,pos:[2.2,6.6,-5.6],rotZ:-.36,opacity:.065},{w:3.6,h:14.5,pos:[4.8,6.2,-6.8],rotZ:-.34,opacity:.052}]){let t=ue(`#fff5df`,e.opacity),n=new s(new l(e.w,e.h),t);n.position.set(e.pos[0],e.pos[1],e.pos[2]),n.rotation.z=e.rotZ,this.rayMaterials.push(t),this.group.add(n)}let ei=ce({species:`morning-pollen`,count:Math.round(115*n.quality.particleMultiplier),bounds:[12,8,7.5],center:[1.2,4.2,-3.2],color:`#fff9eb`,secondaryColor:`#efe5d2`,size:14,opacity:.34,speed:.1,lightFocus:[1.8,4.5,-4.2],lightRadius:6.8}),ti=ce({species:`morning-pollen`,count:Math.round(45*n.quality.particleMultiplier),bounds:[9.5,5.5,5],center:[-.2,2.9,3.6],color:`#ffffff`,secondaryColor:`#eae1d0`,size:17,opacity:.24,speed:.08,lightFocus:[0,3,1],lightRadius:6});this.dustFields.push(ei,ti),this.group.add(ei.points,ti.points);for(let e=0;e<3;e++){let e=new re(`#000000`,0,.01);e.position.set(0,-100,0),this.group.add(e)}}update(e,t,n,r,i=0){for(let e=0;e<this.curtainMaterials.length;e++)this.curtainMaterials[e].uniforms.uTime.value=t;let a=[.065,.052];for(let e=0;e<this.rayMaterials.length;e++)this.rayMaterials[e].uniforms.uTime.value=t+e*1.9,this.rayMaterials[e].uniforms.uOpacity.value=a[e]*(1-r*.72);let o=1-r*.45;for(let e of this.dustFields)e.update(t,n.x,n.y,i,o);this.sunPatchMesh&&(this.sunPatchMesh.position.x=1+Math.sin(t*.14)*.12),this.duvetMesh&&(this.duvetMesh.scale.z=1+Math.sin(t*.65)*.014)}dispose(){this.textures.forEach(e=>e.dispose()),this.textures=[],this.group.traverse(e=>{(e instanceof s||e instanceof n)&&(e.geometry.dispose(),Array.isArray(e.material)?e.material.forEach(e=>e.dispose()):e.material.dispose())})}};export{g as LazySundayMorningWorld};
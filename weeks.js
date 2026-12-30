'use strict';
/* Weeks 7, 9, 12, 13, 14. Calculations follow each week's manual; screens come from kit.js. */

/* ═════ 7주차 기-액 확산계수 ═════ */
const DF_GAS_Z=[18.57,19.68,20.64,22.93,24.42,25.9];
const DF_TIMES=[2,4,6,8,10,12,14,16,18,20,60,120,180,240,300];
const DF_CONC=['1.0','0.2','0.15','0.1','0.05'];
/* Sample: conductivity in µS at DF_TIMES for each concentration. */
const DF_K=[[.03,.32,.31,.36,.35,.35,.35,.36,.35,.36,.37,.44,.58,.74,1.01],[.03,.71,.7,.7,.81,.7,.7,.7,.7,.7,.81,.74,.77,.85,.88],[100.2,145.4,216.8,281.2,320,365,365,337,350,319,253.7,230.2,241.2,246.9,246.1],[0,0,0,0,0,0,0,0,0,0,0,.68,.81,1.04,1.14],[0,0,0,0,0,0,0,0,0,.03,0,.51,.55,.55,.56]];
/* Fuller–Schettler–Giddings estimate for acetone in air, cm²/s. */
function dfFuller(T,P,M){return T>-273.15&&P>0&&M>0?1e-3*(T+273.15)**1.75*Math.sqrt(1/M+1/28.96)/((P/760)*(Math.cbrt(66.86)+Math.cbrt(20.1))**2):NaN}
function dfProps(T,s){
 const M=kN(s.M),P=kN(s.P),y=10**(kN(s.A)-kN(s.B)/(T+kN(s.C)))/P;
 const ok=y>0&&y<1&&P>0&&M>0&&kN(s.rho)>0;
 return ok?{y,pv:y*P,ylm:y/Math.log(1/(1-y)),cM:(P/760)/(82.06*(T+273.15)),rhoM:kN(s.rho)/1000/M,D:dfFuller(T,P,M)}:null;
}
function dfCalc(g,s){
 const T=kN(g.f.T),p=valid(T)?dfProps(T,s):null;
 const data=g.t.gas.map(r=>[kN(r[0]),kN(r[1])]).filter(q=>valid(q[0])&&valid(q[1])),z0=data[0]?.[1];
 const gas=data.map(([t,z])=>[t,z,(z/10)**2-(z0/10)**2]),fit=kLine(gas.map(q=>[q[0],q[2]]));
 const D=p&&fit&&fit.slope>0?fit.slope*p.rhoM*p.ylm/(2*p.cM*p.y)/60:NaN;
 const cal=g.t.cal.map(r=>[kN(r[0]),kN(r[1])]),calFit=kLine(cal),CM=calFit?calFit.slope:NaN;
 const V=kN(s.V),x=kN(s.x),area=Math.PI*kN(s.r)**2*kN(s.N);
 const liq=cal.map(([C],j)=>{const pts=g.t.liq.map(r=>[kN(r[0]),kN(r[j+1])]),f=kLine(pts);return {C,pts:pts.filter(q=>valid(q[0])&&valid(q[1])),dk:f?f.slope:NaN,D:f&&C>0&&area>0&&CM?V*x*f.slope/(Math.abs(CM)*C*area):NaN}});
 return {T,p,gas,fit,D,cal,calFit,CM,liq};
}
const DF_DLIT=1.48e-5;
 /* A simulator default: the entered value when it is a positive number, otherwise the manual's value. */
const simDef=(x,d)=>N(x)>0?N(x):d;
const lastOf=(a,d)=>a.length?a[a.length-1]:d;
/* Week 9: mole fraction of methanol from the poured volumes. */
const vleStart=(v,s)=>{const m=v.Vm*kN(s.rhoL)/kN(s.MM),w=v.Vw*kN(s.rhoW)/kN(s.MW);return v.Vm>0&&v.Vw>0?m/(m+w):NaN};
/* Week 12: the weighed result only belongs to the conditions that were actually run. */
const crSame=(v,s,g)=>v.m===N(g.f.mS)&&v.T===N(g.f.Tf)&&v.V===N(g.f.Vs)&&v.frac===N(s.frac);

kitModule({
 id:'diffusion',name:'기-액 확산계수 측정',category:'물질전달',example:'예: 7주차 확산계수',
 spec:[['M','아세톤 분자량','g/mol','58.08'],['rho','아세톤 밀도','kg/m³','768.9'],['P','대기압','mmHg','760'],['A','Antoine A','','7.02447'],['B','Antoine B','','1161'],['C','Antoine C','','224'],['V','바깥 용기 액 부피','mL','700'],['x','모세관 길이','cm','0.1'],['r','모세관 반지름','cm','0.1'],['N','모세관 수','개','10']],
 fields:[['T','항온조 온도','℃','']],
 tables:[
  {key:'gas',title:'기체 확산: 액면 위치',cols:[['시간','min'],['액면 위치 z','mm']],rows:[0,10,20,30,40,50].map(t=>[t,''])},
  {key:'others',ref:true,title:'온도에 따른 기체 확산계수: 다른 온도의 값 추가',cols:[['온도','℃'],['D','cm²/s']],rows:[['','']]},
  {key:'cal',title:'액체 확산: 검량선 (NaCl 표준용액의 전도도)',cols:[['NaCl 농도','M'],['전도도','µS']],rows:DF_CONC.map(c=>[c,'']),add:false},
  {key:'liq',title:'액체 확산: 시간별 전도도',cols:g=>[['시간','s'],...g.t.cal.map(r=>[(r[0]||'?')+' M','µS'])],rows:DF_TIMES.map(t=>[t,'','','','',''])}
 ],
 groups:[{name:'우리 조'}],
 sample:{spec:{V:'1000'},groups:[{name:'39 ℃',f:{T:39},t:{gas:DF_GAS_Z.map((z,i)=>[i*10,z]),others:[[30,.26425],[33,.312],[36,.1883],[42,.1596],[45,.2639],[49,.1192]],cal:DF_CONC.map((c,j)=>[c,DF_K[j][14]]),liq:DF_TIMES.map((t,i)=>[t,...DF_K.map(k=>k[i])])}}]},
 calc:dfCalc,
 status:(g,r)=>'기체: '+(valid(r.D)?'계산 가능':'온도와 액면 위치 2개 이상 필요')+' · 액체: '+(r.liq.some(q=>valid(q.D))?'계산 가능':'검량선과 시간별 전도도 필요'),
 summary:(all,s)=>{
  const temps=[...all.filter(q=>valid(q.r.T)&&valid(q.r.D)).map(q=>[q.r.T,q.r.D,'이번 실험 · '+q.g.name]),...all.flatMap(q=>q.g.t.others.map(r=>[kN(r[0]),kN(r[1]),'추가 입력']).filter(p=>valid(p[0])&&valid(p[1])))].sort((a,b)=>a[0]-b[0]);
  const cal=all.filter(q=>q.r.calFit).map(({g,r})=>{const f=r.calFit;return [g.name,'κ = '+kSig(f.slope)+'·C '+(f.icpt<0?'− ':'+ ')+kSig(Math.abs(f.icpt)),kSig(f.slope),kSig(f.icpt),kNum(f.r2)]});
  return [
   {title:'온도에 따른 기체 확산계수',head:[['온도','℃'],['D','cm²/s'],['D Fuller 추산','cm²/s'],['구분']],rows:temps.length?temps.map(([T,D,from])=>[T,kNum(D),kNum(dfFuller(T,kN(s.P),kN(s.M))),from]):[['—','—','—','—']]},
   {title:'NaCl 검량선',head:[['조건'],['회귀식','µS'],['기울기','µS/M'],['절편','µS'],['R²']],rows:cal.length?cal:[['—','—','—','—','—']]}
  ];
 },
 results:(g,r)=>[
  {title:'액면 높이 변화',head:[['시간','min'],['z','mm'],['z² − z₀²','cm²']],rows:r.gas.map(([t,z,d])=>[t,z,kNum(d)])},
  {title:'기체 확산계수',head:[['증기압','mmHg'],['y_A1'],['y_B,lm'],['c','mol/cm³'],['ρ/M','mol/cm³'],['기울기','cm²/min'],['D 실험','cm²/s'],['D Fuller 추산','cm²/s'],['차이','%']],rows:[[kNum(r.p?.pv,1),kNum(r.p?.y),kNum(r.p?.ylm),kExp(r.p?.cM),kNum(r.p?.rhoM,5),kNum(r.fit?.slope),kNum(r.D),kNum(r.p?.D),kNum((r.D-r.p?.D)/r.p?.D*100,1)]]},
  {title:'액체 확산계수 (NaCl)',head:[['농도','M'],['dk/dt','µS/s'],['D 실험','cm²/s'],['D 문헌 (25 ℃)','cm²/s'],['실험/문헌','배']],rows:r.liq.map(q=>[valid(q.C)?q.C:'—',kExp(q.dk),kExp(q.D),kExp(DF_DLIT),kSig(q.D/DF_DLIT)])}
 ],
 formulas:(g,r,s)=>r.p?[
  'p_{A1} = 10^(A − B/(T+C)) = 10^('+s.A+' − '+s.B+'/('+g.f.T+'+'+s.C+')) ≈ '+kNum(r.p.pv,1)+' mmHg',
  'y_{A1} = p_{A1}/P ≈ '+kNum(r.p.y)+', y_{B,lm} = y_{A1}/ln[1/(1−y_{A1})] ≈ '+kNum(r.p.ylm),
  'c = P/RT ≈ '+kExp(r.p.cM)+' mol/cm³, ρ_{A}/M = '+s.rho+'/1000/'+s.M+' ≈ '+kNum(r.p.rhoM,5)+' mol/cm³',
  'z_{t}² − z_{0}² = (2 c D y_{A1} / (ρ_{ML} y_{B,lm}))·t → 기울기 ≈ '+kNum(r.fit?.slope)+' cm²/min',
  'D = 기울기·ρ_{ML}·y_{B,lm}/(2 c y_{A1}·60) ≈ '+kNum(r.D)+' cm²/s',
  '검량선 기울기 C_{M} ≈ '+kSig(r.CM)+' µS/M',
  'D_{NaCl} = V·x·(dk/dt)/(|C_{M}|·C·πr²N) = '+s.V+' × '+s.x+' × (dk/dt)/('+kSig(Math.abs(r.CM))+' × C × π × '+s.r+'² × '+s.N+')'
 ]:['계산 불가: 온도와 상수를 확인하세요.'],
 charts:[['gas','z² − z₀² 대 시간'],['dT','온도에 따른 기체 확산계수'],['liq','전도도 대 시간'],['cal','검량선']],
 chart:(key,all,s,a)=>{
  if(key==='gas'){const series=[];all.forEach(({g,r},i)=>{series.push(kSeries(i,g.name,r.gas.map(q=>({x:q[0],y:q[2]}))));if(r.fit)series.push({...kCurve(i,'',[r.fit.min,r.fit.max].map(x=>({x,y:r.fit.slope*x+r.fit.icpt}))),dash:'5 4'})});return {svg:drawChart({series,xLabel:'시간 (min)',yLabel:'z² − z₀² (cm²)'}),note:'선은 최소제곱 직선이며 기울기로 확산계수를 구합니다.'}}
  if(key==='dT'){const ours=all.filter(q=>valid(q.r.T)&&valid(q.r.D)).map(q=>({x:q.r.T,y:q.r.D})),others=all.flatMap(q=>q.g.t.others.map(r=>({x:kN(r[0]),y:kN(r[1])}))).filter(p=>valid(p.x)&&valid(p.y)),xs=[...ours,...others].map(p=>p.x);const lo=Math.min(25,...xs),hi=Math.max(50,...xs),curve=Array.from({length:30},(_,i)=>{const x=lo+(hi-lo)*i/29;return {x,y:dfFuller(x,kN(s.P),kN(s.M))}});return {svg:drawChart({series:[kSeries(1,'이번 실험',ours),kSeries(2,'추가 입력값',others),kCurve(0,'Fuller 추산',curve)],xLabel:'온도 (℃)',yLabel:'D (cm²/s)'}),note:'이론적으로 D는 온도가 오를수록 커집니다 (약 T^1.75).'}}
  if(key==='liq')return {svg:drawChart({series:a.r.liq.map((q,i)=>kSeries(i,q.C+' M',q.pts.map(p=>({x:p[0],y:p[1]})),{connect:true,dash:'none'})),xLabel:'시간 (s)',yLabel:'전도도 (µS)'}),note:a.g.name+'의 농도별 전도도입니다.'};
  const pts=a.r.cal.filter(q=>valid(q[0])&&valid(q[1])),f=a.r.calFit;
  return {svg:drawChart({series:[kSeries(0,'표준용액',pts.map(q=>({x:q[0],y:q[1]}))),f?kCurve(1,'직선',[f.min,f.max].map(x=>({x,y:f.slope*x+f.icpt}))):kSeries(1,'',[])],xLabel:'NaCl 농도 (M)',yLabel:'전도도 (µS)'}),note:(f?'회귀식 κ = '+kSig(f.slope)+'·C '+(f.icpt<0?'− ':'+ ')+kSig(Math.abs(f.icpt))+' · 기울기 '+kSig(f.slope)+' µS/M · R² '+kNum(f.r2)+'. ':'')+'NaCl 용액은 농도가 높을수록 전도도가 커지므로 기울기는 양수여야 합니다.'};
 },
 verify:(g,r)=>{
  const out=[];
  out.push(valid(r.D)?[Math.abs(r.D/r.p.D-1)>.3?null:true,'기체 확산계수','실험 '+kNum(r.D)+' cm²/s · Fuller 추산 '+kNum(r.p.D)+' cm²/s',Math.abs(r.D/r.p.D-1)>.3?'추산값과의 차이를 만들 수 있는 조건은 무엇일까요?':null,['액면 위치를 읽는 눈금 단위와 방향이 맞나요?','항온조 온도가 일정했나요?','모세관 끝에서부터의 거리 z₀가 식에 반영되어야 할까요?']]:[false,'기체 확산계수','온도와 액면 위치를 확인하세요.']);
  const down=r.gas.filter((q,i)=>i&&q[1]<r.gas[i-1][1]).length;
  if(r.gas.length>1)out.push([down?false:true,'액면 위치 변화',down?'액면이 거꾸로 움직인 구간 '+down+'곳':'시간에 따라 액면이 한 방향으로 이동',down?'증발 중에 액면이 올라갈 수 있을까요?':null,['기록 순서와 눈금을 확인하세요.']]);
  if(valid(r.CM))out.push([r.CM>0?true:false,'검량선','기울기 '+kSig(r.CM)+' µS/M · R² '+kNum(r.calFit.r2),r.CM>0&&r.calFit.r2>.95?null:'검량선에는 어떤 용액의 전도도를 써야 할까요?',['확산 중인 용액이 아니라 농도를 아는 표준용액을 직접 측정했나요?','한 점이 다른 점들과 크게 떨어져 있지 않나요?']]);
  const far=r.liq.filter(q=>valid(q.D)&&(q.D<=0||q.D/DF_DLIT>10||q.D/DF_DLIT<.1)).map(q=>q.C+' M');
  if(r.liq.some(q=>valid(q.D)))out.push([far.length?null:true,'액체 확산계수',far.length?'문헌값과 10배 넘게 다른 농도: '+far.join(', '):'문헌값과 같은 자릿수',far.length?'이 차이는 측정과 검량선 중 어디에서 생겼을까요?':null,['전도도 단위(µS, mS)를 확인하세요.','확산 셀의 기포와 교반 상태를 확인하세요.']]);
  return out;
 },
 theory:[['Fick 제1법칙','N<sub>A</sub> = −D<sub>AB</sub> dC<sub>A</sub>/dz','확산 플럭스는 농도 기울기에 비례합니다.'],['기체 확산 (모세관 증발)','z<sub>t</sub>² − z<sub>0</sub>² = 2cDMy<sub>A1</sub>t/(ρ y<sub>B,lm</sub>)','z² 변화를 시간에 대해 그리면 직선이 되고 기울기에서 D를 구합니다.'],['Fuller 추산식','D ∝ T^1.75 / [P(Σv_A^1/3 + Σv_B^1/3)²]','문헌 실험값이 없는 온도에서 기체 확산계수를 추산합니다. 확산 부피는 아세톤 66.86, 공기 20.1을 사용합니다.'],['액체 확산 (모세관 셀)','D = V x (dk/dt) / (C_M C π r² N)','바깥 증류수의 전도도 증가 속도로 NaCl이 빠져나온 속도를 구합니다.']],
 sources:[['Fuller 식과 확산 부피: University of Michigan, Elements of CRE 14장 예제','https://websites.umich.edu/~elements/7e/14chap/summary-example1.html'],['NaCl 확산계수(약 1.48×10⁻⁵ cm²/s, 원문 수치 확인 필요): Vitagliano & Lyons, J. Am. Chem. Soc. 78, 1549 (1956)','https://doi.org/10.1021/ja01589a011']],
 /* 3D model: gets the same slope as the prediction below. */
 model3d:{src:'sim3d-diffusion.html',message:(v,s)=>{if(v.ts!==undefined)return {liq:v.C>0&&v.Dl>0&&v.CM>0&&v.N>0&&v.r>0&&v.len>0&&v.Vl>0&&v.ts>0?{conc:v.C,D:v.Dl*1e-5,cm:v.CM/1e6,N:v.N,r:v.r,len:v.len,vol:v.Vl,t:v.ts}:null};const p=valid(v.T)?dfProps(v.T,{...s,P:v.P}):null,ok=p&&v.z0>0&&v.t>0;return {lapDiffusion:ok?{temp:v.T,z0:v.z0,t:v.t,k:2*p.cM*p.D*p.y/(p.rhoM*p.ylm)*60,ps:p.pv,y:p.y}:null}}},
 simLiquid:{title:'시간에 따른 전기전도도 예측',fields:[['C','NaCl 농도','M',1],['Dl','확산계수 (×10⁻⁵)','cm²/s',1.48],['CM','몰농도당 전도도','µS/M',(g,s,r)=>r.CM>0?r.CM:100000],['N','모세관 수','개',(g,s)=>simDef(s.N,10)],['r','모세관 반지름','cm',(g,s)=>simDef(s.r,0.1)],['len','모세관 길이','cm',(g,s)=>simDef(s.x,0.1)],['Vl','바깥 용액 부피','mL',(g,s)=>simDef(s.V,700)],['ts','시간','s',300]],
  run:(v,g,r,s)=>{if(!['C','Dl','CM','N','r','len','Vl','ts'].every(k=>v[k]>0))return null;const rate=v.Dl*1e-5*Math.PI*v.r*v.r*v.N/(v.len*v.Vl),k=t=>v.CM*v.C*-Math.expm1(-rate*t);
   const j=g.t.cal.findIndex(q=>N(q[0])===v.C),pts=j<0?[]:g.t.liq.map(q=>({x:kN(q[0]),y:kN(q[j+1])})).filter(p=>valid(p.x)&&valid(p.y));
   return {svg:drawChart({series:[kCurve(0,'예측',Array.from({length:40},(_,i)=>({x:v.ts*i/39,y:k(v.ts*i/39)}))),kSeries(1,'실험',pts)],xLabel:'시간 (s)',yLabel:'전기전도도 (µS)'}),rows:[[v.ts+'초 뒤 전도도 (µS)',kSig(k(v.ts))],['평균 변화 속도 (µS/s)',kExp(k(v.ts)/v.ts)],['빠져나온 NaCl 농도 (M)',kExp(v.C*-Math.expm1(-rate*v.ts))]]}},
  note:'확산계수가 일정하고 모세관 안 농도가 유지된다고 가정한 예측입니다. 몰농도당 전도도는 검량선이 있으면 그 기울기, 없으면 가정값입니다. 점은 같은 농도의 실험값입니다.'},
 sim:{title:'액면 위치 예측',fields:[['T','온도','℃',g=>simDef(g.f.T,30)],['z0','처음 위치','mm',(g,s,r)=>r.gas.length?r.gas[0][1]:20],['t','시간','min',(g,s,r)=>lastOf(r.gas,[50])[0]||50],['P','대기압','mmHg',(g,s)=>simDef(s.P,760)]],
  run:(v,g,r,s)=>{const p=dfProps(v.T,{...s,P:v.P});if(!p||!(v.z0>0&&v.t>0))return null;const k=2*p.cM*p.D*p.y/(p.rhoM*p.ylm)*60,z=t=>Math.sqrt((v.z0/10)**2+k*t)*10;
   return {svg:drawChart({series:[kCurve(0,'예측',Array.from({length:40},(_,i)=>({x:v.t*i/39,y:z(v.t*i/39)}))),kSeries(1,'실험',r.gas.map(q=>({x:q[0],y:q[1]})))],xLabel:'시간 (min)',yLabel:'액면 위치 (mm)'}),rows:[['증기압 (mmHg)',kNum(p.pv,1)],['D 추산 (cm²/s)',kNum(p.D)],[v.t+'분 뒤 위치 (mm)',kNum(z(v.t),2)]]}},
  note:'Fuller 추산값을 쓴 이상적인 예측입니다. 점은 선택한 조건의 실험값입니다.'}
});

/* ═════ 9주차 기-액 평형 (단증류) ═════ */
/* Manual table: methanol–water at 1 atm, [t ℃, x, y]. */
const VLE=[[100,0,0],[96.4,.02,.131],[93.5,.04,.23],[91.2,.06,.304],[89.3,.08,.365],[87.7,.1,.418],[84.4,.15,.517],[81.7,.2,.599],[78,.3,.665],[75.3,.4,.729],[73.1,.5,.779],[71.2,.6,.825],[69.3,.7,.87],[67.6,.8,.915],[66,.9,.958],[65.2,.95,.999],[61.6,1,1]];
const vleX=T=>kInterp(VLE.map(r=>[r[0],r[1]]),T),vleY=T=>kInterp(VLE.map(r=>[r[0],r[2]]),T),vleYx=x=>kInterp(VLE.map(r=>[r[1],r[2]]),x),vleTx=x=>kInterp(VLE.map(r=>[r[1],r[0]]),x);
function vleCalc(g,s){
 const pyc=g.t.pyc.map(r=>kMean(r.slice(1,4).map(kN))),[E0,Wg,Mg]=pyc,netW=Wg-E0,netM=Mg-E0,MM=kN(s.MM),MW=kN(s.MW);
 const comp=gross=>{const m=gross-E0,w=(netW-m)/(netW-netM),ok=valid(w)&&netW>netM&&w>=-.02&&w<=1.02,wc=Math.min(1,Math.max(0,w));return {m,w:ok?wc:NaN,x:ok?(wc/MM)/(wc/MM+(1-wc)/MW):NaN,raw:w}};
 const rows=g.t.smp.map(r=>{const T=kN(r[0]),L=comp(kN(r[1])),V=comp(kN(r[2]));return {T,L,V,xs:vleX(T),ys:vleY(T),yAtX:vleYx(L.x)}}).filter(q=>valid(q.T));
 const vol=netW/kN(s.rhoW);
 return {E0,Wg,Mg,netW,netM,vol,rhoM:netM/vol,sg:netM/netW,rows};
}
const vleCurve=(i,label,pts)=>kCurve(i,label,pts);
kitModule({
 id:'vle',name:'기체-액체 평형 (단증류)',category:'물질전달',example:'예: 9주차 단증류',
 spec:[['MM','메탄올 분자량','g/mol','32.04'],['MW','물 분자량','g/mol','18.02'],['rhoW','물 밀도 (25 ℃)','g/mL','0.99704'],['rhoL','메탄올 밀도 문헌값 (25 ℃)','g/mL','0.7866'],['Vm','처음 넣은 메탄올','mL','400'],['Vw','처음 넣은 물','mL','400']],
 fields:[],
 tables:[
  {key:'pyc',title:'비중병 질량 (표준선)',cols:[['시료','','text'],['1회','g'],['2회','g'],['3회','g']],rows:[['빈 비중병','','',''],['물 0 wt% (+병)','','',''],['메탄올 100 wt% (+병)','','','']],add:false},
  {key:'smp',title:'단증류 시료',cols:[['온도','℃'],['잔류액 + 병','g'],['유출액 + 병','g']],rows:[74,76,78,80].map(t=>[t,'',''])}
 ],
 groups:[{name:'우리 조'}],
 sample:{groups:[{name:'단증류',t:{pyc:[['빈 비중병',15.856,15.862,15.85],['물 0 wt% (+병)',41.638,41.619,41.657],['메탄올 100 wt% (+병)',36.252,36.269,36.235]],smp:[[74,39.359,36.73],[77,39.07,36.82],[80,39.133,37.543]]}}]},
 calc:vleCalc,
 status:(g,r)=>!(r.netW>r.netM&&r.netM>0)?'비중병 질량 3가지를 입력하세요.':r.rows.filter(q=>valid(q.L.x)&&valid(q.V.x)).length+'개 온도 계산 가능',
 results:(g,r,s)=>{const moleM=kN(s.Vm)*r.rhoM/kN(s.MM),moleW=kN(s.Vw)*kN(s.rhoW)/kN(s.MW);return [
  {title:'처음 혼합 용액',head:[['메탄올','mL'],['물','mL'],['메탄올','mol%'],['물','mol%']],rows:[[s.Vm,s.Vw,kNum(moleM/(moleM+moleW)*100,2),kNum(moleW/(moleM+moleW)*100,2)]]},
  {title:'비중병으로 구한 메탄올의 비중 (25 ℃)',head:[['비중병 부피','mL'],['메탄올 밀도','g/mL'],['문헌 밀도','g/mL'],['오차','%'],['비중']],rows:[[kNum(r.vol,3),kNum(r.rhoM,5),s.rhoL,kNum((r.rhoM-kN(s.rhoL))/kN(s.rhoL)*100,2),kNum(r.sg)]]},
  {title:'실험 데이터',head:[['온도','℃'],['잔류액','g'],['질량분율'],['x'],['유출액','g'],['질량분율'],['y']],rows:r.rows.map(q=>[q.T,kNum(q.L.m,3),kNum(q.L.w),kNum(q.L.x),kNum(q.V.m,3),kNum(q.V.w),kNum(q.V.x)])},
  {title:'평형표와 비교',head:[['온도','℃'],['x 실험'],['x 평형'],['y 실험'],['y 평형'],['y 평형 (실험 x에서)']],rows:r.rows.map(q=>[q.T,kNum(q.L.x),kNum(q.xs),kNum(q.V.x),kNum(q.ys),kNum(q.yAtX)])}
 ]},
 formulas:(g,r,s)=>{const q=r.rows.find(q=>valid(q.L.x));return q?[
  '순 질량: 물 '+kNum(r.netW,3)+' g, 메탄올 '+kNum(r.netM,3)+' g',
  '표준선: w = (m_{물} − m)/(m_{물} − m_{메탄올})',
  '['+q.T+' ℃ 잔류액] w = ('+kNum(r.netW,3)+' − '+kNum(q.L.m,3)+')/('+kNum(r.netW,3)+' − '+kNum(r.netM,3)+') ≈ '+kNum(q.L.w),
  'x = (w/'+s.MM+') / (w/'+s.MM+' + (1−w)/'+s.MW+') ≈ '+kNum(q.L.x),
  '밀도 = 메탄올 순 질량 / 비중병 부피 ≈ '+kNum(r.rhoM,5)+' g/mL'
 ]:['계산 불가: 비중병 질량과 시료 질량을 확인하세요.']},
 charts:[['xy','x–y 평형도'],['txy','T–x–y 선도'],['std','표준선']],
 chart:(key,all,s,a)=>{
  const r=a.r,pts=f=>r.rows.map(f).filter(p=>valid(p.x)&&valid(p.y));
  if(key==='xy')return {svg:drawChart({series:[vleCurve(0,'평형곡선',VLE.map(q=>({x:q[1],y:q[2]}))),{...vleCurve(2,'y = x',[{x:0,y:0},{x:1,y:1}]),dash:'5 4'},kSeries(1,'실험',pts(q=>({x:q.L.x,y:q.V.x,label:q.T+' ℃'})))],xLabel:'액상 메탄올 몰분율 x',yLabel:'기상 메탄올 몰분율 y',xForce:[0,1,.2],yForce:[0,1,.2]}),note:'점이 곡선에 가까울수록 평형에 가까운 증류입니다.'};
  if(key==='txy')return {svg:drawChart({series:[vleCurve(0,'액상선',VLE.map(q=>({x:q[1],y:q[0]}))),vleCurve(3,'기상선',VLE.map(q=>({x:q[2],y:q[0]}))),kSeries(0,'실험 x',pts(q=>({x:q.L.x,y:q.T}))),kSeries(1,'실험 y',pts(q=>({x:q.V.x,y:q.T})))],xLabel:'메탄올 몰분율',yLabel:'온도 (℃)',xForce:[0,1,.2]}),note:'같은 온도에서 액상선과 기상선의 값이 평형 조성입니다.'};
  return {svg:drawChart({series:[kSeries(0,'표준 시료',[{x:r.netW,y:0},{x:r.netM,y:100}].filter(p=>valid(p.x)),{connect:true,dash:'none'}),kSeries(1,'시료',[...pts(q=>({x:q.L.m,y:q.L.w*100})),...pts(q=>({x:q.V.m,y:q.V.w*100}))])],xLabel:'비중병 속 시료 질량 (g)',yLabel:'메탄올 (wt%)'}),note:'순수한 물과 메탄올 두 점을 직선으로 이은 표준선입니다.'};
 },
 verify:(g,r,s)=>{
  const out=[],base=r.netW>r.netM&&r.netM>0;
  out.push(base?[Math.abs(r.rhoM/kN(s.rhoL)-1)>.01?null:true,'메탄올 밀도','실험 '+kNum(r.rhoM,4)+' · 문헌 '+s.rhoL+' g/mL',Math.abs(r.rhoM/kN(s.rhoL)-1)>.01?'밀도가 문헌값과 다르면 표준선은 어떤 영향을 받을까요?':null,['비중병을 완전히 말린 뒤 칭량했나요?','액체를 채우는 기준이 같았나요?']]:[false,'비중병 질량','빈 병, 물, 메탄올 질량을 확인하세요.']);
  const outside=r.rows.filter(q=>[q.L.raw,q.V.raw].some(w=>valid(w)&&(w<-.02||w>1.02))).map(q=>q.T+' ℃');
  if(outside.length)out.push([false,'표준선 범위','0~100 wt%를 벗어난 시료: '+outside.join(', '),'표준선 밖의 질량이 나올 수 있는 이유는 무엇일까요?',['시료 온도가 표준 시료와 같았나요?']]);
  const low=r.rows.filter(q=>valid(q.L.x)&&valid(q.V.x)&&q.V.x<=q.L.x).map(q=>q.T+' ℃');
  out.push([low.length?false:true,'휘발성 성분의 농축',low.length?'유출액의 메탄올이 잔류액 이하: '+low.join(', '):'모든 온도에서 유출액의 메탄올 몰분율이 더 큼',low.length?'증류에서 어느 쪽에 저비점 성분이 많아야 할까요?':null,['잔류액과 유출액이 바뀌지 않았나요?']]);
  const xs=r.rows.filter(q=>valid(q.L.x)).sort((a,b)=>a.T-b.T),up=xs.filter((q,i)=>i&&q.L.x>xs[i-1].L.x).map(q=>q.T+' ℃');
  if(xs.length>1)out.push([up.length?null:true,'잔류액 조성의 변화',up.length?'온도가 올랐는데 잔류액 x가 증가: '+up.join(', '):'온도가 오를수록 잔류액 x 감소',up.length?'단증류 중 잔류액의 메탄올은 어떻게 변해야 할까요?':null,['시료를 뜨거운 상태에서 옮기며 증발하지 않았나요?','채취한 순서를 확인하세요.']]);
  return out;
 },
 theory:[['단증류','환류 없는 증류','끓여서 나온 증기를 바로 응축합니다. 증류가 진행될수록 잔류액의 저비점 성분(메탄올)이 줄고 끓는점이 올라갑니다.'],['표준선','w = (m_물 − m)/(m_물 − m_메탄올)','같은 비중병에 담은 시료의 질량을 0 wt%와 100 wt% 사이에서 직선으로 환산합니다.'],['Rayleigh 식','ln(L/L₀) = ∫ dx/(y − x)','단증류에서 남은 액의 양과 조성의 관계입니다.'],['평형표 참고','x = 0.95, y = 0.999','매뉴얼 표의 이 점은 다른 자료(y 약 0.979)와 차이가 있어 확인이 필요합니다.']],
 sources:[['평형표: 9주차 실험 매뉴얼 (메탄올-물, 1 atm)','']],
 model3d:{src:'sim3d-distill.html',message:(v,s)=>{const x0=vleStart(v,s);return {lapDistill:x0>0&&x0<1&&v.f>0&&v.f<95?{x0,f:v.f}:null}}},
 sim:{title:'단증류 예측 (Rayleigh)',fields:[['Vm','처음 메탄올','mL',(g,s)=>simDef(s.Vm,400)],['Vw','처음 물','mL',(g,s)=>simDef(s.Vw,400)],['f','증발시킨 비율','%',30]],
  run:(u,g,r,s)=>{const v={...u,x0:vleStart(u,s)};if(!(v.x0>0&&v.x0<1&&v.f>0&&v.f<95))return null;const steps=600,end=Math.log(1-v.f/100),dl=end/steps;let x=v.x0;const path=[{x:0,y:x}];for(let i=1;i<=steps;i++){x=Math.max(0,x+(vleYx(x)-x)*dl);if(i%20===0)path.push({x:(1-Math.exp(dl*i))*100,y:x})}const L=1-v.f/100,avg=(v.x0-L*x)/(1-L);
   return {svg:drawChart({series:[kCurve(0,'잔류액 x',path),kCurve(1,'그 순간의 증기 y',path.map(p=>({x:p.x,y:vleYx(p.y)})))],xLabel:'증발시킨 몰 비율 (%)',yLabel:'메탄올 몰분율'}),rows:[['처음 메탄올 몰분율',kNum(v.x0)],['잔류액 x',kNum(x)],['유출액 평균 조성',kNum(avg)],['처음 끓는점 (℃)',kNum(vleTx(v.x0),1)],['남은 액의 끓는점 (℃)',kNum(vleTx(x),1)]]}},
  note:'매뉴얼 평형표를 선형 보간한 이상적인 단증류 예측입니다. 열손실과 부분 응축은 고려하지 않습니다.'}
});

/* ═════ 12주차 재결정 ═════ */
function crCalc(g,s){
 const sol=g.t.sol.map(r=>[kN(r[0]),kN(r[1])]),Tf=kN(g.f.Tf),S=kInterp(sol,Tf),mS=kN(g.f.mS),frac=kN(s.frac)/100,Vs=kN(g.f.Vs),rec=kN(g.f.mA)-kN(g.f.mB);
 const pure=mS*frac,loss=Math.min(pure,S*Vs/1000),theory=pure-loss;
 return {sol,Tf,S,mS,pure,loss,theory,rec,yield:theory>0?rec/theory*100:NaN,total:pure>0?rec/pure*100:NaN,est:mS>0?(rec+loss)/mS*100:NaN};
}
const CR_SOL=[[20,4],[25,5.6],[100,50]];
const CR_SOLVENTS=['H2O','Isopropyl alcohol','Benzene'],CR_DISSOLVE=['거의 녹지 않음','일부 용해','완전 용해'];
kitModule({
 id:'crystal',name:'결정법에 의한 정제',category:'분리정제',example:'예: 12주차 재결정',
 spec:[['frac','시료 중 아세트아닐라이드 비율','wt%','80']],
 fields:[['mS','불순 시료','g',''],['Vs','용매(물) 부피','mL',''],['Tf','식은 용액 온도','℃',''],['mB','비커 + 여과지','g',''],['mA','비커 + 여과지 + 건조 결정','g','']],
 tables:[
  {key:'obs',title:'용매 선택 관찰',add:false,cols:[['용매 종류','','fixed'],['상온에서의 용해 정도','',CR_DISSOLVE],['가열 후 용해 정도','',CR_DISSOLVE],['냉각 후 결정 생성량','',['없음','적음','보통','많음']],['결정 생성 순서','',['첫 번째','두 번째','세 번째','생성 안 됨']]],rows:CR_SOLVENTS.map(n=>[n,'','','',''])},
  {key:'sol',ref:true,title:'문헌·기준값: 아세트아닐라이드의 물 용해도',cols:[['온도','℃'],['용해도','g/L']],rows:CR_SOL}
 ],
 groups:[{name:'우리 조'}],
 sample:{groups:[{name:'재결정',f:{mS:2.02,Vs:40,Tf:24,mB:104.6822,mA:106.056},t:{obs:[['H2O','거의 녹지 않음','완전 용해','많음','첫 번째'],['Isopropyl alcohol','일부 용해','완전 용해','적음','세 번째'],['Benzene','거의 녹지 않음','완전 용해','보통','두 번째']],sol:CR_SOL}}]},
 calc:crCalc,
 status:(g,r)=>valid(r.yield)?'수율 계산 가능':'시료 질량, 용액 온도(용해도 표 범위), 결정 질량을 입력하세요.',
 results:g=>{const r=kitCalc(g);return [
  {title:'용매 선택',head:[['용매'],['상온'],['가열 후'],['결정 생성량'],['생성 순서']],rows:g.t.obs.map(q=>[0,1,2,3,4].map(i=>q[i]||'—'))},
  {title:'회수량과 수율',head:[['순수 성분','g'],['용해도','g/L'],['용액에 남는 양','g'],['이론 회수량','g'],['실제 회수량','g'],['수율','%']],rows:[[kNum(r.pure),kNum(r.S,2),kNum(r.loss),kNum(r.theory),kNum(r.rec),kNum(r.yield,2)]]},
  {title:'시료 성분비 추정',head:[['넣은 순수 성분 대비 회수','%'],['추정 아세트아닐라이드','wt%'],['추정 불순물','wt%']],rows:[[kNum(r.total,2),kNum(r.est,2),kNum(100-r.est,2)]]}
 ]},
 formulas:(g,r,s)=>valid(r.yield)?[
  '순수 성분 = '+g.f.mS+' × '+s.frac+'/100 ≈ '+kNum(r.pure)+' g',
  '용해도 ('+g.f.Tf+' ℃, 선형 보간) ≈ '+kNum(r.S,2)+' g/L',
  '용액에 남는 양 = '+kNum(r.S,2)+' × '+g.f.Vs+'/1000 ≈ '+kNum(r.loss)+' g',
  '이론 회수량 = '+kNum(r.pure)+' − '+kNum(r.loss)+' ≈ '+kNum(r.theory)+' g',
  '실제 회수량 = '+g.f.mA+' − '+g.f.mB+' ≈ '+kNum(r.rec)+' g',
  '수율 = '+kNum(r.rec)+'/'+kNum(r.theory)+' × 100 ≈ '+kNum(r.yield,2)+' %',
  '추정 성분비 = (실제 회수량 + 용액에 남는 양)/시료 ≈ '+kNum(r.est,2)+' %'
 ]:['계산 불가: 질량과 용액 온도를 확인하세요.'],
 charts:[['mass','질량 비교'],['sol','용해도 곡선']],
 chart:(key,all,s,a)=>key==='mass'?{svg:linBars([['순수 성분','pure'],['용액에 남음','loss'],['이론 회수','theory'],['실제 회수','rec']].map(([name,k])=>({name,value:a.r[k]})),'질량 (g)'),note:a.g.name+'의 질량 수지입니다.'}:{svg:drawChart({series:[kSeries(0,'용해도',a.r.sol.filter(q=>valid(q[0])&&valid(q[1])).map(q=>({x:q[0],y:q[1]})),{connect:true,dash:'none'}),kSeries(1,'식은 온도',[{x:a.r.Tf,y:a.r.S}].filter(p=>valid(p.x)&&valid(p.y)))],xLabel:'온도 (℃)',yLabel:'용해도 (g/L)'}),note:'온도에 따른 용해도 차이가 클수록 재결정으로 얻는 양이 많습니다.'},
 verify:(g,r)=>{
  const out=[];
  out.push(valid(r.yield)?[r.yield>100?false:r.yield<80?null:true,'수율',kNum(r.yield,1)+' %',r.yield>100?'수율이 100%를 넘는다면 결정에 무엇이 남아 있을까요?':r.yield<80?'결정은 어느 단계에서 잃었을까요?':null,r.yield>100?['건조가 충분했나요?','불순물이 함께 석출되지 않았나요?']:['세척에 쓴 물의 양이 많지 않았나요?','비커와 온도계에 남은 결정은 없나요?','충분히 낮은 온도까지 식혔나요?']]:[false,'수율','입력값을 확인하세요.']);
  if(valid(r.est))out.push([null,'성분비 추정','추정 '+kNum(r.est,1)+' % · 제시 '+project.spec.frac+' %','이 추정은 어떤 가정 위에 있을까요?',['회수한 결정이 순수하다고 가정합니다.','손실은 용액에 녹아 남은 양뿐이라고 가정합니다.','녹는점을 재면 순도를 확인할 수 있을까요?']]);
  return out;
 },
 theory:[['재결정','온도에 따른 용해도 차이','뜨거운 용매에 녹인 뒤 식혀서 원하는 물질만 다시 석출시킵니다.'],['용매의 조건','뜨거울 때 잘 녹고 차가울 때 안 녹음','정제할 물질과 반응하지 않고, 불순물은 차가워도 녹아 있거나 뜨거워도 녹지 않아야 합니다. 끓는점이 낮으면 건조가 쉽습니다.'],['냉각 속도','천천히: 큰 결정 / 빠르게: 작은 결정','너무 빠르면 작은 결정이 생겨 씻을 때 녹기 쉽고, 너무 느리면 큰 결정 속에 용매가 갇힐 수 있습니다.']],
 sources:[['용해도 기본값: 12주차 매뉴얼과 결과보고서의 값 (20·25 ℃, 끓는 물 1 g/20 mL)','']],
 /* 3D model: the five steps of the manual; the sim inputs drive dissolving, cooling and filtering. */
 model3d:{src:'sim3d-crystal.html',message:(v,s,g,r)=>{const same=crSame(v,s,g);return {lapCrystal:{m:v.m,V:v.V,T:v.T,frac:v.frac,sol:r.sol.filter(q=>valid(q[0])&&valid(q[1])).sort((a,b)=>a[0]-b[0]),rec:same?r.rec:null,theory:same?r.theory:null,yld:same?r.yield:null,obs:g.t.obs}}}},
 sim:{title:'용매량과 냉각 온도에 따른 회수',fields:[['m','불순 시료','g',g=>simDef(g.f.mS,2)],['frac','아세트아닐라이드 비율','wt%',(g,s)=>simDef(s.frac,80)],['V','용매(물)','mL',g=>simDef(g.f.Vs,40)],['T','식히는 온도','℃',g=>simDef(g.f.Tf,24)]],
  run:(v,g,r,s)=>{const pure=v.m*v.frac/100,at=T=>{const S=kInterp(r.sol,T);return valid(S)?Math.max(0,pure-S*v.V/1000):NaN};if(!(v.m>0&&v.V>0&&v.frac>0&&v.frac<=100)||!valid(at(v.T)))return null;
   const curve=Array.from({length:61},(_,i)=>({x:20+i*80/60,y:at(20+i*80/60)/pure*100})).filter(p=>valid(p.y));
   return {svg:drawChart({series:[kCurve(0,'회수율',curve),kSeries(1,'선택 온도',[{x:v.T,y:at(v.T)/pure*100}])],xLabel:'식히는 온도 (℃)',yLabel:'이론 회수율 (%)'}),rows:[['이론 회수량 (g)',kNum(at(v.T))],['이론 회수율 (%)',kNum(at(v.T)/pure*100,1)],['용액에 남는 양 (g)',kNum(pure-at(v.T))]]}},
  empty:'식히는 온도는 용해도 표의 범위 안이어야 합니다.',note:'용해도 표를 선형 보간한 평형 계산입니다. 여과·세척 손실은 포함하지 않습니다.'}
});

/* ═════ 13주차 추출 ═════ */
function exCalc(g,s){
 const m=kN(g.f.w2)-kN(g.f.w1),theory=kN(s.bags)*kN(s.mg)/1000;
 return {m,theory,yield:theory>0?m/theory*100:NaN};
}
/* Fraction moved into the organic layer after n equal portions. */
const exFrac=(K,Vw,Vo,n)=>1-(Vw/(Vw+K*Vo))**n;
kitModule({
 id:'extract',name:'추출에 의한 분리 (카페인)',category:'분리정제',example:'예: 13주차 카페인 추출',
 spec:[['bags','티백 수','개','4'],['mg','티백 1개의 카페인','mg','25.9'],['Vw','수용액 부피','mL','80'],['Vo','1회에 넣는 CH₂Cl₂','mL','6'],['n','추출 횟수','회','5'],['K','분배계수 (CH₂Cl₂/물) 가정값','','9']],
 fields:[['w1','플라스크 + 교반자','g',''],['w2','플라스크 + 교반자 + 카페인','g','']],
 tables:[],
 groups:[{name:'우리 조'}],
 sample:{groups:[{name:'홍차',f:{w1:129.244,w2:129.5585}}]},
 calc:exCalc,
 status:(g,r)=>valid(r.m)?'추출량 계산 가능':'플라스크 무게 두 가지를 입력하세요.',
 results:(g,r)=>[{title:'카페인 추출량',head:[['추출한 카페인','g'],['티백 함량 기준 이론량','g'],['수득률','%']],rows:[[kNum(r.m),kNum(r.theory),kNum(r.yield,2)]]}],
 summary:(all,s)=>[{title:'분배계수로 본 추출 효율 (가정값 K = '+s.K+')',head:[['추출 횟수'],['1회 용매','mL'],['누적 추출률','%']],rows:Array.from({length:Math.min(10,Math.max(1,Math.round(kN(s.n))||1))},(_,i)=>[i+1,s.Vo,kNum(exFrac(kN(s.K),kN(s.Vw),kN(s.Vo),i+1)*100,1)])}],
 formulas:(g,r,s)=>valid(r.m)?[
  '추출량 = '+g.f.w2+' − '+g.f.w1+' ≈ '+kNum(r.m)+' g',
  '이론량 = '+s.bags+' × '+s.mg+' mg/1000 ≈ '+kNum(r.theory)+' g',
  '수득률 = '+kNum(r.m)+'/'+kNum(r.theory)+' × 100 ≈ '+kNum(r.yield,2)+' %',
  'n회 추출률 = 1 − [V_{w}/(V_{w} + K·V_{o})]^n = 1 − ['+s.Vw+'/('+s.Vw+' + '+s.K+' × '+s.Vo+')]^'+s.n+' ≈ '+kNum(exFrac(kN(s.K),kN(s.Vw),kN(s.Vo),kN(s.n))*100,1)+' %'
 ]:['계산 불가: 플라스크 무게를 확인하세요.'],
 charts:[['mass','추출량과 이론량'],['split','같은 용매를 나눠 쓰는 효과']],
 chart:(key,all,s)=>{
  if(key==='mass')return {svg:linBars([{name:'이론량',value:kN(s.bags)*kN(s.mg)/1000},...all.map(q=>({name:q.g.name.slice(0,8),value:q.r.m}))],'카페인 (g)'),note:'조건 탭을 추가하면 여러 번의 결과를 나란히 볼 수 있습니다.'};
  const total=kN(s.Vo)*kN(s.n),pts=Array.from({length:10},(_,i)=>({x:i+1,y:exFrac(kN(s.K),kN(s.Vw),total/(i+1),i+1)*100})).filter(p=>valid(p.y));
  return {svg:drawChart({series:[kSeries(0,'추출률',pts,{connect:true,dash:'none'})],xLabel:'나눠서 추출한 횟수',yLabel:'추출률 (%)'}),note:'CH₂Cl₂ 총 '+total+' mL를 나눠 쓸 때의 계산값입니다.'};
 },
 verify:(g,r)=>[
  valid(r.m)?[r.m<=0?false:r.yield>100?false:r.yield<50?null:true,'수득률',kNum(r.yield,1)+' %',r.m<=0?'플라스크 무게가 줄 수 있을까요?':r.yield>100?'수득률이 100%를 넘는다면 플라스크에 남은 것은 모두 카페인일까요?':r.yield<50?'카페인은 어느 단계에서 남거나 손실되었을까요?':null,r.yield>100?['CH₂Cl₂가 모두 증발했나요?','Na₂SO₄나 물이 넘어오지 않았나요?','색소·탄닌이 함께 추출되지 않았나요?','티백 함량 기준값이 실제 제품과 맞나요?']:['상분리를 충분히 기다렸나요?','에멀션 층을 어떻게 처리했나요?','추출 횟수를 모두 채웠나요?']]:[false,'추출량','플라스크 무게를 확인하세요.']
 ],
 theory:[['분배계수','K_D = C_A/C_B','섞이지 않는 두 용매에 녹은 용질의 농도비는 일정합니다.'],['나눠 추출하기','남은 비율 = [V_w/(V_w + K V_o)]^n','같은 양의 용매는 한 번에 쓰는 것보다 여러 번 나눠 쓰는 편이 효과적입니다.'],['CaCO₃','탄닌을 물층에 남김','산성인 탄닌을 염으로 바꿔 유기층으로 넘어오지 않게 하고 카페인이 자유 형태로 있게 합니다.'],['CH₂Cl₂','밀도 1.33 g/mL, 끓는점 39.6 ℃','카페인을 잘 녹이고 물과 섞이지 않으며 아래층이 되고 쉽게 증발시킬 수 있습니다. 흡입하지 않도록 주의합니다.'],['포화 NaCl','염석 효과','물에 대한 카페인의 용해도를 낮추고 에멀션 분리를 돕습니다.'],['Na₂SO₄','건조제','유기층에 남은 물을 제거합니다.']],
 sources:[['티백 함량 25.9 mg: 결과보고서에서 사용한 제품 값 (제품이 다르면 바꿔 주세요)',''],['분배계수는 가정값입니다. 문헌이나 실험 조건에 맞게 바꿔 주세요.','']],
 /* 3D model: the five steps of the manual, driven by the values below. */
 model3d:{src:'sim3d-extract.html',message:(v,s,g,r)=>({lapExtract:{K:v.K,Vo:v.Vo,n:v.n,Vw:v.Vw,bags:v.bags,mg:v.mg,m:r&&r.m>0&&['Vo','n','Vw','bags','mg'].every(k=>v[k]===kN(s[k]))?r.m:null}})},
 sim:{title:'추출 횟수와 용매량 예측',fields:[['bags','티백 수','개',(g,s)=>simDef(s.bags,4)],['mg','티백 1개의 카페인','mg',(g,s)=>simDef(s.mg,25.9)],['Vw','수용액','mL',(g,s)=>simDef(s.Vw,80)],['Vo','1회 용매','mL',(g,s)=>simDef(s.Vo,6)],['n','횟수','회',(g,s)=>simDef(s.n,5)],['K','분배계수','',(g,s)=>simDef(s.K,9)]],
  run:(v,g,r,s)=>{const Vw=v.Vw;if(!(v.K>0&&v.Vo>0&&v.n>=1&&v.n<=50&&Vw>0))return null;const n=Math.round(v.n),f=exFrac(v.K,Vw,v.Vo,n),once=exFrac(v.K,Vw,v.Vo*n,1);
   return {svg:drawChart({series:[kSeries(0,'나눠서 추출',Array.from({length:n},(_,i)=>({x:i+1,y:exFrac(v.K,Vw,v.Vo,i+1)*100})),{connect:true,dash:'none'}),kSeries(1,'한 번에 모두',[{x:1,y:once*100}])],xLabel:'추출 횟수',yLabel:'누적 추출률 (%)'}),rows:[['누적 추출률 (%)',kNum(f*100,1)],['한 번에 '+v.Vo*n+' mL (%)',kNum(once*100,1)],['남는 비율 (%)',kNum((1-f)*100,1)]]}},
  note:'평형에 도달하고 분배계수가 일정하다고 가정한 계산입니다.'}
});

/* ═════ 14주차 직접 메탄올 연료전지 ═════ */
function fcCalc(g){
 const rows=g.t.meas.map(r=>{const t=kN(r[0]),I=kN(r[1]),V=kN(r[2]);return {t,I,V,P:I*V}}).filter(q=>valid(q.t));
 const P=rows.map(q=>q.P).filter(valid),Vs=rows.filter(q=>valid(q.V)).sort((a,b)=>a.t-b.t);
 return {C:kN(g.f.C),rows,n:P.length,pmax:P.length?Math.max(...P):NaN,pavg:kMean(P),iavg:kMean(rows.map(q=>q.I)),vavg:kMean(rows.map(q=>q.V)),drift:Vs.length>1?Vs[Vs.length-1].V-Vs[0].V:NaN};
}
const fcRows=(I,V)=>I.map((x,i)=>[i+1,x,V[i]]);
kitModule({
 id:'fuelcell',name:'기초연료전지 (DMFC)',category:'에너지',example:'예: 14주차 연료전지',
 spec:[['MW','메탄올 분자량','g/mol','32.04'],['rho','메탄올 밀도','g/mL','0.792'],['purity','메탄올 순도','%','99.5'],['V1','10 M 용액 부피','mL','100'],['V2','희석 용액 부피','mL','20']],
 fields:[['C','메탄올 농도','M','']],
 tables:[{key:'meas',title:'1 Ω 부하에서 전류·전압',cols:[['시간','min'],['전류 I','A'],['전압 V','V']],rows:Array.from({length:10},(_,i)=>[i+1,'',''])}],
 groups:[{name:'10 M',f:{C:10}},{name:'0.5 M',f:{C:0.5}},{name:'0.1 M',f:{C:0.1}}],
 sample:{groups:[
  {name:'10 M',f:{C:10},t:{meas:fcRows([.04,.04,.04,.04,.041,.041,.041,.041,.042,.043],[.03,.03,.03,.03,.03,.03,.04,.04,.03,.04])}},
  {name:'0.5 M',f:{C:0.5},t:{meas:fcRows([.036,.036,.036,.036,.037,.036,.036,.037,.037,.036],[.03,.03,.03,.03,.03,.03,.03,.03,.03,.03])}},
  {name:'0.1 M',f:{C:0.1},t:{meas:fcRows([.029,.027,.026,.025,.024,.023,.022,.022,.021,.021],[.02,.02,.02,.02,.02,.03,.02,.02,.02,.02])}}
 ]},
 calc:fcCalc,
 status:(g,r)=>r.n?r.n+'개 시점의 전력 계산 가능 · 최대 '+kSig(r.pmax)+' W':'전류와 전압을 입력하세요.',
 results:(g,r)=>[{title:'시간별 전력',head:[['시간','min'],['전류','A'],['전압','V'],['전력 P = IV','W']],rows:r.rows.map(q=>[q.t,valid(q.I)?q.I:'—',valid(q.V)?q.V:'—',kNum(q.P,5)])}],
 summary:(all,s)=>{const MW=kN(s.MW),V10=10*kN(s.V1)/1000*MW/(kN(s.rho)*kN(s.purity)/100);return [
  {title:'농도별 성능 비교',head:[['농도','M'],['평균 전류','A'],['평균 전압','V'],['평균 전력','W'],['최대 전력','W']],rows:all.map(({r})=>[valid(r.C)?r.C:'—',kNum(r.iavg),kNum(r.vavg),kNum(r.pavg,5),kNum(r.pmax,5)])},
  {title:'용액 제조',head:[['용액'],['필요한 양','mL'],['최종 부피','mL']],rows:[['10 M (메탄올 원액)',kNum(V10,2),s.V1],...all.filter(q=>q.r.C>0&&q.r.C<10).map(q=>[q.r.C+' M (10 M 용액)',kNum(q.r.C*kN(s.V2)/10,2),s.V2])]}
 ]},
 formulas:(g,r,s)=>{const q=r.rows.find(q=>valid(q.P));return q?[
  '['+q.t+'분] P = I × V = '+q.I+' × '+q.V+' ≈ '+kNum(q.P,5)+' W',
  '최대 전력 ≈ '+kNum(r.pmax,5)+' W',
  '10 M 제조: 10 × '+s.V1+'/1000 × '+s.MW+' / ('+s.rho+' × '+s.purity+'/100) ≈ '+kNum(10*kN(s.V1)/1000*kN(s.MW)/(kN(s.rho)*kN(s.purity)/100),2)+' mL',
  '희석: M V = M′ V′'
 ]:['계산 불가: 전류와 전압을 입력하세요.']},
 charts:[['pmax','농도별 최대 전력'],['P','시간에 따른 전력'],['I','시간에 따른 전류'],['V','시간에 따른 전압']],
 chart:(key,all)=>{
  if(key==='pmax')return {svg:linBars(all.map(({g,r})=>({name:valid(r.C)?r.C+' M':g.name.slice(0,8),value:r.pmax})),'최대 전력 (W)'),note:'농도가 높으면 연료 공급이 늘지만 막을 통과하는 메탄올(crossover)도 늘어납니다.'};
  const label={P:'전력 (W)',I:'전류 (A)',V:'전압 (V)'}[key];
  return {svg:drawChart({series:all.map(({g,r},i)=>kSeries(i,g.name,r.rows.map(q=>({x:q.t,y:q[key]})),{connect:true,dash:'none'})),xLabel:'시간 (min)',yLabel:label}),note:'세 농도를 겹쳐 비교합니다.'};
 },
 verify:(g,r,s,all)=>{
  const out=[];
  out.push(r.n?[r.n===r.rows.length?true:null,'측정값',r.n+'/'+r.rows.length+'개 시점 입력']:[false,'측정값','전류와 전압을 입력하세요.']);
  if(r.n)out.push([r.vavg<.1?null:true,'전압 수준','평균 '+kNum(r.vavg,3)+' V · 이론 기전력 약 1.21 V',r.vavg<.1?'1 Ω 부하에서 전압이 이론값보다 크게 낮은 이유는 무엇일까요?':null,['측정한 전류와 전압이 V = IR (R = 1 Ω)과 맞나요?','활성화·저항·물질전달 손실 중 무엇이 클까요?','셀 안에 기포(CO₂)가 있었나요?']]);
  if(valid(r.drift))out.push([Math.abs(r.drift)>=.01?null:true,'시간에 따른 안정성','처음과 끝의 전압 차 '+kNum(r.drift,3)+' V',Math.abs(r.drift)>=.01?'측정 중 전압이 변한 까닭은 무엇일까요?':null,['안정화 시간을 충분히 두었나요?','연료가 소모되었거나 기포가 생겼나요?']]);
  const ordered=all.filter(q=>q.r.C>0&&valid(q.r.pmax)).sort((a,b)=>a.r.C-b.r.C);
  if(ordered.length>2){const up=ordered.every((q,i)=>!i||q.r.pmax>ordered[i-1].r.pmax);out.push([null,'농도와 최대 전력',ordered.map(q=>q.r.C+' M: '+kSig(q.r.pmax)+' W').join(' · '),up?'10 M에서도 전력이 가장 크다면 crossover의 영향은 어떻게 설명할 수 있을까요?':'최대 전력이 농도 순서대로 변하지 않은 구간은 어디일까요?',['평균 전력으로 비교해도 순서가 같나요?','눈금 분해능(0.01 V)이 차이보다 크지 않나요?','같은 셀을 헹구고 측정했나요?']])}
  return out;
 },
 theory:[['DMFC 연료극','CH₃OH + H₂O → CO₂ + 6H⁺ + 6e⁻','메탄올이 산화되며 수소 이온은 막을, 전자는 외부 회로를 지납니다.'],['DMFC 공기극','3/2 O₂ + 6H⁺ + 6e⁻ → 3H₂O','전체 반응은 CH₃OH + 3/2 O₂ → CO₂ + 2H₂O 입니다.'],['PEMFC','2H₂ + O₂ → 2H₂O','연료극 2H₂ → 4H⁺ + 4e⁻, 공기극 O₂ + 4H⁺ + 4e⁻ → 2H₂O 입니다.'],['전력','P = I V','전류와 전압의 곱입니다.'],['Crossover','메탄올의 막 투과','연료가 막을 지나 공기극에서 반응하면 연료가 낭비되고 전압이 낮아집니다.']],
 sources:[['U.S. DOE, Parts of a Fuel Cell','https://www.energy.gov/cmei/fuels/parts-fuel-cell']],
 /* 3D model: preparation, filling, inside the cell and the 1 Ω measurement of the selected concentration. */
 model3d:{src:'sim3d-fuelcell.html',message:(v,s,g,r)=>({lapFuel:{C:v.C>0&&v.C<=10?v.C:null,V2:v.V2,V10:10*kN(s.V1)/1000*kN(s.MW)/(kN(s.rho)*kN(s.purity)/100),rows:v.C===r.C?r.rows.map(({t,I,V})=>({t,I,V})):[]}})},
 sim:{title:'연료 소모 예측 (Faraday 법칙)',fields:[['C','메탄올 농도','M',g=>simDef(g.f.C,10)],['V2','희석 용액 부피','mL',(g,s)=>simDef(s.V2,20)],['I','전류','A',(g,s,r)=>simDef(kMean(r.rows.map(q=>q.I)),0.04)],['t','운전 시간','min',(g,s,r)=>simDef(lastOf(r.rows,{}).t,10)],['V','셀 전압','V',(g,s,r)=>simDef(kMean(r.rows.map(q=>q.V)),0.03)]],
  run:(v,g,r,s)=>{if(!(v.I>0&&v.t>0&&v.V>0))return null;const mg=t=>v.I*t*60/(6*96485)*kN(s.MW)*1000;
   return {svg:drawChart({series:[kCurve(0,'소모한 메탄올',Array.from({length:30},(_,i)=>({x:v.t*i/29,y:mg(v.t*i/29)})))],xLabel:'시간 (min)',yLabel:'메탄올 (mg)'}),rows:[['전력 (W)',kSig(v.I*v.V)],['소모한 메탄올 (mg)',kSig(mg(v.t))],['전압 효율 (%)',kNum(v.V/1.21*100,1)],['생성한 물 (mg)',kSig(mg(v.t)/kN(s.MW)*2*18.02)]]}},
  note:'흐른 전류만큼 반응한 양입니다. crossover로 새는 메탄올은 포함하지 않습니다.'}
});

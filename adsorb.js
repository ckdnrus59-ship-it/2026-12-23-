'use strict';
/* 6주차 활성탄에 의한 아세트산 흡착 module. Loaded before script.js; its helpers are only used at run time. */
const AD_DEFAULTS={ca:'0.5',vt:'50',va:'10',M:'60.05',oxN:'0.1',oxV:'10',trials:['',''],significant:3};
const AD_SPEC=[['ca','아세트산 원액 농도','mol/L'],['vt','플라스크 총 부피','mL'],['va','적정에 쓴 거른 용액','mL'],['M','아세트산 분자량','g/mol'],['oxN','옥살산 농도','N'],['oxV','옥살산 부피','mL']];
const AD_ACID=[50,40,30,20,10,5]; // manual: mL of 0.5 N acetic acid in flasks 1~6
const AD_MAX_TRIALS=20;
let adChart='freundlich',adSim={};
const adRows=()=>AD_ACID.map(va=>({va:String(va),m:'',v:''}));
const adGroup=(name='실온',temp='')=>({id:uid(),name,temp,rows:adRows()});

function adSafe(raw){
 if(!raw||raw.version!==1||typeof raw.name!=='string'||!raw.name.trim()||!Array.isArray(raw.groups)||!raw.groups.length||raw.groups.length>80)return null;
 const text=x=>typeof x==='string'&&x.length<100?x:typeof x==='number'&&valid(x)?String(x):'';
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)?x:uid();
 const p=ADSORB.create(raw.name.trim().slice(0,100));p.id=id(raw.id);p.updated=typeof raw.updated==='string'?raw.updated:p.updated;
 for(const [k] of AD_SPEC)p.spec[k]=text(raw.spec?.[k]??AD_DEFAULTS[k]);
 /* projects saved before this had exactly two values, t1 and t2 */
 const trials=Array.isArray(raw.spec?.trials)?raw.spec.trials:[raw.spec?.t1??'',raw.spec?.t2??''];
 p.spec.trials=trials.length&&trials.length<=AD_MAX_TRIALS?trials.map(text):['',''];
 p.spec.significant=Number(raw.spec?.significant)===2?2:3;
 p.groups=raw.groups.map((g,i)=>{
  const o=adGroup(typeof g?.name==='string'?g.name.slice(0,60):'비교 '+i,text(g?.temp));o.id=id(g?.id);
  if(Array.isArray(g?.rows)&&g.rows.length&&g.rows.length<=200)o.rows=g.rows.map(r=>({va:text(r?.va),m:text(r?.m),v:text(r?.v)}));
  return o;
 });
 return p;
}
/* NaOH standardisation against oxalic acid: N_ox·V_ox = C·V̄ */
function adNaOH(spec){
 const t=spec.trials.map(N),ox=N(spec.oxN),ov=N(spec.oxV);
 if(![...t,ox,ov].every(v=>valid(v)&&v>0))return {t,mean:NaN,c:NaN};
 const mean=t.reduce((a,b)=>a+b,0)/t.length;return {t,mean,c:ox*ov/mean};
}
function adRow(row,spec,naoh){
 const va=N(row.va),m=N(row.m),v=N(row.v),ca=N(spec.ca),vt=N(spec.vt),al=N(spec.va),M=N(spec.M);
 const set=va>=0&&va<=vt&&ca>0&&vt>0;
 const c0=set?ca*va/vt:NaN,c=v>=0&&al>0&&naoh>0?naoh*v/al:NaN,cad=c0-c,x=cad*vt/1000*M;
 const ok=m>0&&c>0&&x>0;
 return {va,water:set?vt-va:NaN,m,v,c0,c,cad,x,ok,xm:ok?x/m:NaN,mcx:ok?m*c/x:NaN,lx:ok?Math.log10(x/m):NaN,lc:ok?Math.log10(c):NaN};
}
function adLine(points){
 const p=points.filter(q=>valid(q[0])&&valid(q[1])),n=p.length;if(n<3)return null;
 const mx=p.reduce((s,q)=>s+q[0],0)/n,my=p.reduce((s,q)=>s+q[1],0)/n;
 const sxx=p.reduce((s,q)=>s+(q[0]-mx)**2,0),sxy=p.reduce((s,q)=>s+(q[0]-mx)*(q[1]-my),0),syy=p.reduce((s,q)=>s+(q[1]-my)**2,0);
 if(!(sxx>0))return null;
 const slope=sxy/sxx,icpt=my-slope*mx;
 return {slope,icpt,n,r2:syy>0?sxy*sxy/(sxx*syy):1,min:Math.min(...p.map(q=>q[0])),max:Math.max(...p.map(q=>q[0]))};
}
function adCalc(g,spec){
 const naoh=adNaOH(spec),rows=g.rows.map(r=>adRow(r,spec,naoh.c));
 const f=adLine(rows.map(r=>[r.lc,r.lx])),l=adLine(rows.map(r=>[r.ok?r.c:NaN,r.mcx]));
 return {naoh,rows,
  freundlich:f&&{...f,n_:f.slope,k:10**f.icpt},
  langmuir:l&&l.slope!==0&&l.icpt!==0?{...l,a:1/l.slope,b:l.slope/l.icpt}:null};
}
const adNow=(g=activeGroup())=>adCalc(g,project.spec);
/* Why a flask is left out of the isotherm fit: [column, reason]. */
function adReason(o){
 const vt=N(project.spec.vt);
 if(o.ok)return null;
 if(!valid(o.va))return ['va','아세트산 부피 미입력'];
 if(o.va<0||o.va>vt)return ['va','아세트산 부피가 0~'+vt+' mL를 벗어남'];
 if(o.v<0)return ['v','NaOH 소비량이 음수'];
 if(o.m<=0)return ['m','활성탄 질량은 0보다 커야 함'];
 if(!valid(o.v))return ['v','NaOH 소비량 미입력'];
 if(!valid(o.m))return ['m','활성탄 질량 미입력'];
 if(!valid(o.c))return ['v','NaOH 표준화 값 필요'];
 if(!(o.c>0))return ['v','평형 농도가 0'];
 if(!(o.c<o.c0))return ['v','평형 농도가 초기 농도 이상 (흡착량이 0 이하)'];
 return ['va','실험 조건 값 확인'];
}
/* Blank cells are not input errors. */
function adIssues(g){
 const r=adNow(g),out=[];
 g.rows.forEach((row,i)=>{const why=adReason(r.rows[i]);if(!why||/미입력|표준화/.test(why[1])||row.m===''&&row.v===''&&why[0]!=='va')return;
  out.push(['[data-arow="'+i+'"][data-akey="'+why[0]+'"]',(i+1)+'번: '+why[1]])});
 return out;
}
function adUsage(g){
 const r=adNow(g),used=r.rows.filter(o=>o.ok).length,out=r.rows.map((o,i)=>o.ok?null:(i+1)+'번 '+adReason(o)[1]).filter(Boolean);
 return '전체 '+r.rows.length+'개 · 회귀분석 사용 '+used+'개 · 제외 '+out.length+'개'+(out.length?' ('+out.join(', ')+')':'')+(used<3?' · 3개 미만이라 등온식 결과를 보류합니다.':'');
}
/* Four decimals, as in the manual's tables. */
const adNum=(x,d=4)=>valid(x)?x.toFixed(d):'—';
const adTemp=g=>g.temp&&!g.name.includes(g.temp+' ℃')?' ('+esc(g.temp)+' ℃)':'';
const adSub=s=>s.replace(/_(NaOH|ox|총)/g,'<sub>$1</sub>');
const adSheet=(head,rows)=>'<div class="data-wrap"><table class="data-table ad-table"><thead><tr>'+head.map(h=>'<th>'+h[0]+(h[1]?'<span>'+h[1]+'</span>':'')+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';

function adData(){
 const g=activeGroup(),p=project.spec;
 const cell=(r,i,k,label)=>'<td><input class="cell" type="number" step="any" data-arow="'+i+'" data-akey="'+k+'" value="'+val(r[k])+'" aria-label="'+(i+1)+'번 '+label+'"></td>';
 E('workspace').innerHTML=header('실험 데이터',action('모의 데이터 불러오기','sample')+action('비우기','clear','quiet'))+
 '<h2 class="lin-title">NaOH 표준화</h2><div class="flow-set ad-naoh">'+p.trials.map((v,i)=>'<span class="trial"><label class="field">'+(i+1)+'회 소비량 <input class="number" type="number" step="any" data-atrial="'+i+'" value="'+val(v)+'"> <span class="unit">mL</span></label><button type="button" data-action="del-trial" data-trial="'+i+'" title="'+(i+1)+'회 삭제" aria-label="'+(i+1)+'회 삭제" '+(p.trials.length<=1?'disabled':'')+'>×</button></span>').join('')+'<button class="quiet" data-action="add-trial" '+(p.trials.length>=AD_MAX_TRIALS?'disabled':'')+'>+ 적정 추가</button></div>'+
 '<details class="spec"><summary>실험 조건 · 시약</summary><div class="field-grid">'+AD_SPEC.map(([k,l,u])=>field(l,k,p[k],u,'aspec')).join('')+'</div><div class="field-grid"><label>상수 표시 <select data-display="significant">'+option('유효숫자 3자리',3,p.significant)+option('유효숫자 2자리',2,p.significant)+'</select></label></div></details>'+
 groupTabs()+'<div class="section-heading"><h2>'+esc(g.name)+'</h2>'+'</div>'+
 '<div class="flow-set"><label class="field">온도 <input class="number" type="number" step="any" data-atemp value="'+val(g.temp)+'"> <span class="unit">℃</span></label></div>'+
 '<div class="data-wrap"><table class="data-table ad-table"><thead><tr><th>번호</th><th>아세트산<span>mL</span></th><th>NaOH 소비량<span>mL</span></th><th>활성탄 질량<span>g</span></th><th>증류수<span>mL · 계산</span></th><th>초기 농도<span>mol/L · 계산</span></th></tr></thead><tbody>'+g.rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+cell(r,i,'va','아세트산')+cell(r,i,'v','NaOH 소비량')+cell(r,i,'m','활성탄 질량')+'<td class="auto" id="ad-water-'+i+'">—</td><td class="auto" id="ad-c0-'+i+'">—</td>'+'</tr>').join('')+'</tbody></table></div>'+
 '<div class="input-foot row-tools"><button class="quiet" data-action="add-row">+ 용액 추가</button><button class="quiet" data-action="pop-row" '+(g.rows.length<=1?'disabled':'')+'>− 용액 삭제</button></div>'+
 '<div id="input-issues"></div><div class="input-foot"><span class="note" id="ad-status"></span>'+action('결과 산출','page','primary','data-page="calc"')+'</div>';
 adUpdate();
}
function adUpdate(){
 const r=adNow();
 r.rows.forEach((o,i)=>{if(E('ad-water-'+i))E('ad-water-'+i).textContent=valid(o.water)?Number(o.water.toFixed(2)):'—';if(E('ad-c0-'+i))E('ad-c0-'+i).textContent=adNum(o.c0,3)});
 const n=r.rows.filter(o=>o.ok).length;
 E('ad-status').innerHTML=n>=3?'':'NaOH 표준화 적정값과, 용액 3개 이상의 NaOH 소비량·활성탄 질량이 필요합니다.';
 document.querySelectorAll('[data-arow]').forEach(el=>el.setAttribute('aria-invalid',String(el.value!==''&&!(N(el.value)>=0))));
 showIssues(adIssues(activeGroup()));
}
const AD_HEAD1=[['번호'],['초기 농도','mol/L'],['NaOH 소비','mL'],['평형 농도 c','mol/L'],['흡착 농도','mol/L'],['흡착 무게 x','g'],['x/m','g/g']];
const AD_HEAD2=[['번호'],['m','g'],['c','mol/L'],['x','g'],['x/m','g/g'],['mc/x','mol/L'],['log(x/m)'],['log c']];
const adTable1=r=>r.rows.map((o,i)=>[i+1,adNum(o.c0,3),valid(o.v)?o.v:'—',adNum(o.c),adNum(o.cad),adNum(o.x),adNum(o.xm)]);
const adTable2=r=>r.rows.map((o,i)=>[i+1,valid(o.m)?o.m:'—',adNum(o.c),adNum(o.x),adNum(o.xm),adNum(o.mcx),adNum(o.lx),adNum(o.lc)]);
function adConstants(){
 const v=x=>valid(x)?sig(x):'—';
 return adSheet([['온도 조건'],['Freundlich n'],['k'],['R²'],['Langmuir a','g/g'],['b','L/mol'],['R²']],project.groups.map(g=>{const r=adNow(g),f=r.freundlich,l=r.langmuir;return [esc(g.name.replace(' (예시)',''))+(g.temp&&!g.name.includes(g.temp+' ℃')?'<br>'+esc(g.temp)+' ℃':''),v(f?.n_),v(f?.k),adNum(f?.r2),v(l?.a),v(l?.b),adNum(l?.r2)]}));
}
function adFormulas(g){
 const r=adNow(g),f=r.freundlich,l=r.langmuir,p=project.spec,o=r.rows.find(q=>q.ok),d=adNum;
 if(!valid(r.naoh.c)||!o)return ['계산 불가: NaOH 표준화 값과 적정 소비량을 확인하세요.'];
 const i=r.rows.indexOf(o)+1;
 return [
 'C_NaOH = N_ox·V_ox/V̄ = '+p.oxN+' × '+p.oxV+'/'+d(r.naoh.mean,2)+' ≈ '+d(r.naoh.c)+' M',
 '['+i+'번] 초기 농도 = '+p.ca+' × '+o.va+'/'+p.vt+' ≈ '+d(o.c0,3)+' mol/L',
 'c = C_NaOH·V/'+p.va+' ≈ '+d(r.naoh.c)+' × '+o.v+'/'+p.va+' ≈ '+d(o.c)+' mol/L',
 'x = (초기 농도 − c)·V_총·M ≈ ('+d(o.c0,3)+' − '+d(o.c)+') × '+p.vt+'/1000 × '+p.M+' ≈ '+d(o.x)+' g',
 'x/m ≈ '+d(o.x)+'/'+o.m+' ≈ '+d(o.xm)+', mc/x ≈ '+d(o.mcx)+', log(x/m) ≈ '+d(o.lx)+', log c ≈ '+d(o.lc),
 f?'Freundlich: log(x/m) = n·log c + log k → n ≈ '+d(f.slope)+', log k ≈ '+d(f.icpt)+', k ≈ '+d(f.k)+' (R² '+d(f.r2)+')':'Freundlich: 계산 가능한 점 3개 이상 필요',
 l?'Langmuir: mc/x = c/a + 1/(ab) → 기울기 '+d(l.slope)+', 절편 '+d(l.icpt)+' → a ≈ '+d(l.a)+', b ≈ '+d(l.b,2)+' (R² '+d(l.r2)+')':'Langmuir: 계산 가능한 점 3개 이상 필요'
 ];
}
function adCalcPage(){
 const g=activeGroup(),r=adNow(),p=r.naoh;
 E('workspace').innerHTML=header('결과 산출',action('표 복사','copy-tables')+action('계산식 복사','copy-formulas')+action('결과표 CSV','results-csv'))+
 '<h2 class="lin-title">NaOH 표준화</h2><div class="section">'+adSheet([...p.t.map((_,i)=>[(i+1)+'회','mL']),['평균','mL'],['NaOH 농도','M']],[[...p.t.map(v=>valid(v)?v:'—'),adNum(p.mean,2),adNum(p.c)]])+'</div>'+
 groupTabs()+'<h2 class="lin-title">평형 농도와 흡착량 · '+esc(g.name)+adTemp(g)+'</h2><div class="section">'+adSheet(AD_HEAD1,adTable1(r))+'<p class="note">'+esc(adUsage(g))+'</p></div>'+
 '<h2 class="lin-title">등온식 좌표</h2><div class="section">'+adSheet(AD_HEAD2,adTable2(r))+'</div>'+
 '<h2 class="lin-title">온도에 따른 흡착 상수</h2><div class="section">'+adConstants()+'</div>'+
 '<h2 class="lin-title">계산 과정</h2><details class="formula-details"><summary><strong>'+esc(g.name)+'</strong></summary><div class="theory-body">'+adFormulas(g).map(t=>'<div class="formula-line">'+adSub(esc(t))+'</div>').join('')+'</div></details>';
}
const AD_STYLE=[['#202124','circle'],['#CF5C28','triangle'],['#0057FF','circle'],['#297652','triangle']];
function adPlot(kind){
 const series=[],fr=kind==='freundlich';
 project.groups.forEach((g,i)=>{
  if(!shownGroups().includes(g))return;
  const r=adNow(g),[color,shape]=AD_STYLE[i%4],fit=r[kind];
  const pts=r.rows.map((o,j)=>({x:fr?o.lc:o.c,y:fr?o.lx:o.mcx,label:g.name+' '+(j+1)+'번'})).filter((_,j)=>r.rows[j].ok);
  series.push({label:g.name+' 실험',color,shape,points:pts});
  if(fit)series.push({label:g.name+' 모델',color,noMarker:true,connect:true,dash:'none',points:[fit.min,fit.max].map(x=>({x,y:fit.slope*x+fit.icpt}))});
 });
 return drawChart({series,xLabel:fr?'log c':'c (mol/L)',yLabel:fr?'log(x/m)':'mc/x (mol/L)'});
}
function adGraphPage(){
 E('workspace').innerHTML=header('데이터 분석',action('PNG 저장','graph-png')+action('SVG 저장','graph-svg'))+'<div class="chart-controls"><label for="ad-chart">그래프</label><select id="ad-chart">'+option('Freundlich','freundlich',adChart)+option('Langmuir','langmuir',adChart)+'</select></div>'+dataPicker()+'<div id="graph-content"></div>';
 adGraph();
}
/* x/m at the same flask number, for the temperature comparison. */
function adCompare(){
 const all=shownGroups().map(g=>adNow(g));
 const n=Math.max(...shownGroups().map(g=>g.rows.length));
 return adSheet([['번호'],...shownGroups().map(g=>[esc(g.name),'x/m (g/g)'])],Array.from({length:n},(_,i)=>[i+1,...all.map(r=>adNum(r.rows[i]?.xm))]));
}
function adModelTable(fr){
 const r=adNow(),f=fr?r.freundlich:r.langmuir;
 return adSheet([['번호'],['c','mol/L'],['x/m 실험','g/g'],['x/m 모델','g/g']],r.rows.map((o,i)=>[i+1,adNum(o.c),adNum(o.xm),adNum(o.ok&&f?(fr?f.k*o.c**f.n_:f.a*f.b*o.c/(1+f.b*o.c)):NaN)]));
}
function adGraph(){
 const fr=adChart==='freundlich';
 E('graph-content').innerHTML='<figure class="lin-figure">'+adPlot(adChart)+'<figcaption class="note">점은 실험값, 실선은 모델(최소제곱 직선)입니다. '+(fr?'기울기 = n, 절편 = log k':'기울기 = 1/a, 절편 = 1/(ab)')+'</figcaption></figure>'+
 '<h2 class="lin-title">실험값과 모델값 · '+esc(activeGroup().name)+'</h2><div class="section">'+adModelTable(fr)+'</div><h2 class="lin-title">흡착 상수</h2><div class="section">'+adConstants()+'</div><h2 class="lin-title">온도에 따른 흡착 정도</h2>'+adCompare();
}
function adVerifyPage(){
 const g=activeGroup(),r=adNow(),f=r.freundlich,l=r.langmuir,rows=[];
 r.rows.forEach((o,i)=>{if(!o.ok)return;
  if(f){const m=f.k*o.c**f.n_;rows.push([(i+1)+'번 x/m · Freundlich (g/g)',adNum(o.xm),adNum(m),relErr(o.xm,m),'x/m = k·cⁿ, 이 온도 실험의 회귀 상수'])}
  if(l){const m=l.a*l.b*o.c/(1+l.b*o.c);rows.push([(i+1)+'번 x/m · Langmuir (g/g)',adNum(o.xm),adNum(m),relErr(o.xm,m),'x/m = abc/(1+bc), 이 온도 실험의 회귀 상수'])}
 });
 checkPage(rows,adIssues(g));
 E('workspace').insertAdjacentHTML('beforeend','<p class="note">'+esc(adUsage(g))+'</p>');
}
function adExportPage(){E('workspace').innerHTML=header('내보내기')+'<div class="export-list">'+[['원자료','전체 온도 조건의 입력값','CSV 다운로드','raw-csv'],['계산 결과표','매뉴얼 결과표와 흡착 상수','CSV 다운로드','results-csv'],['계산 과정','선택 조건의 계산식 및 대입 과정','텍스트 복사','copy-formulas'],['계산 과정','선택 조건의 계산식 및 대입 과정','TXT 다운로드','formula-txt'],['그래프','Freundlich · Langmuir 그래프','데이터 분석','page'],['프로젝트','프로젝트 전체 데이터 백업','JSON 백업','backup']].map(([t,n,b,a])=>'<div class="export-row"><div><strong>'+t+'</strong><p class="note">'+n+'</p></div>'+action(b,a,'',a==='page'?'data-page="graph"':'')+'</div>').join('')+'</div>'}
function adTheoryPage(){
 const list=[
 ['흡착','x/m','흡착제(활성탄) 1 g에 붙은 용질(아세트산)의 무게입니다. 평형 농도, 온도, 표면적에 따라 달라집니다.'],
 ['Freundlich','x/m = kc<sup>n</sup>','로그를 취하면 log(x/m) = log k + n·log c 인 직선이 됩니다. k, n은 실험 상수입니다.'],
 ['Langmuir','x/m = abc/(1 + bc)','한 흡착점에 한 분자만 붙고, 흡착점의 에너지가 같으며, 분자끼리 상호작용이 없다고 가정합니다. mc/x = c/a + 1/(ab) 로 바꾸면 직선이 됩니다.'],
 ['평형 농도','c = C<sub>NaOH</sub>V<sub>NaOH</sub>/V<sub>시료</sub>','거른 용액을 NaOH 표준용액으로 적정해 남은 아세트산 농도를 구합니다. 시료에 더한 증류수는 몰수를 바꾸지 않습니다.']
 ];
 E('workspace').innerHTML=header('실험 이론')+'<div class="theory-list">'+list.map(([t,f,b])=>'<details class="formula-details"><summary><h2>'+t+'</h2><span class="formula-line">'+f+'</span></summary><div class="theory-body">'+esc(b)+'</div></details>').join('')+'</div>';
}
/* The simulator has its own flasks. They start as the group's solutions and can be added or removed
   without touching the measured data. */
const AD_MAX_FLASKS=12;
const adShort=c=>String(Number(c.toFixed(3)));
/* A new flask goes in the middle of the widest concentration gap, preferring the higher one. */
function adNextC0(list){
 const s=[0,...list].sort((a,b)=>a-b);let gap=0,mid=0;
 for(let i=1;i<s.length;i++)if(s[i]-s[i-1]>=gap-1e-9){gap=Math.max(gap,s[i]-s[i-1]);mid=(s[i]+s[i-1])/2}
 return Number(mid.toFixed(4));
}
function adFlasks(g){
 const p=project.spec,c0=g.rows.map(r=>N(p.ca)*N(r.va)/N(p.vt)).filter(c=>valid(c)&&c>0).slice(0,AD_MAX_FLASKS);
 return c0.length?c0:AD_ACID.map(va=>0.5*va/50);
}
/* Where does a flask settle? Solve (C0 − c)·V·M = m·q(c) for c with the fitted isotherm. */
/* Model constants: what the user typed, else the fit of this temperature, else an assumed value. */
const AD_CONST={langmuir:[['a','a','g/g',0.35],['b','b','L/mol',10]],freundlich:[['k','k','',0.4],['n_','n','',0.4]]};
function adConst(){
 const fit=adNow()[adSim.model];
 return AD_CONST[adSim.model].map(([key,,,assumed])=>adSim.edit?.[key]??(fit&&fit[key]>0?String(Number(fit[key].toPrecision(3))):String(assumed)));
}
function adPredict(C0){
 const r=adNow(),p=project.spec,m=N(adSim.m),V=N(adSim.V)/1000,M=N(p.M),fr=adSim.model==='freundlich',[u,w]=adConst().map(N),fit=fr?{k:u,n_:w}:{a:u,b:w};
 if(!(C0>0&&m>0&&V>0&&M>0)||!(fr?fit.k>0&&fit.n_>0:fit.a>0&&fit.b>0))return null;
 const q=fr?c=>fit.k*c**fit.n_:c=>fit.a*fit.b*c/(1+fit.b*c);
 let lo=0,hi=C0;for(let i=0;i<60;i++){const c=(lo+hi)/2;if((C0-c)*V*M>m*q(c))lo=c;else hi=c}
 const c=(lo+hi)/2,naoh=r.naoh.c;
 return {q,c,C0,x:(C0-c)*V*M,xm:(C0-c)*V*M/m,removed:(C0-c)/C0*100,naoh:naoh>0?c*N(p.va)/naoh:NaN};
}
/* The measured solution behind flask i, only while the flask still has the same C0 and carbon mass. */
function adMeasured(rows,i){
 const o=rows.filter(q=>q.c0>0)[i];return o&&Math.abs(o.c0-adSim.flasks[i])<1e-9&&(!(o.m>0)||Math.abs(o.m-N(adSim.m))<1e-9)&&Math.abs(N(project.spec.vt)-N(adSim.V))<1e-9?o:null;
}
function adSend3d(){
 const frame=E('ad-sim-frame');if(!frame)return;
 const s=adPredict(adSim.flasks[adSim.pick]);
 frame.contentWindow.postMessage({lapAdsorb:{flasks:adSim.flasks,pick:adSim.pick,temp:N(activeGroup().temp),V:N(adSim.V),
  c0:adSim.flasks[adSim.pick],ce:s?s.c:NaN,q:s?s.xm:NaN,endpoint:s?s.naoh:NaN,model:(adSim.model==='freundlich'?'Freundlich':'Langmuir')+' 모델'}},'*');
}
addEventListener('message',e=>{const f=E('ad-sim-frame'),h=e.data?.lapAdsorbHeight;if(f&&e.source===f.contentWindow&&Number.isFinite(h)&&h>0)f.style.height=Math.ceil(h)+'px'});
function adChips(){
 E('ad-flasks').innerHTML=adSim.flasks.map((c,i)=>'<button class="group-tab" data-action="flask-pick" data-flask="'+i+'" aria-pressed="'+(i===adSim.pick)+'">'+(i+1)+'번 · '+adShort(c)+'</button>').join('')+
 '<button class="quiet" data-action="flask-add" '+(adSim.flasks.length>=AD_MAX_FLASKS?'disabled':'')+'>+ 플라스크 추가</button><button class="quiet" data-action="flask-remove" '+(adSim.flasks.length<=1?'disabled':'')+'>선택 플라스크 빼기</button>';
}
function adPairTable(all,rows){
 const sub=[['c','mol/L'],['NaOH','mL'],['x/m','g/g']],th=(c,cls)=>'<th class="'+cls+'">'+c[0]+'<span>'+c[1]+'</span></th>';
 return '<div class="data-wrap"><table class="data-table ad-table pair-table"><thead><tr><th rowspan="2">번호</th><th rowspan="2">초기 농도<span>mol/L</span></th><th colspan="3">실험값</th><th colspan="3" class="model">모델 예측값</th></tr><tr>'+sub.map(c=>th(c,'')).join('')+sub.map(c=>th(c,'model')).join('')+'</tr></thead><tbody>'+
  all.map((o,i)=>{const e=adMeasured(rows,i);return '<tr>'+[i+1,adNum(adSim.flasks[i],3),adNum(e?.c),e&&valid(e.v)?e.v:'—',adNum(e?e.x/e.m:NaN)].map(v=>'<td>'+v+'</td>').join('')+[adNum(o?.c),adNum(o?.naoh,1),adNum(o?.xm)].map(v=>'<td class="model">'+v+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div>';
}
function adSimOutput(){
 adChips();adSend3d();
 const rows=adNow().rows,all=adSim.flasks.map(adPredict),s=all[adSim.pick];
 if(!s){activePlot=null;E('ad-sim-output').innerHTML='<div class="empty">초기 농도, 활성탄 무게, 용액 부피, 모델 상수를 0보다 크게 입력하세요.</div>';return}
 const top=Math.max(...all.filter(Boolean).map(o=>o.C0)),curve=Array.from({length:60},(_,i)=>{const c=(i+1)/60*top*0.9;return {x:c,y:s.q(c)}});
 const measured=rows.map(o=>({x:o.c,y:o.x/o.m})).filter(q=>valid(q.x)&&valid(q.y));
 E('ad-sim-output').innerHTML='<div class="plot-grid"><figure>'+drawChart({series:[{label:'모델 (흡착 등온선)',color:'#202124',noMarker:true,connect:true,dash:'none',points:curve},{label:'실험값',color:'#202124',points:measured},{label:'선택 플라스크 (모델)',color:'#CF5C28',shape:'triangle',points:[{x:s.c,y:s.xm}]}],xLabel:'평형 농도 c (mol/L)',yLabel:'x/m (g/g)'})+'</figure><div class="plot-side"><h2>'+(adSim.pick+1)+'번 플라스크</h2>'+linTable(['항목','값'],[linRow('평형 농도 (mol/L)',[adNum(s.c)]),linRow('흡착량 x (g)',[adNum(s.x)]),linRow('제거율 (%)',[adNum(s.removed,1)])])+'</div></div>'+
 '<h2 class="lin-title lin-gap">실험값과 모델값 비교</h2>'+adPairTable(all,rows)+
 '<p class="notice">모델값은 이 온도의 실험에서 구한 상수로 계산합니다. 추가하거나 농도를 바꾼 플라스크는 실험값이 없습니다.</p>';
}
function adSimPage(){
 const g=activeGroup();
 if(adSim.group!==g.id){const flasks=adFlasks(g),m=N(g.rows[0]?.m);adSim={group:g.id,flasks,pick:0,V:String(project.spec.vt),m:String(m>0?m:1),model:adSim.model||'langmuir'}}
 E('workspace').innerHTML=header('시뮬레이터',action('실험값으로 복원','sim-reset'))+groupTabs()+'<div class="group-tabs" aria-label="등온식 모델 선택">'+[['langmuir','Langmuir 모델'],['freundlich','Freundlich 모델']].map(([k,t])=>action(t,'ad-model','group-tab','data-model="'+k+'" aria-pressed="'+(adSim.model===k)+'"')).join('')+'</div><div class="group-tabs" id="ad-flasks" aria-label="플라스크 선택"></div><iframe class="sim-frame" id="ad-sim-frame" src="sim3d-adsorb.html" title="활성탄 흡착 실험 장치 3D 모형"></iframe>'+
 '<div class="flow-set"><label class="field">선택 플라스크 초기 농도 <input class="number" type="number" step="any" data-asim="c0" value="'+adSim.flasks[adSim.pick]+'"> <span class="unit">mol/L</span></label><label class="field">활성탄 무게 <input class="number" type="number" step="any" data-asim="m" value="'+val(adSim.m)+'"> <span class="unit">g</span></label><label class="field">용액 부피 <input class="number" type="number" step="any" data-asim="V" value="'+val(adSim.V)+'"> <span class="unit">mL</span></label>'+AD_CONST[adSim.model].map(([key,label,unit],i)=>'<label class="field">모델 상수 '+label+' <input class="number" type="number" step="any" data-aconst="'+key+'" value="'+val(adConst()[i])+'"> <span class="unit">'+unit+'</span></label>').join('')+'</div><p class="note">'+(adNow()[adSim.model]?'모델 상수의 처음 값은 이 온도의 실험에서 구한 값입니다.':'실험 데이터가 없어 모델 상수는 가정값입니다.')+'</p><div id="ad-sim-output"></div>';
 E('ad-sim-frame').addEventListener('load',adSend3d);
 adSimOutput();
}
function adPick(i){adSim.pick=i;const el=document.querySelector('[data-asim="c0"]');if(el)el.value=Number(adSim.flasks[i].toFixed(4));adSimOutput()}
function adRawCSV(){
 const p=project.spec,rows=[...p.trials.map((v,i)=>['NaOH '+(i+1)+'회 (mL)',v]),...AD_SPEC.map(([k,l,u])=>[l+' ('+u+')',p[k]]),[],['온도 조건','온도 (℃)','번호','아세트산 (mL)','활성탄 (g)','NaOH 소비 (mL)']];
 project.groups.forEach(g=>g.rows.forEach((r,i)=>rows.push([g.name,g.temp,i+1,r.va,r.m,r.v])));
 exportFile(safeName(project.name)+'_raw.csv',csv(rows),'text/csv;charset=utf-8');
}
function adResultsCSV(){
 const head=h=>h.map(([t,u])=>t+(u?' ('+u+')':'')),rows=[['NaOH 농도 (M)',adNum(adNaOH(project.spec).c)]];
 project.groups.forEach(g=>{const r=adNow(g);rows.push([],[g.name,g.temp?g.temp+' ℃':''],head(AD_HEAD1),...adTable1(r),[],head(AD_HEAD2),...adTable2(r))});
 rows.push([],['온도 조건','n','k','R² (Freundlich)','a (g/g)','b (L/mol)','R² (Langmuir)']);
 project.groups.forEach(g=>{const r=adNow(g),f=r.freundlich,l=r.langmuir;rows.push([g.name,adNum(f?.n_),adNum(f?.k),adNum(f?.r2),adNum(l?.a),adNum(l?.b,2),adNum(l?.r2)])});
 exportFile(safeName(project.name)+'_results.csv',csv(rows),'text/csv;charset=utf-8');
}
/* Flasks that follow a Langmuir isotherm, titrated with the NaOH strength currently entered. */
function adSample(){
 if(!valid(adNaOH(project.spec).c))project.spec.trials=['4.8','4.8'];
 const p=project.spec,naoh=adNaOH(p).c,ca=N(p.ca),vt=N(p.vt),al=N(p.va),M=N(p.M);
 const groups=[['모의 데이터 (22 ℃)','22',.35],['모의 데이터 (35 ℃)','35',.3]].map(([name,temp,a])=>({...adGroup(name,temp),rows:adRows().map(r=>{
  const c0=ca*N(r.va)/vt,m=1,b=10;let lo=0,hi=c0;
  for(let i=0;i<60;i++){const c=(lo+hi)/2;if((c0-c)*vt/1000*M>m*a*b*c/(1+b*c))lo=c;else hi=c}
  return {...r,m:String(m),v:(lo*al/naoh).toFixed(2)}})}));
 addSimulated(groups,g=>g.rows.every(r=>r.m===''&&r.v===''));
}
const ADSORB={
 name:'활성탄에 의한 아세트산 흡착',category:'물질전달',example:'예: 6주차 흡착',
 create:name=>({version:1,id:uid(),module:'adsorb',name,updated:new Date().toISOString(),spec:clone(AD_DEFAULTS),groups:[adGroup('실온'),adGroup('35 ℃','35')]}),
 safe:adSafe,update:adUpdate,
 formulaText:()=>project.name+' / '+activeGroup().name+'\n\n'+adFormulas(activeGroup()).join('\n'),
 pages:{data:adData,calc:adCalcPage,graph:adGraphPage,verify:adVerifyPage,export:adExportPage,theory:adTheoryPage,sim:adSimPage},
 actions:{
  'create-group':()=>{const name=E('group-name').value.trim();if(!name)return;project.groups.push(adGroup(name));groupIndex=project.groups.length-1;E('dialog').close();save();render()},
  sample:adSample,
  clear:()=>{if(!confirm('선택 조건의 측정값을 비울까요?'))return;const g=activeGroup();g.rows=adRows();g.name=g.name.startsWith('모의')?(g.temp==='22'?'실온':g.temp?g.temp+' ℃':'데이터 '+(groupIndex+1)):g.name.replace(' (예시)','');save();render()},
  'add-row':()=>{const g=activeGroup();if(g.rows.length>=200){notify('용액은 최대 200개까지 지원합니다.');return}g.rows.push({va:'',m:'',v:''});save();render();document.querySelector('[data-arow="'+(g.rows.length-1)+'"][data-akey="va"]').focus()},
  'pop-row':()=>{const g=activeGroup();if(g.rows.length>1&&confirm(g.rows.length+'번 용액을 삭제할까요?')){g.rows.pop();adSim={};save();render()}},
  'add-trial':()=>{const t=project.spec.trials;if(t.length>=AD_MAX_TRIALS)return;t.push('');save();render();document.querySelector('[data-atrial="'+(t.length-1)+'"]').focus()},
  'del-trial':b=>{const t=project.spec.trials,i=Number(b.dataset.trial);if(t.length>1&&(t[i]===''||confirm((i+1)+'회 적정값을 삭제할까요?'))){t.splice(i,1);save();render()}},
  'sim-reset':()=>{adSim={};adSimPage()},
  'ad-model':b=>{adSim.model=b.dataset.model;adSimPage()},
  'flask-pick':b=>adPick(Number(b.dataset.flask)),
  'flask-add':()=>{if(adSim.flasks.length>=AD_MAX_FLASKS)return;adSim.flasks.push(adNextC0(adSim.flasks));adPick(adSim.flasks.length-1)},
  'flask-remove':()=>{if(adSim.flasks.length<=1)return;adSim.flasks.splice(adSim.pick,1);adPick(Math.min(adSim.pick,adSim.flasks.length-1))},
  'raw-csv':adRawCSV,'results-csv':adResultsCSV
 }
};
const adOpen=()=>project?.module==='adsorb';
document.addEventListener('input',e=>{
 const t=e.target;if(!adOpen())return;
 if(t.dataset.aconst!==undefined){(adSim.edit??={})[t.dataset.aconst]=t.value;adSimOutput();return}
 if(t.dataset.asim!==undefined){if(t.dataset.asim==='c0'){const c=N(t.value);if(!(c>0&&c<=2))return;adSim.flasks[adSim.pick]=c}else adSim[t.dataset.asim]=t.value;adSimOutput();return}
 if(t.dataset.atrial!==undefined)project.spec.trials[Number(t.dataset.atrial)]=t.value;
 else if(t.dataset.aspec!==undefined)project.spec[t.dataset.aspec]=t.value;
 else if(t.dataset.atemp!==undefined)activeGroup().temp=t.value;
 else if(t.dataset.arow!==undefined)activeGroup().rows[Number(t.dataset.arow)][t.dataset.akey]=t.value;
 else return;
 save();adUpdate();
});
document.addEventListener('change',e=>{
 const t=e.target;if(!adOpen())return;
 if(t.id==='ad-chart'){adChart=t.value;adGraph()}
});
document.addEventListener('keydown',e=>{
 const t=e.target;if(e.key!=='Enter'||!t.matches('[data-arow]'))return;
 e.preventDefault();e.stopImmediatePropagation();
 const next=document.querySelector('[data-arow="'+(Number(t.dataset.arow)+1)+'"][data-akey="'+t.dataset.akey+'"]');if(next)next.focus();else t.blur();
});
document.addEventListener('paste',e=>{
 const t=e.target;if(!adOpen()||!t.matches('[data-arow]'))return;const text=e.clipboardData.getData('text/plain');if(!/[\t\n\r]/.test(text))return;
 e.preventDefault();const keys=['va','v','m'],rows=text.trimEnd().split(/\r?\n/).map(r=>r.split('\t')),g=activeGroup(),r0=Number(t.dataset.arow),c0=keys.indexOf(t.dataset.akey);
 if(rows.length+r0>200||rows.some(r=>r.length+c0>3||r.some(v=>v.trim()!==''&&!valid(N(v))))){notify('붙여넣기 범위 또는 숫자를 확인하세요.');return}
 while(g.rows.length<r0+rows.length)g.rows.push({va:'',m:'',v:''});rows.forEach((r,i)=>r.forEach((v,j)=>g.rows[r0+i][keys[c0+j]]=v.trim()));save();render();notify('측정값을 붙여넣었습니다.');
});

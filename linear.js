'use strict';
/* 2주차 선형 열전도율 module. Loaded before script.js; helpers from script.js are only used at run time. */
const LIN_MATERIALS={brass:['황동',109],al:['알루미늄',205],sus:['스테인리스',15.3],cu:['구리',385]};
/* Where the literature values above come from. 304 stainless is NIST's curve fit evaluated at 300 K. */
const LIN_SOURCES=[
 ['구리·알루미늄·황동','HyperPhysics (Georgia State University), Thermal Conductivity — Young, University Physics 7판 표 15-5 인용, 온도 표기 없음','https://hyperphysics.gsu.edu/hbase/Tables/thrcn.html'],
 ['스테인리스(304)','NIST Cryogenics, 304 Stainless 곡선식을 300 K에서 계산','https://trc.nist.gov/cryogenics/materials/304Stainless/304Stainless_rev.htm']
];
const linSources=()=>'<div class="lin-sources"><strong>문헌값 출처</strong><ul>'+LIN_SOURCES.map(([m,t,u])=>'<li>'+m+': <a href="'+u+'" target="_blank" rel="noopener">'+t+'</a></li>').join('')+'</ul></div>';
const LIN_DEFAULTS={kR:'320',LR:'30',La:'4.0',Lb:'2.0',d:'40',temperaturePlaces:1,significant:3};
const LIN_SPEC=[['kR','기준봉 열전도율 k_R','kcal/(m·h·°C)'],['LR','기준봉 길이 L_R','mm'],['La','시편 a 두께 L_a','mm'],['Lb','시편 b 두께 L_b','mm'],['d','시편 지름','mm']];
const LIN_FIELDS=[['start','계측 개시','time',''],['end','계측 종료','time',''],['t11','고온측 t₁₁','number','°C'],['t12','저온측 t₁₂','number','°C']];
const LIN_DIFFS=[[0,1],[1,2],[2,3],[6,7],[7,8],[8,9]];
const LIN_W=1.163; // 1 kcal/(m·h·°C) in W/(m·K)
/* Temperatures from steady 1-D conduction with the literature k and an equal contact resistance on both specimens. */
function linSimulated(material,p){
 const k=LIN_MATERIALS[material][1],kR=N(p.kR)*1.163,LR=N(p.LR)/1000,La=N(p.La)/1000,Lb=N(p.Lb)/1000,R0=2e-5,hot=200,cold=25;
 const ref=LR/kR,sa=La/k+2*R0,sb=Lb/k+2*R0,flux=(hot-cold)/(7*ref+sa+sb);
 let t=hot;return [0,ref,ref,ref,sa,ref,sb,ref,ref,ref].map(R=>(t-=flux*R).toFixed(2));
}
const linRows=()=>Array.from({length:3},()=>Array(10).fill(''));
const linGroup=(material='brass',name=LIN_MATERIALS[material][0])=>({id:uid(),name,material,start:'',end:'',t11:'',t12:'',rows:linRows()});
/* A tab named after its metal already says the material; only custom-named groups need the selector. */
const linNamedByMetal=g=>g.name.replace(' (예시)','')===LIN_MATERIALS[g.material][0];
const linMaterialOf=name=>Object.keys(LIN_MATERIALS).find(k=>LIN_MATERIALS[k][0]===name);
const linTemp=v=>valid(v)&&v>=-50&&v<=500;

function linSafe(raw){
 if(!raw||raw.version!==1||typeof raw.name!=='string'||!raw.name.trim()||!Array.isArray(raw.groups)||!raw.groups.length||raw.groups.length>80)return null;
 const text=x=>typeof x==='string'&&x.length<100?x:typeof x==='number'&&valid(x)?String(x):'';
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)?x:uid();
 const p=LINEAR.create(raw.name.trim().slice(0,100));p.id=id(raw.id);p.updated=typeof raw.updated==='string'?raw.updated:p.updated;
 for(const [k] of LIN_SPEC)p.spec[k]=text(raw.spec?.[k]??LIN_DEFAULTS[k]);
 p.spec.temperaturePlaces=Number(raw.spec?.temperaturePlaces)===0?0:1;p.spec.significant=Number(raw.spec?.significant)===2?2:3;
 p.groups=raw.groups.map((g,i)=>{
  const o=linGroup(Object.hasOwn(LIN_MATERIALS,g?.material)?g.material:'brass',typeof g?.name==='string'?g.name.slice(0,60):'비교 '+i);o.id=id(g?.id);
  for(const [k] of LIN_FIELDS)o[k]=text(g?.[k]);
  if(Array.isArray(g?.rows)&&g.rows.length&&g.rows.length<=200)o.rows=g.rows.map(r=>Array.from({length:10},(_,j)=>text(r?.[j])));
  return o;
 });
 return p;
}
/* Column average over all trials; NaN while any trial in that column is empty or out of range. */
function linAverage(g){return Array.from({length:10},(_,j)=>{const v=g.rows.map(r=>N(r[j]));return v.every(linTemp)?v.reduce((a,b)=>a+b,0)/v.length:NaN})}
function linCalc(g,spec){
 const T=linAverage(g),kR=N(spec.kR),LR=N(spec.LR),La=N(spec.La),Lb=N(spec.Lb);
 const diffs=LIN_DIFFS.map(([a,b])=>T[a]-T[b]),dtR=diffs.reduce((a,b)=>a+b,0)/6,dta=T[3]-T[4],dtb=T[5]-T[6];
 const base={T,diffs,dtR,dta,dtb,kR,LR,La,Lb};
 const fail=(reason,condition)=>({...base,ok:false,reason,condition});
 if(![kR,LR,La,Lb].every(v=>valid(v)&&v>0)||La===Lb)return fail('장치 규격 확인 (양수, L_a ≠ L_b)');
 if(!T.every(valid))return fail('T₁~T₁₀ 입력 필요');
 if(!(dtR>0&&dta>0&&dtb>0))return fail('온도차 방향 확인',true);
 const kap=dtR/dta*La/LR*kR,kbp=dtR/dtb*Lb/LR*kR,den=Lb/kbp-La/kap;
 if(Math.abs(den)<1e-9)return fail('Δt_a = Δt_b 이면 k를 정할 수 없음',true);
 const k=(Lb-La)/den;
 return {...base,ok:true,kap,kbp,k,kSI:k*LIN_W};
}
const linNow=(g=activeGroup())=>linCalc(g,project.spec);
/* Trial-by-trial checks; the average alone can hide a single bad reading. */
function linIssues(g){
 const out=[],sel=(i,j)=>'[data-lrow="'+i+'"][data-lcol="'+j+'"]';
 for(const [k,l] of LIN_SPEC)if(!(N(project.spec[k])>0))out.push(['[data-lspec="'+k+'"]',l.replace('_','')+': 0보다 커야 함']);
 g.rows.forEach((row,i)=>{
  const T=row.map(N),at=(i+1)+'회';
  T.forEach((v,j)=>{if(row[j]!==''&&!linTemp(v))out.push([sel(i,j),at+' T'+(j+1)+': -50~500 °C를 벗어남'])});
  if(!T.every(linTemp))return;
  T.forEach((v,j)=>{if(j&&v>T[j-1])out.push([sel(i,j),at+' T'+(j+1)+': 앞 센서 T'+j+'보다 높음'])});
  const r=linNow({...g,rows:[row]});
  if(valid(r.dta)&&valid(r.dtb)&&(Math.abs(r.dta)<1||Math.abs(r.dtb)<1))out.push([sel(i,3),at+': 시편 온도차가 1 °C 미만']);
  if(!r.ok)out.push([null,at+': '+r.reason.replace(/_/g,'')]);
  else if(r.k<=0)out.push([sel(i,3),at+': 열전도율이 0 이하']);
 });
 return out;
}
/* L_a in a label shows as a subscript on screen; CSV and copied text keep the plain form. */
const linSub=s=>s.replace(/_([A-Za-z])/g,'<sub>$1</sub>');
/* Which block each sensor sits in; specimen a lies between T4 and T5, specimen b between T6 and T7. */
const LIN_POS=['기준편 A','기준편 A','기준편 A','기준편 A','기준편 B','기준편 B','기준편 C','기준편 C','기준편 C','기준편 C'];
const linT=x=>valid(x)?fmtTemp(x):'—';
const linRow=(label,cells)=>'<tr><td>'+label+'</td>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const linTable=(head,rows)=>'<table class="result-table"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';

function linData(){
 const g=activeGroup(),p=project.spec;
 E('workspace').innerHTML=header('실험 데이터',action('모의 데이터 불러오기','sample')+action('비우기','clear','quiet'))+groupTabs()+
 '<details class="spec"><summary>실험 조건 · 장치 규격</summary><div class="field-grid">'+LIN_SPEC.map(([k,l,u])=>field(linSub(l),k,p[k],u,'lspec')).join('')+'</div><p class="note">장치 규격은 2주차 실험 매뉴얼 기준입니다.</p><div class="field-grid"><label>온도 표시 <select data-display="temperaturePlaces">'+option('소수 첫째 자리',1,dp())+option('정수',0,dp())+'</select></label><label>계산 결과 <select data-display="significant">'+option('유효숫자 3자리',3,p.significant)+option('유효숫자 2자리',2,p.significant)+'</select></label></div></details>'+
 '<div class="flow-set">'+(linNamedByMetal(g)?'':'<label>시편 재질 <select id="lin-material">'+Object.entries(LIN_MATERIALS).map(([k,[n]])=>option(n,k,g.material)).join('')+'</select></label>')+LIN_FIELDS.map(([k,l,type,u])=>'<label class="field">'+l+' <input class="number" type="'+type+'"'+(type==='number'?' step="any"':'')+' data-lfield="'+k+'" value="'+val(g[k])+'"> <span class="unit">'+u+'</span></label>').join('')+'</div>'+
 '<div class="data-wrap"><table class="data-table linear-table"><thead><tr><th>회차</th>'+Array.from({length:10},(_,j)=>'<th>T<sub>'+(j+1)+'</sub> (°C)<span>'+LIN_POS[j]+'</span></th>').join('')+'</tr></thead><tbody>'+g.rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.map((v,j)=>'<td><input class="cell" type="number" step="any" data-lrow="'+i+'" data-lcol="'+j+'" value="'+val(v)+'" aria-label="'+(i+1)+'회 T'+(j+1)+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 '<p class="note">시편 a는 T₄와 T₅ 사이, 시편 b는 T₆와 T₇ 사이에 있습니다. T₁이 고온부, T₁₀이 저온부입니다.</p><div class="input-foot row-tools"><button class="quiet" data-action="add-row">+ 회차 추가</button><button class="quiet" data-action="pop-row" '+(g.rows.length<=1?'disabled':'')+'>− 회차 삭제</button></div>'+
 '<p class="note" id="lin-status"></p><div id="input-issues"></div>'+
 '<div class="input-foot"><span class="note">엑셀의 연속 셀을 복사해 측정표에 붙여넣을 수 있습니다.</span>'+action('결과 산출','page','primary','data-page="calc"')+'</div>';
 linUpdate();
}
function linUpdate(){
 const r=linNow();
 E('lin-status').innerHTML=r.ok?'':'<span class="'+(r.condition?'warning':'muted')+'">'+esc(r.reason)+'</span>';
 document.querySelectorAll('[data-lrow]').forEach(el=>el.setAttribute('aria-invalid',String(el.value!==''&&!linTemp(N(el.value)))));
 showIssues(linIssues(activeGroup()));
}
const LIN_COLS=[['dtR','기준봉 평균 온도차 Δt_R','°C'],['dta','시편 a 온도차 Δt_a','°C'],['dtb','시편 b 온도차 Δt_b','°C'],['kap','겉보기 열전도율 k_a′','kcal/(m·h·°C)'],['kbp','겉보기 열전도율 k_b′','kcal/(m·h·°C)'],['k','열전도율 k','kcal/(m·h·°C)'],['kSI','열전도율 k','W/(m·K)']];
/* Metals are listed from the highest literature value down. */
const LIN_ORDER=Object.keys(LIN_MATERIALS).sort((a,b)=>LIN_MATERIALS[b][1]-LIN_MATERIALS[a][1]);
const LIN_METRICS={k:'실험값 k',ref:'문헌값',ka:'겉보기 k_a′ (4 mm)',kb:'겉보기 k_b′ (2 mm)'};
let linMetric='k',linSim={},linUnit='kcal';
/* Screens default to the unit of the lab report; literature values are published in W/(m·K). */
const linUnitName=()=>linUnit==='kcal'?'kcal/(m·h·°C)':'W/(m·K)';
const linConv=w=>linUnit==='kcal'?w/LIN_W:w;
const linRef=w=>linUnit==='kcal'?sig(w/LIN_W):String(w);
const linUnitSelect=()=>'<label for="lin-unit">열전도율 단위</label><select id="lin-unit">'+option('kcal/(m·h·°C)','kcal',linUnit)+option('W/(m·K)','si',linUnit)+'</select>';
function linMetals(){
 /* mean over the groups of one metal, converted to W/(m·K) */
 const mean=(m,key)=>{const v=(page==='graph'?shownGroups():project.groups).filter(g=>g.material===m).map(g=>linNow(g)).filter(r=>r.ok).map(r=>r[key]*LIN_W);return v.length?v.reduce((a,b)=>a+b,0)/v.length:NaN};
 return LIN_ORDER.map(m=>({m,name:LIN_MATERIALS[m][0],ref:LIN_MATERIALS[m][1],k:mean(m,'k'),ka:mean(m,'kap'),kb:mean(m,'kbp')}));
}
function linRank(data,key){
 const list=data.filter(d=>valid(d[key]));
 if(list.length<2)return '<span class="muted">두 가지 이상의 금속을 측정하면 표시됩니다.</span>';
 const bad=list.filter(d=>d[key]<=0).map(d=>d.name);
 if(bad.length)return '<span class="warning">판정 불가</span> <span class="muted">('+bad.join(', ')+' 값이 음수)</span>';
 return list.sort((a,b)=>b[key]-a[key]).map(d=>d.name).join(' &gt; ');
}
/* Bars from a zero line, so negative results stay visible. Sized like drawChart for PNG/SVG export. */
function linBars(items,yLabel){
 const values=items.map(d=>d.value).filter(valid);
 if(!values.length){activePlot=null;return '<div class="empty">계산 가능한 데이터를 입력하면 그래프가 표시됩니다.</div>'}
 const min=Math.min(0,...values),max=Math.max(0,...values),span=max-min||1,T=40,B=270,L=60,R=640,Y=v=>T+(max-v)/span*(B-T),step=(R-L)/items.length;
 const text=(x,y,t,extra={})=>svgNode('text',{x,y,'text-anchor':'middle',...extra},t);
 let c=svgNode('rect',{x:0,y:0,width:660,height:330,fill:'#fff'});
 items.forEach((d,i)=>{
  const mid=L+step*(i+.5);
  if(valid(d.value))c+=svgNode('rect',{x:mid-32,y:Math.min(Y(d.value),Y(0)),width:64,height:Math.max(Math.abs(Y(d.value)-Y(0)),1),fill:d.value<0?'#A62C27':'#202124'});
  c+=text(mid,valid(d.value)?(d.value<0?Y(d.value)+16:Y(d.value)-7):Y(0)-7,valid(d.value)?sig(d.value):'—')+text(mid,312,d.name);
 });
 c+=svgNode('line',{x1:L,y1:Y(0),x2:R,y2:Y(0),stroke:'#202124','stroke-width':1})+text(L-8,Y(0)+4,'0',{'text-anchor':'end'})+text(16,155,yLabel,{transform:'rotate(-90 16 155)',class:'axis-title'});
 return activePlot='<svg xmlns="http://www.w3.org/2000/svg" class="plot-svg" viewBox="0 0 660 330" role="img" aria-label="'+esc(yLabel)+'">'+c+'</svg>';
}
function linGraphPage(){
 E('workspace').innerHTML=header('데이터 분석',action('PNG 저장','graph-png')+action('SVG 저장','graph-svg'))+'<div class="chart-controls"><label for="lin-metric">그래프</label><select id="lin-metric">'+Object.entries(LIN_METRICS).map(([k,t])=>option(t,k,linMetric)).join('')+'</select>'+linUnitSelect()+'</div>'+dataPicker()+'<div id="graph-content"></div>';
 linGraph();
}
function linGraph(){
 const data=linMetals(),keys=['ref','k','ka','kb'];
 E('graph-content').innerHTML='<figure class="lin-figure">'+linBars(data.map(d=>({name:d.name,value:linConv(d[linMetric])})),'k ('+linUnitName()+')')+'</figure>'+
 '<h2 class="lin-title">어느 금속이 열을 잘 전달하나</h2><dl class="lin-rank">'+keys.map(key=>'<div><dt>'+linSub(LIN_METRICS[key])+'</dt><dd>'+linRank(data,key)+'</dd></div>').join('')+'</dl>'+
 '<div class="data-wrap"><table class="data-table lin-compare"><thead><tr><th>열전도율<span>'+linUnitName()+'</span></th>'+data.map(d=>'<th>'+d.name+'</th>').join('')+'</tr></thead><tbody>'+
 keys.map(key=>'<tr><td>'+linSub(LIN_METRICS[key])+'</td>'+data.map(d=>'<td>'+(key==='ref'?linRef(d.ref):valid(d[key])?sig(linConv(d[key])):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 '<p class="notice">겉보기 값에는 접촉저항이 포함되어 있어 참고용입니다.</p>'+linSources();
}
/* One entry per trial plus the average, as on the manual's result sheet. */
function linTrials(g){
 const list=g.rows.map((row,i)=>({label:String(i+1),r:linNow({...g,rows:[row]})}));
 list.push({label:'평균',r:linNow(g)});
 return list;
}
const linNum=x=>valid(x)?String(Number(x.toFixed(2))):'—';
function linSheet(g){
 const trials=linTrials(g),p=project.spec;
 const th=(t,sub)=>'<th>'+linSub(t)+(sub?'<span>'+linSub(sub)+'</span>':'')+'</th>';
 const tr=(cells,c='')=>'<tr'+(c?' class="'+c+'"':'')+'>'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
 const temps=trials.map(({label,r})=>{
  const d=r.diffs.map(linNum);
  return tr([label,...r.T.map(linT)],label==='평균'?'mean':'')+tr(['Δt','',d[0],d[1],d[2],'','','',d[3],d[4],d[5]],'linear-sub');
 }).join('');
 const values=trials.map(({label,r})=>tr([label,linNum(r.dta),linNum(r.dtb),linNum(r.dtR),...[r.kap,r.kbp,r.k].map(w=>linUnit==='si'?w*LIN_W:w).map(v=>!r.ok?'—':v>0?sig(v):'<span class="warning">'+sig(v)+'</span>')],label==='평균'?'mean':'')).join('');
 const unit=linUnitName(),info=[
  ['시험편',LIN_MATERIALS[g.material][0]+' · 지름 '+esc(p.d)+' mm'],
  ['두께 a / b',esc(p.La)+' / '+esc(p.Lb)+' mm'],
  ['기준관','Cu · '+esc(p.LR)+' mm'],
  [linSub('k_R'),esc(p.kR)+' kcal/(m·h·°C)'],
  ['계측 시간',esc(g.start||'—')+' ~ '+esc(g.end||'—')],
  ['고온측 / 저온측',esc(g.t11||'—')+' / '+esc(g.t12||'—')+' °C']
 ];
 return '<dl class="lin-info">'+info.map(([t,v])=>'<div><dt>'+t+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
 '<div class="data-wrap"><table class="data-table linear-table"><thead><tr>'+th('회차')+Array.from({length:10},(_,j)=>th('T'+(j+1),'°C')).join('')+'</tr></thead><tbody>'+temps+'</tbody></table></div>'+
 '<div class="data-wrap lin-gap"><table class="data-table linear-diffs"><thead><tr>'+th('회차')+th('Δt_a','T₄−T₅, °C')+th('Δt_b','T₆−T₇, °C')+th('Δt_R','°C')+th('k_a′',unit)+th('k_b′',unit)+th('k',unit)+'</tr></thead><tbody>'+values+'</tbody></table></div>';
}
function linFormulas(g){
 const r=linNow(g);if(!r.ok)return ['계산 불가: '+r.reason];
 const n=sig,t=r.T.map(fmtTemp);
 return [
 'Δt_R = (Δt₁,₂ + Δt₂,₃ + Δt₃,₄ + Δt₇,₈ + Δt₈,₉ + Δt₉,₁₀)/6 ≈ ('+r.diffs.map(n).join(' + ')+')/6 ≈ '+n(r.dtR)+' °C',
 'Δt_a = T₄ − T₅ ≈ '+t[3]+' − '+t[4]+' ≈ '+n(r.dta)+' °C',
 'Δt_b = T₆ − T₇ ≈ '+t[5]+' − '+t[6]+' ≈ '+n(r.dtb)+' °C',
 'k_a′ = (Δt_R/Δt_a)(L_a/L_R)k_R ≈ ('+n(r.dtR)+'/'+n(r.dta)+') × ('+n(r.La)+'/'+n(r.LR)+') × '+n(r.kR)+' ≈ '+n(r.kap)+' kcal/(m·h·°C)',
 'k_b′ = (Δt_R/Δt_b)(L_b/L_R)k_R ≈ ('+n(r.dtR)+'/'+n(r.dtb)+') × ('+n(r.Lb)+'/'+n(r.LR)+') × '+n(r.kR)+' ≈ '+n(r.kbp)+' kcal/(m·h·°C)',
 'k = (L_b − L_a)/(L_b/k_b′ − L_a/k_a′) ≈ ('+n(r.Lb)+' − '+n(r.La)+')/('+n(r.Lb)+'/'+n(r.kbp)+' − '+n(r.La)+'/'+n(r.kap)+') ≈ '+n(r.k)+' kcal/(m·h·°C)',
 'k ≈ ('+n(r.k)+') × 1.163 ≈ '+n(r.kSI)+' W/(m·K)'
 ];
}
function linCalcPage(){
 const g=activeGroup();
 E('workspace').innerHTML=header('결과 산출',action('표 복사','copy-tables')+action('계산식 복사','copy-formulas')+action('결과표 CSV','results-csv'))+groupTabs()+issueNotice(linIssues(g))+
 '<div class="chart-controls">'+linUnitSelect()+'</div><h2 class="lin-title">실험 결과 테이블</h2><div class="section">'+linSheet(g)+'</div>'+
 
 '<h2 class="lin-title">계산 과정</h2><details class="formula-details"><summary><strong>'+esc(g.name)+' · 평균</strong></summary><div class="theory-body">'+linFormulas(g).map(l=>'<div class="formula-line">'+linSub(esc(l))+'</div>').join('')+'</div></details>'+
 '<p class="notice">표시값은 반올림한 값이며 내부 계산은 원정밀도를 유지합니다. 1 kcal/(m·h·°C) = 1.163 W/(m·K).</p>';
}
function linVerifyPage(){
 const g=activeGroup(),r=linNow(),ref=LIN_MATERIALS[g.material][1]/LIN_W,note='문헌값: '+LIN_MATERIALS[g.material][0]+(g.material==='sus'?' 304, 300 K (NIST)':', 온도 표기 없음 (HyperPhysics)');
 checkPage(r.ok?[
  ['겉보기 k_a′ (kcal/(m·h·°C))',sig(r.kap),sig(ref),relErr(r.kap,ref),"k_a′ = (Δt_R/Δt_a)(L_a/L_R)k_R. 접촉저항 포함. "+note],
  ['겉보기 k_b′ (kcal/(m·h·°C))',sig(r.kbp),sig(ref),relErr(r.kbp,ref),"k_b′ = (Δt_R/Δt_b)(L_b/L_R)k_R. 접촉저항 포함. "+note],
  ['최종 열전도율 k (kcal/(m·h·°C))',sig(r.k),sig(ref),relErr(r.k,ref),'두 시편의 접촉저항이 같다고 가정, 정상상태 1차원 전도. '+note]
 ]:[],linIssues(g));
}
function linExportPage(){E('workspace').innerHTML=header('내보내기')+groupTabs()+'<div class="export-list">'+[['원자료','전체 그룹의 측정값 · 원문 정밀도 유지','CSV 다운로드','raw-csv'],['계산 결과표','전체 그룹의 계산 결과 · 표시 기준 적용','CSV 다운로드','results-csv'],['계산 과정','선택 그룹의 계산식 및 대입 과정','텍스트 복사','copy-formulas'],['계산 과정','선택 그룹의 계산식 및 대입 과정','TXT 다운로드','formula-txt'],['그래프','데이터 분석 화면의 금속 비교 그래프','데이터 분석','page'],['프로젝트','프로젝트 전체 데이터 백업','JSON 백업','backup']].map(([t,n,b,a])=>'<div class="export-row"><div><strong>'+t+'</strong><p class="note">'+n+'</p></div>'+action(b,a,'',a==='page'?'data-page="graph"':'')+'</div>').join('')+'</div>'}
function linTheoryPage(){
 const frac=(n,d)=>'<span class="frac"><span>'+n+'</span><span>'+d+'</span></span>';
 const R='<sub>R</sub>',X='<sub>X</sub>',a='<sub>a</sub>',b='<sub>b</sub>';
 const list=[
 ['푸리에 법칙','q = −kA '+frac('dt','dL'),'q: 전열량, k: 열전도율, A: 단면적. 정상상태 1차원 전도에서는 q = kAΔt/L 입니다. 열전도율의 온도 의존성은 k = k₀(1 + at)로 근사합니다.'],
 ['비교법: 겉보기 열전도율','k′ = k'+R+' × '+frac('Δt'+R,'Δt'+X)+' × '+frac('L'+X,'L'+R),'기준봉(R)과 시편(X)에는 같은 열량이 흐르고 단면적이 같습니다. 그래서 열전도율을 아는 기준봉의 온도차와 비교하면 시편의 값을 구할 수 있습니다. 측정한 시편 온도차에는 접촉면의 온도 강하가 섞여 있으므로, 여기서 나온 값은 겉보기 열전도율 k′입니다.'],
 ['접촉저항','R′ = '+frac('L','k′A')+' = '+frac('L','kA')+' + 2R₀','시편 양면에는 접촉저항 R₀가 있습니다. 측정되는 겉보기 저항 R′은 시편 자체의 저항에 2R₀를 더한 값이라, k′은 실제 열전도율 k보다 작게 나옵니다.'],
 ['두께가 다른 두 시편으로 접촉저항 없애기','k = '+frac('L'+a+' − L'+b,frac('L'+a,'k′'+a)+' − '+frac('L'+b,'k′'+b)),'같은 재질이고 두께만 다른 시편 a(4 mm), b(2 mm)를 잽니다. 두 시편의 접촉저항이 같다고 보면 R′a − R′b를 계산할 때 2R₀가 사라져, 실제 열전도율 k를 구할 수 있습니다.']
 ];
 E('workspace').innerHTML=header('실험 이론')+'<div class="theory-list">'+list.map(([t,f,b])=>'<details class="formula-details"><summary><h2>'+t+'</h2><span class="formula-line">'+f+'</span></summary><div class="theory-body">'+esc(b)+'</div></details>').join('')+'</div>';
}
/* Steady 1-D conduction through the whole column for chosen end temperatures: three reference gaps,
   specimen a, one gap, specimen b, three gaps. Literature k, no contact resistance, no heat loss. */
function linModel(material){
 const p=project.spec,Th=N(linSim.Th),Tc=N(linSim.Tc),La=N(linSim.La),Lb=N(linSim.Lb),d=N(linSim.d),kR=N(p.kR)*LIN_W,LR=N(p.LR),k=LIN_MATERIALS[material][1];
 if(![Th,Tc].every(linTemp)||!(Th>Tc)||![La,Lb,d,kR,LR].every(v=>valid(v)&&v>0))return null;
 const flux=(Th-Tc)/(7*LR/1000/kR+(La+Lb)/1000/k),dtR=flux*LR/1000/kR,da=flux*La/1000/k,db=flux*Lb/1000/k;
 const drops=[0,dtR,dtR,dtR,da,dtR,db,dtR,dtR,dtR],gaps=[0,LR,LR,LR,La,LR,Lb,LR,LR,LR];
 let t=Th,x=0;const profile=drops.map((v,i)=>({x:x+=gaps[i],y:t-=v}));
 return {m:material,name:LIN_MATERIALS[material][0],ref:k,flux,q:flux*Math.PI*(d/1000)**2/4,dtR,da,db,profile,length:x,Th,La,Lb,kR,LR};
}
/* The selected tab's measured T1~T10 next to the model at the chosen temperatures. */
function linMeasured(g){
 const T=Array.from({length:10},(_,j)=>kMean(g.rows.map(r=>N(r[j])).filter(valid))),p=project.spec,kR=N(p.kR),LR=N(p.LR),La=N(p.La),Lb=N(p.Lb);
 const dtR=LIN_DIFFS.reduce((s,[a,b])=>s+T[a]-T[b],0)/6,dta=T[3]-T[4],dtb=T[5]-T[6];
 const kap=dtR/dta*La/LR*kR,kbp=dtR/dtb*Lb/LR*kR,k=(Lb-La)/(Lb/kbp-La/kap);
 return {T,dtR,dta,dtb,kSI:k*LIN_W,any:T.some(valid)};
}
function linCompare(){
 const g=activeGroup(),r=linMeasured(g),s=linModel(g.material);
 if(!s)return '<div class="empty">고온부가 저온부보다 높은 온도와, 0보다 큰 치수를 입력하세요.</div>';
 const measured=r.any,pred=s.profile;
 const series=[...(measured?[{label:'실험',color:'#202124',connect:true,points:pred.map((q,i)=>({x:q.x,y:r.T[i]})).filter(q=>valid(q.y))}]:[]),{label:'모델 ('+s.name+')',color:'#CF5C28',shape:'triangle',connect:true,points:pred}];
 const row=(name,exp,est)=>linRow(name,[measured?exp:'—',est]);
 return '<div class="plot-grid"><figure>'+drawChart({series,xLabel:'고온부터의 거리 (mm)',yLabel:'온도 (°C)',xForce:[0,Math.ceil(s.length/30)*30,30]})+'</figure><div class="plot-side">'+
 linTable(['항목','실험','모델'],[row('전열량 (W)','—',sig(s.q)),row('Δt<sub>R</sub> (°C)',linNum(r.dtR),sig(s.dtR)),row('Δt<sub>a</sub> (°C)',linNum(r.dta),sig(s.da)),row('Δt<sub>b</sub> (°C)',linNum(r.dtb),sig(s.db)),row('k ('+linUnitName()+')',valid(r.kSI)?sig(linConv(r.kSI)):'—',linRef(s.ref))])+'</div></div>'+
 '<div class="data-wrap"><table class="data-table linear-table"><thead><tr><th>°C</th>'+pred.map((_,i)=>'<th>T<sub>'+(i+1)+'</sub></th>').join('')+'</tr></thead><tbody>'+
 (measured?linRow('실험',r.T.map(v=>valid(v)?linT(v):'—')):'')+linRow('모델',pred.map(q=>q.y.toFixed(1)))+'</tbody></table></div>'+
 '<p class="notice">모델값은 설정한 고온부·저온부 온도에서 접촉저항과 열손실이 없다고 가정한 계산입니다. 실험값은 측정 당시 조건의 값입니다.</p>';
}
function linSimOutput(){
 E('lin-cmp-output').innerHTML=linCompare();
 const list=LIN_ORDER.map(linModel);
 if(!list[0]){E('lin-sim-output').innerHTML='<div class="empty">온도와 치수를 확인하세요.</div>';return}
 E('lin-sim-output').innerHTML='<figure class="lin-figure">'+linBars(list.map(d=>({name:d.name,value:d.q})),'전열량 (W)')+'<figcaption class="note">같은 온도 조건에서 막대가 높을수록 열이 잘 통하는 금속입니다.</figcaption></figure>'+
 '<div class="data-wrap"><table class="data-table lin-compare"><thead><tr><th>금속</th>'+list.map(d=>'<th>'+d.name+'</th>').join('')+'</tr></thead><tbody>'+
 [['문헌값 k<span class="note"> '+linUnitName()+'</span>',d=>linRef(d.ref)],['열유속<span class="note"> kW/m²</span>',d=>sig(d.flux/1000)],['전열량<span class="note"> W</span>',d=>sig(d.q)],['Δt<sub>R</sub><span class="note"> °C</span>',d=>sig(d.dtR)],['Δt<sub>a</sub><span class="note"> °C</span>',d=>sig(d.da)],['Δt<sub>b</sub><span class="note"> °C</span>',d=>sig(d.db)]].map(([t,f])=>'<tr><td>'+t+'</td>'+list.map(d=>'<td>'+f(d)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+linSources();
}
/* The 3D box is sim3d-linear.html; it stays loaded while the inputs change. */
function linSend3d(){
 const frame=E('lin-sim-frame');if(!frame)return;
 const g=activeGroup(),s=linModel(g.material);
 const v=s?{material:g.material,k:s.ref,dTR:s.dtR,startT:s.Th,la:s.La,lb:s.Lb,kr:s.kR,lr:s.LR,valid:true}:{material:g.material,k:LIN_MATERIALS[g.material][1],valid:false};
 frame.contentWindow.postMessage({lapLinear:v},'*');
}
addEventListener('message',e=>{const f=E('lin-sim-frame'),h=e.data?.lapLinearHeight;if(f&&e.source===f.contentWindow&&Number.isFinite(h)&&h>0)f.style.height=Math.ceil(h)+'px'});
/* The settings stay when switching metal tabs, so every specimen is compared under the same condition. */
function linSimPage(){
 const g=activeGroup(),T=linNow().T,p=project.spec;
 if(linSim.project!==project.id){const measured=valid(T[0])&&valid(T[9])&&T[0]>T[9],n=x=>String(Number(x.toFixed(1)));linSim={project:project.id,Th:measured?n(T[0]):'150',Tc:measured?n(T[9]):'40',La:String(p.La),Lb:String(p.Lb),d:String(p.d)}}
 E('workspace').innerHTML=header('시뮬레이터',action('처음 값으로','sim-reset'))+groupTabs()+'<iframe class="sim-frame" id="lin-sim-frame" src="sim3d-linear.html" title="선형 열전도 실험 장치 3D 모형"></iframe>'+
 '<div class="sim-fields">'+[['Th','고온부 온도 (T₁)','°C'],['Tc','저온부 온도 (T₁₀)','°C'],['La','시편 a 두께','mm'],['Lb','시편 b 두께','mm'],['d','시편 지름','mm']].map(([k,l,u])=>'<label>'+l+' <input class="number" type="number" step="any" data-lsim="'+k+'" value="'+val(linSim[k])+'"> <span class="unit">'+u+'</span></label>').join('')+'</div>'+
 '<div class="chart-controls">'+linUnitSelect()+'</div><h2 class="lin-title">'+esc(LIN_MATERIALS[g.material][0])+' · 설정 조건의 예측</h2><div id="lin-cmp-output"></div><h2 class="lin-title lin-gap">같은 조건에서 금속별 비교</h2><div id="lin-sim-output"></div>';
 E('lin-sim-frame').addEventListener('load',linSend3d);
 linSimOutput();
}
function linRawCSV(){
 const rows=[['그룹','재질','계측 개시','계측 종료','t11 (°C)','t12 (°C)','회차',...Array.from({length:10},(_,j)=>'T'+(j+1)+' (°C)')]];
 project.groups.forEach(g=>g.rows.forEach((r,i)=>rows.push([g.name,LIN_MATERIALS[g.material][0],g.start,g.end,g.t11,g.t12,i+1,...r])));
 exportFile(safeName(project.name)+'_raw.csv',csv(rows),'text/csv;charset=utf-8');
}
function linResultsCSV(){
 const rows=[['그룹','재질','회차','계측 개시','계측 종료','t11 (°C)','t12 (°C)',...Array.from({length:10},(_,j)=>'T'+(j+1)+' (°C)'),...LIN_DIFFS.map(([a,b])=>'Δt'+(a+1)+','+(b+1)+' (°C)'),...LIN_COLS.map(c=>c[1]+' ('+c[2]+')'),'상태']];
 project.groups.forEach(g=>linTrials(g).forEach(({label,r})=>rows.push([g.name,LIN_MATERIALS[g.material][0],label,g.start,g.end,g.t11,g.t12,...r.T.map(linNum),...r.diffs.map(linNum),...LIN_COLS.map(([k])=>['dtR','dta','dtb'].includes(k)?linNum(r[k]):r.ok?sig(r[k]):'—'),r.ok?'계산 가능':r.reason])));
 rows.push([],['문헌값 (W/(m·K))',...Object.values(LIN_MATERIALS).map(([n,v])=>n+' '+v)],...LIN_SOURCES.map(([m,t,u])=>['출처',m,t,u]));
 exportFile(safeName(project.name)+'_results.csv',csv(rows),'text/csv;charset=utf-8');
}
function linSample(){
 const groups=Object.keys(LIN_MATERIALS).map(m=>{const T=linSimulated(m,project.spec);return {...linGroup(m,'모의 '+LIN_MATERIALS[m][0]),start:'13:00',end:'14:40',t11:'200',t12:'25',rows:[T,T,T].map(r=>r.slice())}});
 addSimulated(groups,g=>g.rows.every(r=>r.every(v=>v==='')));
}
const LINEAR={
 name:'선형 열전도율 측정',category:'열전달',example:'예: 2주차 선형 열전도율',
 create:name=>({version:1,id:uid(),module:'linear',name,updated:new Date().toISOString(),spec:clone(LIN_DEFAULTS),groups:Object.keys(LIN_MATERIALS).map(m=>linGroup(m))}),
 safe:linSafe,update:linUpdate,
 formulaText:()=>project.name+' / '+activeGroup().name+'\n대입값과 결과는 표시용 반올림(≈)을 적용하며 내부 계산은 원정밀도를 유지합니다.\n\n'+linFormulas(activeGroup()).join('\n'),
 pages:{data:linData,calc:linCalcPage,graph:linGraphPage,verify:linVerifyPage,export:linExportPage,theory:linTheoryPage,sim:linSimPage},
 actions:{
  'create-group':()=>{const name=E('group-name').value.trim();if(!name)return;project.groups.push(linGroup(linMaterialOf(name)||'brass',name));groupIndex=project.groups.length-1;E('dialog').close();save();render()},
  sample:linSample,
  clear:()=>{if(!confirm('선택 그룹 측정값을 비울까요? 장치 규격은 유지합니다.'))return;const g=activeGroup();Object.assign(g,{start:'',end:'',t11:'',t12:'',rows:linRows(),name:g.name.replace(' (예시)','').replace(/^모의 /,'')});save();render()},
  'add-row':()=>{const g=activeGroup();if(g.rows.length>=200){notify('회차는 최대 200개까지 지원합니다.');return}g.rows.push(Array(10).fill(''));save();render();document.querySelector('[data-lrow="'+(g.rows.length-1)+'"][data-lcol="0"]').focus()},
  'pop-row':()=>{const g=activeGroup();if(g.rows.length>1&&confirm(g.rows.length+'회차를 삭제할까요?')){g.rows.pop();save();render()}},
  'sim-reset':()=>{linSim={};linSimPage()},
  'raw-csv':linRawCSV,'results-csv':linResultsCSV
 }
};
const linOpen=()=>project?.module==='linear';
document.addEventListener('change',e=>{
 if(!linOpen()||e.target.id!=='lin-unit')return;
 linUnit=e.target.value;
 if(page==='graph')linGraph();else if(page==='calc')linCalcPage();else linSimOutput();
});
document.addEventListener('input',e=>{
 const t=e.target;if(!linOpen())return;
 if(t.dataset.lspec!==undefined)project.spec[t.dataset.lspec]=t.value;
 else if(t.dataset.lfield!==undefined)activeGroup()[t.dataset.lfield]=t.value;
 else if(t.dataset.lrow!==undefined)activeGroup().rows[Number(t.dataset.lrow)][Number(t.dataset.lcol)]=t.value;
 else if(t.dataset.lsim!==undefined){linSim[t.dataset.lsim]=t.value;linSimOutput();linSend3d();return}
 else return;
 save();linUpdate();
});
document.addEventListener('change',e=>{
 const t=e.target;if(!linOpen())return;
 if(t.id==='lin-metric'){linMetric=t.value;linGraph()}
 if(t.id==='lin-material'){
  activeGroup().material=t.value;save();render();
 }
});
document.addEventListener('keydown',e=>{
 const t=e.target;if(e.key!=='Enter'||!t.matches('[data-lrow]'))return;
 e.preventDefault();e.stopImmediatePropagation();
 const next=document.querySelector('[data-lrow="'+(Number(t.dataset.lrow)+1)+'"][data-lcol="'+t.dataset.lcol+'"]');if(next)next.focus();else t.blur();
});
document.addEventListener('paste',e=>{
 const t=e.target;if(!linOpen()||!t.matches('[data-lrow]'))return;const text=e.clipboardData.getData('text/plain');if(!/[\t\n\r]/.test(text))return;
 e.preventDefault();const rows=text.trimEnd().split(/\r?\n/).map(r=>r.split('\t')),g=activeGroup(),r0=Number(t.dataset.lrow),c0=Number(t.dataset.lcol);
 if(rows.length+r0>200||rows.some(r=>r.length+c0>10||r.some(v=>v.trim()!==''&&!valid(N(v))))){notify('붙여넣기 범위 또는 숫자를 확인하세요.');return}
 while(g.rows.length<r0+rows.length)g.rows.push(Array(10).fill(''));rows.forEach((r,i)=>r.forEach((v,j)=>g.rows[r0+i][c0+j]=v.trim()));save();render();notify('측정값을 붙여넣었습니다.');
});

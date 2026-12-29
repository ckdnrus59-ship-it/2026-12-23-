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
const LIN_SAMPLES={
 brass:['15:03','16:43','201','22',[155,151,149,145,110,105,50,46,44,40]],
 al:['15:00','16:40','201','21',[152,147,145,139,89,83,61,56,52,48]],
 sus:['15:00','16:40','201','21',[160,157,156,153,105,100,42,40,38,36]],
 cu:['15:00','16:40','201','21',[152,146,144,139,106,100,59,54,51,47]]
};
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
/* L_a in a label shows as a subscript on screen; CSV and copied text keep the plain form. */
const linSub=s=>s.replace(/_([A-Za-z])/g,'<sub>$1</sub>');
const linT=x=>valid(x)?fmtTemp(x):'—';
const linRow=(label,cells)=>'<tr><td>'+label+'</td>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const linTable=(head,rows)=>'<table class="result-table"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';

function linData(){
 const g=activeGroup(),p=project.spec;
 E('workspace').innerHTML=header('실험 데이터',action('예시 데이터 불러오기','sample')+action('비우기','clear','quiet'))+groupTabs()+
 '<details class="spec"><summary>실험 조건 · 장치 규격</summary><div class="field-grid">'+LIN_SPEC.map(([k,l,u])=>field(linSub(l),k,p[k],u,'lspec')).join('')+'</div><p class="note">장치 규격은 2주차 실험 매뉴얼 기준입니다.</p><div class="field-grid"><label>온도 표시 <select data-display="temperaturePlaces">'+option('소수 첫째 자리',1,dp())+option('정수',0,dp())+'</select></label><label>계산 결과 <select data-display="significant">'+option('유효숫자 3자리',3,p.significant)+option('유효숫자 2자리',2,p.significant)+'</select></label></div></details>'+
 '<div class="flow-set">'+(linNamedByMetal(g)?'':'<label>시편 재질 <select id="lin-material">'+Object.entries(LIN_MATERIALS).map(([k,[n]])=>option(n,k,g.material)).join('')+'</select></label>')+LIN_FIELDS.map(([k,l,type,u])=>'<label class="field">'+l+' <input class="number" type="'+type+'"'+(type==='number'?' step="any"':'')+' data-lfield="'+k+'" value="'+val(g[k])+'"> <span class="unit">'+u+'</span></label>').join('')+'</div>'+
 '<div class="data-wrap"><table class="data-table linear-table"><thead><tr><th>회차</th>'+Array.from({length:10},(_,j)=>'<th>T<sub>'+(j+1)+'</sub> (°C)</th>').join('')+'<th class="row-del"></th></tr></thead><tbody>'+g.rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.map((v,j)=>'<td><input class="cell" type="number" step="any" data-lrow="'+i+'" data-lcol="'+j+'" value="'+val(v)+'" aria-label="'+(i+1)+'회 T'+(j+1)+'"></td>').join('')+rowDelete(i,g.rows.length)+'</tr>').join('')+'</tbody></table></div>'+
 '<div class="input-foot"><button class="quiet" data-action="add-row">+ 회차 추가</button><button class="quiet" data-action="pop-row" '+(g.rows.length<=1?'disabled':'')+'>− 마지막 회차 삭제</button></div>'+
 '<p class="note" id="lin-status"></p>'+
 '<div class="input-foot"><span class="note">엑셀의 연속 셀을 복사해 측정표에 붙여넣을 수 있습니다.</span>'+action('결과 산출','page','primary','data-page="calc"')+'</div>';
 linUpdate();
}
function linUpdate(){
 const r=linNow();
 E('lin-status').innerHTML=r.ok?'<span class="good">계산 가능</span>':'<span class="'+(r.condition?'warning':'muted')+'">'+esc(r.reason)+'</span>';
 document.querySelectorAll('[data-lrow]').forEach(el=>el.setAttribute('aria-invalid',String(el.value!==''&&!linTemp(N(el.value)))));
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
 const mean=(m,key)=>{const v=project.groups.filter(g=>g.material===m).map(g=>linNow(g)).filter(r=>r.ok).map(r=>r[key]*LIN_W);return v.length?v.reduce((a,b)=>a+b,0)/v.length:NaN};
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
 E('workspace').innerHTML=header('데이터 분석',action('PNG 저장','graph-png')+action('SVG 저장','graph-svg'))+'<div class="chart-controls"><label for="lin-metric">그래프</label><select id="lin-metric">'+Object.entries(LIN_METRICS).map(([k,t])=>option(t,k,linMetric)).join('')+'</select>'+linUnitSelect()+'</div><div id="graph-content"></div>';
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
 const values=trials.map(({label,r})=>tr([label,linNum(r.dta),linNum(r.dtb),linNum(r.dtR),...[r.kap,r.kbp,r.k].map(v=>r.ok?sig(v):'—')],label==='평균'?'mean':'')).join('');
 const unit='kcal/(m·h·°C)',info=[
  ['시험편',LIN_MATERIALS[g.material][0]+' · 지름 '+esc(p.d)+' mm'],
  ['두께 a / b',esc(p.La)+' / '+esc(p.Lb)+' mm'],
  ['기준관','Cu · '+esc(p.LR)+' mm'],
  [linSub('k_R'),esc(p.kR)+' '+unit],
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
 E('workspace').innerHTML=header('결과 산출',action('계산식 복사','copy-formulas')+action('결과표 CSV','results-csv'))+groupTabs()+
 '<h2 class="lin-title">실험 결과 테이블</h2><div class="section">'+linSheet(g)+'</div>'+
 
 '<h2 class="lin-title">계산 과정</h2><details class="formula-details"><summary><strong>'+esc(g.name)+' · 평균</strong></summary><div class="theory-body">'+linFormulas(g).map(l=>'<div class="formula-line">'+linSub(esc(l))+'</div>').join('')+'</div></details>'+
 '<p class="notice">표시값은 반올림한 값이며 내부 계산은 원정밀도를 유지합니다. 1 kcal/(m·h·°C) = 1.163 W/(m·K).</p>';
}
function linVerifyPage(){
 const g=activeGroup(),r=linNow(),entries=[];
 const add=(state,label,detail,question,items)=>entries.push({state,label,detail,question,items});
 if(!r.ok)add(false,'측정값 및 장치 규격',r.reason,'계산을 진행하려면 무엇을 다시 확인해야 할까요?',['모든 회차의 T₁~T₁₀이 기록되었는지 확인하세요.','센서 번호가 고온측에서 저온측 순서로 입력되었나요?','장치 규격의 단위(mm, kcal/(m·h·°C))를 확인하세요.']);
 else add(true,'측정값 및 장치 규격','계산에 필요한 입력 조건 충족');
 const T=r.T;
 if(T.every(valid)){
  const up=T.slice(1).map((v,i)=>v>T[i]?'T'+(i+1)+'<T'+(i+2):'').filter(Boolean);
  add(!up.length,'온도 감소 방향',up.length?'하류 온도가 더 높은 구간: '+up.join(', '):'T₁에서 T₁₀까지 온도가 증가하는 구간 없음',up.length?'정상상태에서 열이 거꾸로 흐를 수 있을까요?':null,['센서 번호와 기록 위치가 일치하는지 확인하세요.','정상상태에 도달한 뒤 읽은 값인가요?']);
 }
 if(valid(r.dta)&&valid(r.dtb)&&r.dtb>=r.dta)add(false,'시편 두께와 온도차','얇은 시편 b의 온도차 '+linT(r.dtb)+' °C ≥ 두꺼운 시편 a의 온도차 '+linT(r.dta)+' °C','같은 재질이라면 두꺼운 시편의 온도차가 더 커야 하지 않을까요?',['시편 a(두꺼움), b(얇음)의 설치 위치가 바뀌지 않았나요?','두 시편의 접촉 상태(체결, 표면, 서멀 그리스)가 같았나요?','T₄−T₅, T₆−T₇이 각 시편의 온도차가 맞는지 장치를 확인하세요.','두 시편을 같은 열유속에서 측정했나요?']);
 if(r.ok){
  if(r.k<0)add(false,'열전도율 부호','k = '+sig(r.k)+' kcal/(m·h·°C) (음수)','음의 열전도율은 물리적으로 무엇을 뜻할까요?',['접촉저항 R₀가 두 측정에서 같다는 가정이 성립했는지 검토하세요.','원자료의 Δt_a, Δt_b를 다시 확인하세요.']);
  else{const ref=LIN_MATERIALS[g.material][1],diff=(r.kSI-ref)/ref*100;add(null,'문헌값 비교',LIN_MATERIALS[g.material][0]+' 실험값 '+sig(r.k)+' / 문헌값 '+sig(ref/LIN_W)+' kcal/(m·h·°C) · 차이 '+(diff>=0?'+':'')+round(diff,1)+'%','이 차이를 어떤 조건으로 설명할 수 있을까요?',['온도 표시 분해능이 작은 온도차에 주는 영향을 계산해 보세요.','합금 조성에 따라 문헌값이 달라지지 않는지 확인하세요.','주위로의 열손실과 접촉저항을 검토하세요.'])}
 }
 const state=s=>s===true?['good','입력 정상']:s===false?['warning','확인 필요']:['muted','검토 대상'];
 E('workspace').innerHTML=header('결과 검증')+groupTabs()+'<div class="verification-list">'+entries.map(e=>'<div class="check-row"><span class="check-status '+state(e.state)[0]+'">'+state(e.state)[1]+'</span><div class="check-body"><strong>'+esc(e.label)+'</strong><p class="muted">'+esc(e.detail)+'</p>'+(e.question?'<details class="verify-hint"><summary>검토할 항목 보기</summary><div class="verify-prompt"><p class="verify-question">'+esc(e.question)+'</p><ul>'+e.items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></div></details>':'')+'</div></div>').join('')+'</div><p class="notice">검토 항목은 데이터 기반 규칙으로 제시되는 탐구 질문이며, 원인이나 결론을 자동으로 확정하지 않습니다.</p>';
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
/* Ideal drop across one specimen of each metal for the same heat flux as the reference rod: Δt = q″L/k.
   Literature k, no contact resistance and no heat loss. */
function linIdeal(){
 const p=project.spec,dtR=N(linSim.dtR),L=N(linSim.L),kR=N(p.kR),LR=N(p.LR),d=N(p.d);
 if(![dtR,L,kR,LR,d].every(v=>valid(v)&&v>0))return null;
 const flux=kR*LIN_W*dtR/(LR/1000);
 return {flux,q:flux*Math.PI*(d/1000)**2/4,L,list:LIN_ORDER.map(m=>({m,name:LIN_MATERIALS[m][0],ref:LIN_MATERIALS[m][1],value:flux*(L/1000)/LIN_MATERIALS[m][1]}))};
}
/* Selected group's measured T1~T10 against the profile the 3D model shows: literature k, no contact resistance,
   same T1 as measured. Sensor positions follow the rod and specimen lengths. */
function linCompare(){
 const g=activeGroup(),r=linNow(),p=project.spec,dtR=N(linSim.dtR),kR=N(p.kR),LR=N(p.LR),La=N(p.La),Lb=N(p.Lb),ref=LIN_MATERIALS[g.material][1];
 if(![dtR,kR,LR,La,Lb].every(v=>valid(v)&&v>0))return '<div class="empty">0보다 큰 기준봉 온도차를 입력하면 실험값과 비교합니다.</div>';
 if(!r.T.every(valid))return '<div class="empty">실험 데이터에 T₁~T₁₀을 입력하면 이론값과 바로 비교합니다.</div>';
 const flux=kR*LIN_W*dtR/(LR/1000),da=flux*(La/1000)/ref,db=flux*(Lb/1000)/ref;
 const drops=[0,dtR,dtR,dtR,da,dtR,db,dtR,dtR,dtR],gaps=[0,LR,LR,LR,La,LR,Lb,LR,LR,LR];
 let t=r.T[0],x=0;const pred=drops.map((d,i)=>({x:x+=gaps[i],y:t-=d}));
 const series=[{label:'실험',color:'#202124',connect:true,points:pred.map((q,i)=>({x:q.x,y:r.T[i]}))},{label:'이론',color:'#CF5C28',shape:'triangle',connect:true,points:pred}];
 const row=(name,exp,est)=>linRow(name,[exp,est]);
 return '<div class="plot-grid"><figure>'+drawChart({series,xLabel:'고온부터의 거리 (mm)',yLabel:'온도 (°C)',xForce:[0,Math.ceil(x/30)*30,30]})+'</figure><div class="plot-side">'+
 linTable(['항목','실험','이론'],[row('Δt<sub>a</sub> (°C)',linNum(r.dta),sig(da)),row('Δt<sub>b</sub> (°C)',linNum(r.dtb),sig(db)),row('k ('+linUnitName()+')',r.ok?sig(linConv(r.kSI)):'—',linRef(ref))])+'</div></div>'+
 '<div class="data-wrap"><table class="data-table linear-table"><thead><tr><th>°C</th>'+r.T.map((_,i)=>'<th>T<sub>'+(i+1)+'</sub></th>').join('')+'</tr></thead><tbody>'+
 linRow('실험',r.T.map(linT))+linRow('이론',pred.map(q=>q.y.toFixed(1)))+linRow('차이',pred.map((q,i)=>(d=>(d>0?'+':'')+d.toFixed(1))(Math.round((r.T[i]-q.y)*10)/10||0)))+'</tbody></table></div>'+
 '<p class="notice">이론값은 접촉저항과 열손실이 없다고 가정합니다. 차이 = 실험 − 이론.</p>';
}
function linSimOutput(){
 E('lin-cmp-output').innerHTML=linCompare();
 const s=linIdeal();
 if(!s){E('lin-sim-output').innerHTML='<div class="empty">0보다 큰 기준봉 온도차와 시편 두께를 입력하세요.</div>';return}
 const measured=(m,key)=>{const v=project.groups.filter(g=>g.material===m).map(g=>linNow(g)[key]).filter(valid);return v.length?linNum(v.reduce((a,b)=>a+b,0)/v.length):'—'};
 E('lin-sim-output').innerHTML='<p class="lin-flux">열유속 <strong>'+sig(s.flux/1000)+' kW/m²</strong> · 전열량 <strong>'+sig(s.q)+' W</strong></p>'+
 '<figure class="lin-figure">'+linBars(s.list,'이론 온도차 (°C)')+'<figcaption class="note">막대가 낮을수록 열이 잘 통하는 금속입니다.</figcaption></figure>'+
 '<div class="data-wrap"><table class="data-table lin-compare"><thead><tr><th>금속</th>'+s.list.map(d=>'<th>'+d.name+'</th>').join('')+'</tr></thead><tbody>'+
 [['문헌값 k<span class="note"> '+linUnitName()+'</span>',d=>linRef(d.ref)],['이론 온도차<span class="note"> °C</span>',d=>sig(d.value)],['측정 Δt<sub>a</sub> (4 mm)',d=>measured(d.m,'dta')],['측정 Δt<sub>b</sub> (2 mm)',d=>measured(d.m,'dtb')]].map(([t,f])=>'<tr><td>'+t+'</td>'+s.list.map(d=>'<td>'+f(d)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
 '<p class="notice">접촉저항과 열손실이 없다고 가정한 계산입니다. 측정값과의 차이는 이 가정을 검토하는 데 쓰세요.</p>'+linSources();
}
/* The 3D box is sim3d-linear.html; it stays loaded while the inputs change. */
function linSend3d(){
 const frame=E('lin-sim-frame');if(!frame)return;
 const g=activeGroup(),p=project.spec,T1=linNow().T[0];
 const v={material:g.material,k:LIN_MATERIALS[g.material][1],dTR:N(linSim.dtR),startT:valid(T1)?T1:150,la:N(p.La),lb:N(p.Lb),kr:N(p.kR)*LIN_W,lr:N(p.LR)};
 v.valid=[v.dTR,v.la,v.lb,v.kr,v.lr].every(x=>valid(x)&&x>0);
 frame.contentWindow.postMessage({lapLinear:v},'*');
}
addEventListener('message',e=>{const f=E('lin-sim-frame'),h=e.data?.lapLinearHeight;if(f&&e.source===f.contentWindow&&Number.isFinite(h)&&h>0)f.style.height=Math.ceil(h)+'px'});
function linSimPage(){
 const g=activeGroup(),r=linNow();
 if(linSim.group!==g.id)linSim={group:g.id,dtR:valid(r.dtR)?String(Number(r.dtR.toFixed(2))):'4',L:String(project.spec.La)};
 E('workspace').innerHTML=header('시뮬레이터',action('실험값으로 복원','sim-reset'))+groupTabs()+'<iframe class="sim-frame" id="lin-sim-frame" src="sim3d-linear.html" title="선형 열전도 실험 장치 3D 모형"></iframe>'+
 '<div class="chart-controls">'+linUnitSelect()+'</div><h2 class="lin-title">실험값과 이론값 비교</h2><div id="lin-cmp-output"></div><h2 class="lin-title lin-gap">금속별 비교 실험</h2><div class="sim-fields">'+[['dtR','기준봉 온도차','°C'],['L','시편 두께','mm']].map(([k,l,u])=>'<label>'+l+' <input class="number" type="number" step="any" data-lsim="'+k+'" value="'+val(linSim[k])+'"> <span class="unit">'+u+'</span></label>').join('')+'</div><div id="lin-sim-output"></div>';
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
 if(!confirm('황동·알루미늄·스테인리스·구리 4개 예시 데이터로 모든 그룹을 교체할까요?'))return;
 project.groups=Object.entries(LIN_SAMPLES).map(([m,[start,end,t11,t12,T]])=>({...linGroup(m,LIN_MATERIALS[m][0]+' (예시)'),start,end,t11,t12,rows:[T.map(String)]}));
 groupIndex=0;save();render();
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
  clear:()=>{if(!confirm('선택 그룹 측정값을 비울까요? 장치 규격은 유지합니다.'))return;const g=activeGroup();Object.assign(g,{start:'',end:'',t11:'',t12:'',rows:linRows(),name:g.name.replace(' (예시)','')});save();render()},
  'add-row':()=>{const g=activeGroup();if(g.rows.length>=200){notify('회차는 최대 200개까지 지원합니다.');return}g.rows.push(Array(10).fill(''));save();render();document.querySelector('[data-lrow="'+(g.rows.length-1)+'"][data-lcol="0"]').focus()},
  'del-row':b=>{const g=activeGroup(),i=Number(b.dataset.row);if(g.rows.length>1&&confirm((i+1)+'회차를 삭제할까요?')){g.rows.splice(i,1);save();render()}},
  'pop-row':()=>{const g=activeGroup();if(g.rows.length>1&&confirm(g.rows.length+'회차를 삭제할까요?')){g.rows.pop();save();render()}},
  'sim-reset':()=>{linSim={};linSimPage()},
  'raw-csv':linRawCSV,'results-csv':linResultsCSV
 }
};
const linOpen=()=>project?.module==='linear';
document.addEventListener('change',e=>{
 if(!linOpen()||e.target.id!=='lin-unit')return;
 linUnit=e.target.value;
 if(page==='graph')linGraph();else linSimOutput();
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

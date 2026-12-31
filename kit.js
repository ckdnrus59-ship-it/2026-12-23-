'use strict';
/* Shared screens for the experiments defined in weeks.js. Loaded before script.js; its helpers are only used at run time. */
const KIT_MODULES={},KIT_DEFS={};
let kitChart='',kitSim={};
const kN=x=>N(x);
const kNum=(x,d=4)=>valid(x)?x.toFixed(d):'—';
const kSig=x=>valid(x)?sig(x):'—';
const kExp=x=>valid(x)?x.toExponential(2):'—';
const kMean=a=>{const v=a.filter(valid);return v.length?v.reduce((s,x)=>s+x,0)/v.length:NaN};
function kLine(points){
 const p=points.filter(q=>valid(q[0])&&valid(q[1])),n=p.length;if(n<2)return null;
 const mx=kMean(p.map(q=>q[0])),my=kMean(p.map(q=>q[1])),sxx=p.reduce((s,q)=>s+(q[0]-mx)**2,0),sxy=p.reduce((s,q)=>s+(q[0]-mx)*(q[1]-my),0),syy=p.reduce((s,q)=>s+(q[1]-my)**2,0);
 if(!(sxx>0))return null;
 const slope=sxy/sxx;
 return {slope,icpt:my-slope*mx,n,r2:syy>0?sxy*sxy/(sxx*syy):1,min:Math.min(...p.map(q=>q[0])),max:Math.max(...p.map(q=>q[0]))};
}
/* Linear interpolation in [[x,y],...]; NaN outside the table. */
function kInterp(table,x){
 const p=table.filter(q=>valid(q[0])&&valid(q[1])).sort((a,b)=>a[0]-b[0]);
 for(let i=1;i<p.length;i++){const [a,b]=[p[i-1],p[i]];if(x>=a[0]&&x<=b[0])return b[0]===a[0]?a[1]:a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}
 return NaN;
}
const KIT_STYLE=[['#202124','circle'],['#CF5C28','triangle'],['#0057FF','circle'],['#297652','triangle'],['#7A3E9D','circle'],['#8A6D00','triangle']];
const kSeries=(i,label,points,extra={})=>({label,color:KIT_STYLE[i%6][0],shape:KIT_STYLE[i%6][1],points,...extra});
const kCurve=(i,label,points)=>({label,color:KIT_STYLE[i%6][0],noMarker:true,connect:true,dash:'none',points});
const kSheet=(head,rows)=>'<div class="data-wrap"><table class="data-table kit-table"><thead><tr>'+head.map(h=>'<th>'+esc(h[0])+(h[1]?'<span>'+esc(h[1])+'</span>':'')+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(String(c))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const kSheets=list=>list.map(s=>'<h2 class="lin-title">'+esc(s.title)+'</h2><div class="section">'+kSheet(s.head,s.rows)+'</div>').join('');

/* Input problems are [selector, message]. Raw values are never changed; the cell is marked and the reason listed. */
const issueList=list=>list.length?'<ul class="issues">'+list.map(q=>'<li>'+esc(q[1])+'</li>').join('')+'</ul>':'';
function markMissing(){
 let n=0;
 for(const box of document.querySelectorAll('#workspace .data-wrap, #workspace .flow-set')){
  const inputs=[...box.querySelectorAll('input[type=number]:not([data-ktable=others]):not([data-lfield])')],some=inputs.some(el=>el.value!=='');
  for(const el of inputs){const miss=some&&el.value===''&&!el.validity.badInput;el.classList.toggle('missing',miss);if(miss)n++}
 }
 return n;
}
function showIssues(list){
 const missing=markMissing();
 for(const [sel] of list)if(sel)document.querySelector(sel)?.setAttribute('aria-invalid','true');
 if(E('input-issues'))E('input-issues').innerHTML=(missing?'<p class="missing-note">비어 있는 칸 '+missing+'개 (점선 표시)</p>':'')+issueList(list);
}
const issueNotice=list=>list.length?'<p class="issue-notice">입력값 확인이 필요한 항목 '+list.length+'건</p>':'';
const issueDetail=list=>list.slice(0,6).map(q=>q[1]).join(' / ')+(list.length>6?' 외 '+(list.length-6)+'건':'');
/* Times must increase down the table. */
function timeIssues(rows,sel,label){
 const out=[],seen=new Map();let last=-Infinity;
 rows.forEach((r,i)=>{const t=N(r[0]);if(!valid(t))return;
  if(t<0)out.push([sel(i),label+' '+(i+1)+'행: 시간이 음수']);
  else if(seen.has(t))out.push([sel(i),label+' '+(i+1)+'행: '+seen.get(t)+'행과 시간이 같음']);
  else if(t<last)out.push([sel(i),label+' '+(i+1)+'행: 시간 순서가 거꾸로임']);
  seen.set(t,i+1);last=Math.max(last,t)});
 return out;
}
const kCell=(key,i,j)=>'[data-ktable="'+key+'"][data-krow="'+i+'"][data-kcol="'+j+'"]';
const kField=k=>'[data-kfield="'+k+'"]';
const kSpec=k=>'[data-kspec="'+k+'"]';
const kitIssues=(g=activeGroup())=>kitDef().issues?kitDef().issues(g,project.spec,kitCalc(g)):[];

const kitDef=()=>KIT_DEFS[project?.module];
const kitCols=(t,g)=>typeof t.cols==='function'?t.cols(g):t.cols;
const kitRows=t=>t.rows.map(r=>r.slice());
function kitGroup(def,name,f={},t={}){
 return {id:uid(),name,f:Object.fromEntries(def.fields.map(([k,,,d])=>[k,String(f[k]??d)])),t:Object.fromEntries(def.tables.map(tb=>[tb.key,(t[tb.key]||tb.rows).map(r=>r.map(String))]))};
}
function kitCreate(def,name){
 return {version:1,id:uid(),module:def.id,name,updated:new Date().toISOString(),spec:{...Object.fromEntries(def.spec.map(([k,,,d])=>[k,String(d)])),significant:3},groups:def.groups.map(g=>kitGroup(def,g.name,g.f,g.t))};
}
function kitSafe(raw){
 const def=KIT_DEFS[raw?.module];
 if(!def||raw.version!==1||typeof raw.name!=='string'||!raw.name.trim()||!Array.isArray(raw.groups)||!raw.groups.length||raw.groups.length>80)return null;
 const text=x=>typeof x==='string'?x.slice(0,100):typeof x==='number'&&valid(x)?String(x):'';
 const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)?x:uid();
 const p=kitCreate(def,raw.name.trim().slice(0,100));p.id=id(raw.id);p.updated=typeof raw.updated==='string'?raw.updated:p.updated;
 for(const [k] of def.spec)if(raw.spec?.[k]!==undefined)p.spec[k]=text(raw.spec[k]);
 p.spec.significant=Number(raw.spec?.significant)===2?2:3;
 p.groups=raw.groups.map((g,i)=>{
  const o=kitGroup(def,typeof g?.name==='string'?g.name.slice(0,60):'비교 '+i);o.id=id(g?.id);
  for(const [k] of def.fields)if(g?.f?.[k]!==undefined)o.f[k]=text(g.f[k]);
  for(const tb of def.tables){const rows=g?.t?.[tb.key];if(Array.isArray(rows)&&rows.length&&rows.length<=200&&rows.every(r=>Array.isArray(r)&&r.length<=20))o.t[tb.key]=rows.map(r=>r.map(text))}
  return o;
 });
 return p;
}
const kitCalc=(g=activeGroup())=>kitDef().calc(g,project.spec);
const kitSection=g=>g.name;

/* ── 실험 데이터 ── */
function kitSelect(tb,options,value,i,j,label){
 const list=value&&!options.includes(value)?[...options,value]:options;
 return '<td><select class="cell kit-select" data-ktable="'+tb.key+'" data-krow="'+i+'" data-kcol="'+j+'" aria-label="'+esc(label)+' '+(i+1)+'행">'+['',...list].map(o=>'<option value="'+esc(o)+'"'+(o===value?' selected':'')+'>'+esc(o||'선택')+'</option>').join('')+'</select></td>';
}
function kitTable(tb,g){
 const cols=kitCols(tb,g),rows=g.t[tb.key];
 const head=cols.map(([l,u],j)=>'<th id="kh-'+tb.key+'-'+j+'">'+esc(l)+(u?'<span>'+esc(u)+'</span>':'')+'</th>').join('');
 const body=rows.map((r,i)=>'<tr>'+cols.map(([l,,type],j)=>type==='fixed'?'<td>'+esc(r[j]??'')+'</td>':Array.isArray(type)?kitSelect(tb,type,r[j]??'',i,j,l):'<td><input class="cell'+(type==='text'?' kit-text':'')+'" '+(type==='text'?'type="text"':'type="number" step="any"')+' data-ktable="'+tb.key+'" data-krow="'+i+'" data-kcol="'+j+'" value="'+esc(r[j]??'')+'" aria-label="'+esc(l)+' '+(i+1)+'행"></td>').join('')+'</tr>').join('');
 return '<h2 class="lin-title">'+esc(tb.title)+'</h2><div class="data-wrap"><table class="data-table kit-table"><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
 (tb.add===false?'<div class="section"></div>':'<div class="input-foot row-tools section"><button class="quiet" data-action="add-row" data-ktable="'+tb.key+'">+ 행 추가</button><button class="quiet" data-action="pop-row" data-ktable="'+tb.key+'" '+(rows.length<=1?'disabled':'')+'>− 행 삭제</button></div>');
}
function kitData(){
 const def=kitDef(),g=activeGroup(),p=project.spec;
 E('workspace').innerHTML=header('실험 데이터',action('모의 데이터 불러오기','sample')+action('비우기','clear','quiet'))+
 '<details class="spec"><summary>실험 조건 · 상수</summary><div class="field-grid">'+def.spec.map(([k,l,u])=>field(l,k,p[k],u,'kspec')).join('')+'</div><div class="field-grid"><label>결과 표시 <select data-display="significant">'+option('유효숫자 3자리',3,p.significant)+option('유효숫자 2자리',2,p.significant)+'</select></label></div></details>'+
 groupTabs()+'<div class="section-heading"><h2>'+esc(g.name)+'</h2>'+'</div>'+
 (def.fields.length?'<div class="flow-set">'+def.fields.map(([k,l,u])=>field(l,k,g.f[k],u,'kfield')).join('')+'</div>':'')+
 def.tables.filter(tb=>!tb.ref).map(tb=>kitTable(tb,g)).join('')+
 '<div id="input-issues"></div><div class="input-foot"><span class="note" id="kit-status"></span>'+action('결과 산출','page','primary','data-page="calc"')+'</div>';
 kitUpdate();
}
function kitUpdate(){
 const def=kitDef(),g=activeGroup();
 E('kit-status').textContent=def.status(g,kitCalc());
 for(const tb of def.tables)if(typeof tb.cols==='function')tb.cols(g).forEach(([l],j)=>{const th=E('kh-'+tb.key+'-'+j);if(th)th.firstChild.textContent=l});
 document.querySelectorAll('input[data-ktable][type="number"]').forEach(el=>el.setAttribute('aria-invalid',String(el.validity.badInput)));
 document.querySelectorAll('[data-kfield],[data-kspec]').forEach(el=>el.setAttribute('aria-invalid','false'));
 showIssues(kitIssues(g));
}

/* ── 결과 산출 ── */
const kitSummary=()=>{const def=kitDef();return def.summary?def.summary(project.groups.map(g=>({g,r:kitCalc(g)})),project.spec):[]};
const kitResultSheets=()=>kSheets(kitDef().results(activeGroup(),kitCalc(),project.spec))+kSheets(kitSummary());
function kitFormulas(g){return kitDef().formulas(g,kitCalc(g),project.spec)}
const kitSub=s=>s.replace(/_\{([^}]+)\}/g,'<sub>$1</sub>');
function kitCalcPage(){
 const def=kitDef(),g=activeGroup();
 E('workspace').innerHTML=header('결과 산출',action('표 복사','copy-tables')+action('계산식 복사','copy-formulas')+action('결과표 CSV','results-csv'))+groupTabs()+issueNotice(kitIssues(g))+def.tables.filter(tb=>tb.ref).map(tb=>kitTable(tb,g)).join('')+'<div id="kit-results">'+kitResultSheets()+'</div>'+
 '<h2 class="lin-title">계산 과정</h2><details class="formula-details"><summary><strong>'+esc(g.name)+'</strong></summary><div class="theory-body">'+kitFormulas(g).map(t=>'<div class="formula-line">'+kitSub(esc(t))+'</div>').join('')+'</div></details>';
}

/* ── 데이터 분석 ── */
const hiddenData=new Set();
const shownGroups=()=>{const v=project.groups.filter(g=>!hiddenData.has(g.id));return v.length?v:project.groups};
const dataPicker=()=>project.groups.length<2?'':'<div class="data-pick"><span>비교할 데이터</span>'+project.groups.map(g=>'<label><input type="checkbox" data-pick="'+esc(g.id)+'"'+(shownGroups().includes(g)?' checked':'')+'> '+esc(g.name)+(g.temp&&!g.name.includes(g.temp+' ℃')?' ('+esc(g.temp)+' ℃)':'')+'</label>').join('')+'</div>';
function kitGraphPage(){
 const def=kitDef();if(!def.charts.some(c=>c[0]===kitChart))kitChart=def.charts[0][0];
 E('workspace').innerHTML=header('데이터 분석',action('PNG 저장','graph-png')+action('SVG 저장','graph-svg'))+(def.fields.length||def.tables.length?groupTabs():'')+'<div class="chart-controls"><label for="kit-chart">그래프</label><select id="kit-chart">'+def.charts.map(([k,t])=>option(t,k,kitChart)).join('')+'</select></div>'+dataPicker()+'<div id="graph-content"></div>';
 kitGraph();
}
function kitGraph(){
 const def=kitDef(),out=def.chart(kitChart,shownGroups().map(g=>({g,r:kitCalc(g)})),project.spec,{g:activeGroup(),r:kitCalc()});
 E('graph-content').innerHTML='<figure class="lin-figure">'+out.svg+(out.note?'<figcaption class="note">'+esc(out.note)+'</figcaption>':'')+'</figure>'+kSheets(kitSummary())+kitSources();
}
const kitSources=()=>{const s=kitDef().sources;return s?'<p class="lin-sources note">출처: '+s.map(([l,u])=>u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(l)+'</a>':esc(l)).join(' · ')+'</p>':''};

/* ── 결과 검증 · 내보내기 · 이론 ── */
const relErr=(x,ref)=>valid(x)&&valid(ref)&&ref!==0?(x-ref)/Math.abs(ref)*100:NaN;
const checkSub=s=>esc(s).replace(/_([A-Za-z]+(?:,lm)?\d?)/g,'<sub>$1</sub>');
/* rows: [item, experiment, reference, relative error (%), formula and condition] */
function checkPage(rows,issues,tabs=true){
 E('workspace').innerHTML=header('결과 검증',action('표 복사','copy-tables'))+(tabs?groupTabs():'')+issueList(issues)+
 '<div class="data-wrap"><table class="data-table check-table"><thead><tr><th>항목</th><th>실험값</th><th>이론·문헌값</th><th>상대오차<span>%</span></th></tr></thead><tbody>'+
 (rows.length?rows.map(([name,x,ref,err,how])=>'<tr><td>'+checkSub(name)+'</td><td>'+esc(String(x))+'</td><td>'+esc(String(ref))+'</td><td>'+(valid(err)?(err>0?'+':'')+err.toFixed(1):'—')+'</td></tr>').join(''):'<tr><td colspan="4">실험값을 입력하면 비교 결과가 표시됩니다.</td></tr>')+'</tbody></table></div>'+checkNotes(rows);
}
/* formulas and conditions stay folded, like the calculation steps; rows sharing one are listed together */
function checkNotes(rows){
 if(!rows.length)return '';
 const notes=new Map();
 for(const [name,,,,how] of rows)notes.set(how,[...(notes.get(how)||[]),name.replace(/ \([^()]*(\([^()]*\))?[^()]*\)$/,'')]);
 return '<h2 class="lin-title">계산식 · 적용 조건</h2><details class="formula-details"><summary><strong>'+esc(activeGroup().name)+'</strong></summary><div class="theory-body">'+[...notes].map(([how,names])=>'<p class="check-note"><strong>'+checkSub(names.join(', '))+'</strong><br>'+checkSub(how)+'</p>').join('')+'</div></details>';
}
function kitVerifyPage(){
 const def=kitDef(),g=activeGroup();
 checkPage(def.compare(g,kitCalc(),project.spec),kitIssues(g),def.fields.length+def.tables.length>0);
}
function kitExportPage(){E('workspace').innerHTML=header('내보내기')+'<div class="export-list">'+[['원자료','전체 조건의 입력값','CSV 다운로드','raw-csv'],['계산 결과표','결과표 전체','CSV 다운로드','results-csv'],['계산 과정','선택 조건의 계산식 및 대입 과정','텍스트 복사','copy-formulas'],['계산 과정','선택 조건의 계산식 및 대입 과정','TXT 다운로드','formula-txt'],['그래프','데이터 분석 그래프','데이터 분석','page'],['프로젝트','프로젝트 전체 데이터 백업','JSON 백업','backup']].map(([t,n,b,a])=>'<div class="export-row"><div><strong>'+t+'</strong><p class="note">'+n+'</p></div>'+action(b,a,'',a==='page'?'data-page="graph"':'')+'</div>').join('')+'</div>'}
function kitTheoryPage(){E('workspace').innerHTML=header('실험 이론')+'<div class="theory-list">'+kitDef().theory.map(([t,f,b])=>'<details class="formula-details"><summary><h2>'+esc(t)+'</h2><span class="formula-line">'+f+'</span></summary><div class="theory-body">'+esc(b)+'</div></details>').join('')+'</div>'+kitSources()}

/* ── 시뮬레이터 (3D 구동 모델 자리는 비워 둔다) ── */
/* A module may give a second set of inputs for the other half of its 3D model. */
const kitSimDef=()=>{const d=kitDef();return kitSim.mode==='liquid'&&d.simLiquid?d.simLiquid:d.sim};
function kitSimFields(){
 const sim=kitSimDef(),shown=kitValues();
 return '<h2 class="lin-title">'+esc(sim.title)+'</h2><div class="flow-set">'+sim.fields.map(([k,l,u])=>'<label class="field">'+esc(l)+' <input class="number" type="number" step="any" data-ksim="'+k+'" value="'+esc(shown[k])+'"> <span class="unit">'+esc(u)+'</span></label>').join('')+'</div>';
}
function kitSimPage(){
 const def=kitDef(),g=activeGroup();
 if(kitSim.group!==g.id)kitSim={group:g.id,edit:{}};
 E('workspace').innerHTML=header('시뮬레이터',action('처음 값으로','sim-reset'))+groupTabs()+(def.model3d?'<iframe class="sim-frame" id="kit-sim-frame" src="'+def.model3d.src+'" title="'+def.name+' 3D 모형"></iframe>':'<div class="sim-placeholder" id="sim-slot"><strong>3D 구동 모델 자리</strong><span class="note">모델 코드를 받으면 이 칸에 연결합니다.</span></div>')+
 '<div id="kit-sim-fields">'+kitSimFields()+'</div><div id="kit-sim-output"></div>';
 E('kit-sim-frame')?.addEventListener('load',kitSend3d);
 kitSimOutput();
}
/* Simulator settings: what the user typed, otherwise the default taken from the experiment data. */
function kitValues(){
 const def=kitDef(),g=activeGroup(),r=kitCalc();
 return Object.fromEntries(kitSimDef().fields.map(([k,,,d])=>{if(Object.hasOwn(kitSim.edit||{},k))return [k,kitSim.edit[k]];const x=typeof d==='function'?d(g,project.spec,r):d;return [k,valid(x)?String(Number(x.toPrecision(5))):String(x)]}));
}
addEventListener('message',e=>{
 const f=E('kit-sim-frame'),mode=e.data?.lapDiffMode;if(!f||e.source!==f.contentWindow||!mode)return;
 kitSim.mode=mode;if(valid(e.data.conc))(kitSim.edit??={}).C=String(e.data.conc);
 E('kit-sim-fields').innerHTML=kitSimFields();kitSimOutput();
});
const kitNumbers=()=>Object.fromEntries(Object.entries(kitValues()).map(([k,x])=>[k,N(x)]));
function kitSend3d(){
 const def=kitDef(),frame=E('kit-sim-frame');if(!frame||!def?.model3d)return;
 const v=kitNumbers();
 frame.contentWindow.postMessage(def.model3d.message(v,project.spec,activeGroup(),kitCalc()),'*');
}
addEventListener('message',e=>{const f=E('kit-sim-frame'),h=e.data?.lapKitHeight;if(f&&e.source===f.contentWindow&&Number.isFinite(h)&&h>0)f.style.height=Math.ceil(h)+'px'});
/* Experiment beside prediction, from the values as typed: shown even when a reading looks wrong. */
function kitCompare(sim,v,g){
 const rows=(sim.cmp?.(v,g,kitCalc(),project.spec)||[]).filter(([,x])=>x!=='—');
 return rows.length?'<h2 class="lin-title lin-gap">실험값과 예측값 비교</h2>'+linTable(['항목','실험','예측'],rows.map(([l,x,y])=>linRow(esc(l),[esc(String(x)),esc(String(y))]))):'';
}
function kitSimOutput(){
 const def=kitDef(),g=activeGroup(),v=kitNumbers();
 kitSend3d();
 const sim=kitSimDef(),out=Object.values(v).every(valid)?sim.run(v,g,kitCalc(),project.spec):null;
 if(!out){activePlot=null;E('kit-sim-output').innerHTML='<div class="empty">'+esc(sim.empty||'입력값과 실험 데이터를 확인하세요.')+'</div>'+kitCompare(sim,v,g);return}
 E('kit-sim-output').innerHTML='<div class="plot-grid"><figure>'+out.svg+'</figure><div class="plot-side"><h2>예측</h2>'+linTable(['항목','값'],out.rows.map(([l,x])=>linRow(esc(l),[esc(String(x))])))+'</div></div>'+kitCompare(sim,v,g)+'<p class="notice">'+esc(sim.note)+'</p>';
}

/* ── 내보내기 파일 · 편집 ── */
function kitRawCSV(){
 const def=kitDef(),rows=[...def.spec.map(([k,l,u])=>[l+(u?' ('+u+')':''),project.spec[k]])];
 project.groups.forEach(g=>{rows.push([],[kitSection(g)]);def.fields.forEach(([k,l,u])=>rows.push([l+(u?' ('+u+')':''),g.f[k]]));def.tables.forEach(tb=>{rows.push([tb.title],kitCols(tb,g).map(([l,u])=>l+(u?' ('+u+')':'')),...g.t[tb.key])})});
 exportFile(safeName(project.name)+'_raw.csv',csv(rows),'text/csv;charset=utf-8');
}
function kitResultsCSV(){
 const def=kitDef(),rows=[],add=s=>rows.push([s.title],s.head.map(([t,u])=>t+(u?' ('+u+')':'')),...s.rows,[]);
 project.groups.forEach(g=>{rows.push([kitSection(g)]);def.results(g,kitCalc(g),project.spec).forEach(add)});kitSummary().forEach(add);
 exportFile(safeName(project.name)+'_results.csv',csv(rows),'text/csv;charset=utf-8');
}
/* Simulated data is added beside the student's tabs; only untouched tabs are replaced. */
function addSimulated(groups,blank){
 const kept=project.groups.filter(g=>!g.name.startsWith('모의')&&!blank(g));
 project.groups=[...kept,...groups];groupIndex=kept.length;save();render();
 notify('모의 데이터를 불러왔습니다. 실제 측정값이 아닙니다.');
}
function kitSample(){
 const def=kitDef(),empty=kitGroup(def,'');
 const blank=g=>def.fields.every(([k])=>g.f[k]===empty.f[k]||def.groups.some(d=>String(d.f?.[k]??'')===g.f[k]))&&def.tables.every(tb=>tb.ref||JSON.stringify(g.t[tb.key])===JSON.stringify(empty.t[tb.key]));
 addSimulated(def.simulate(project.spec).map(o=>kitGroup(def,o.name,o.f,o.t)),blank);
}
function kitModule(def){
 KIT_DEFS[def.id]=def;
 KIT_MODULES[def.id]={
  name:def.name,category:def.category,example:def.example,create:name=>kitCreate(def,name),safe:kitSafe,update:kitUpdate,
  formulaText:()=>project.name+' / '+activeGroup().name+'\n\n'+kitFormulas(activeGroup()).map(s=>s.replace(/_\{([^}]+)\}/g,'_$1')).join('\n'),
  pages:{data:kitData,calc:kitCalcPage,graph:kitGraphPage,verify:kitVerifyPage,export:kitExportPage,theory:kitTheoryPage,sim:kitSimPage},
  actions:{
   'create-group':()=>{const name=E('group-name').value.trim();if(!name)return;project.groups.push(kitGroup(def,name));groupIndex=project.groups.length-1;E('dialog').close();save();render()},
   sample:kitSample,
   clear:()=>{if(!confirm('선택 조건의 측정값을 비울까요?'))return;const g=activeGroup(),name=g.name.replace(' (예시)','').replace(/^모의 데이터/,'').replace(/^모의 /,'').trim(),preset=def.groups.find(d=>d.name===name),o=kitGroup(def,name&&!name.startsWith('(')?name:'데이터 '+(groupIndex+1),preset?.f);g.name=o.name;g.f=o.f;g.t=o.t;save();render()},
   'add-row':b=>{const k=b.dataset.ktable,g=activeGroup(),rows=g.t[k];if(rows.length>=200){notify('행은 최대 200개까지 지원합니다.');return}rows.push(rows[0].map(()=>''));save();render()},
   'pop-row':b=>{const rows=activeGroup().t[b.dataset.ktable];if(rows.length>1&&confirm(rows.length+'번째 행을 삭제할까요?')){rows.pop();save();render()}},
   'sim-reset':()=>{kitSim={};kitSimPage()},
   'raw-csv':kitRawCSV,'results-csv':kitResultsCSV
  }
 };
}
document.addEventListener('input',e=>{
 const t=e.target;if(!kitDef())return;
 if(t.dataset.ksim!==undefined){(kitSim.edit??={})[t.dataset.ksim]=t.value;kitSimOutput();return}
 if(t.dataset.kspec!==undefined)project.spec[t.dataset.kspec]=t.value;
 else if(t.dataset.kfield!==undefined)activeGroup().f[t.dataset.kfield]=t.value;
 else if(t.dataset.krow!==undefined)activeGroup().t[t.dataset.ktable][Number(t.dataset.krow)][Number(t.dataset.kcol)]=t.value;
 else return;
 save();
 if(page==='data')kitUpdate();else if(E('kit-results'))E('kit-results').innerHTML=kitResultSheets();
});
document.addEventListener('change',e=>{if(kitDef()&&e.target.id==='kit-chart'){kitChart=e.target.value;kitGraph()}});
const kitCell=(table,row,col)=>document.querySelector('[data-ktable="'+table+'"][data-krow="'+row+'"][data-kcol="'+col+'"]');
document.addEventListener('keydown',e=>{
 const t=e.target;if(e.key!=='Enter'||!t.matches('[data-krow]'))return;
 e.preventDefault();e.stopImmediatePropagation();
 const next=kitCell(t.dataset.ktable,Number(t.dataset.krow)+1,t.dataset.kcol);if(next)next.focus();else t.blur();
});
document.addEventListener('paste',e=>{
 const t=e.target;if(!kitDef()||!t.matches('[data-krow]'))return;const text=e.clipboardData.getData('text/plain');if(!/[\t\n\r]/.test(text))return;
 e.preventDefault();const rows=text.trimEnd().split(/\r?\n/).map(r=>r.split('\t')),table=activeGroup().t[t.dataset.ktable],r0=Number(t.dataset.krow),c0=Number(t.dataset.kcol),width=table[0].length;
 const numeric=t.type==='number';
 if(rows.length+r0>200||rows.some(r=>r.length+c0>width||(numeric&&r.some(v=>v.trim()!==''&&!valid(N(v)))))){notify('붙여넣기 범위 또는 숫자를 확인하세요.');return}
 while(table.length<r0+rows.length)table.push(table[0].map(()=>''));rows.forEach((r,i)=>r.forEach((v,j)=>table[r0+i][c0+j]=v.trim()));save();render();notify('측정값을 붙여넣었습니다.');
});

'use strict';
const clone=x=>JSON.parse(JSON.stringify(x));
const N=x=>x===null||x===undefined||String(x).trim()===''?NaN:Number(x);
const valid=x=>Number.isFinite(x);
const round=(x,places=1)=>valid(x)?x.toFixed(places):'—';
const sf=(x,n=3)=>{if(!valid(x))return '—';if(x===0)return '0';let p=x.toPrecision(n);return p.includes('e')?p.replace(/e\+?(-?\d+)/,(_,e)=>' × 10'+String(Number(e)).replace(/[-0-9]/g,c=>'⁰¹²³⁴⁵⁶⁷⁸⁹' [Number(c)]||'⁻')):p};
const clean=(x)=>valid(x)?String(Number(x.toPrecision(10))):'—';
const MW={counter:'향류',parallel:'병류'};
const blankRows=()=>Array.from({length:3},()=>['','','','']);
const blankMode=()=>({hot:'',cold:'',rows:blankRows()});
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const blankGroup=(name='데이터 1')=>({id:uid(),name,modes:{counter:blankMode(),parallel:blankMode()}});
const DEFAULTS={di:'14.28',do:'15.88',length:'1500',density:'1.00',cp:'4184',temperaturePlaces:1,significant:3};
const MODULES={heat:{name:'이중관식 열교환기',category:'열전달',create:name=>({version:1,id:uid(),module:'heat',name,updated:new Date().toISOString(),spec:clone(DEFAULTS),groups:[blankGroup()]}),example:'예: 4주차 열교환기'},linear:LINEAR,adsorb:ADSORB,...KIT_MODULES};
function specValues(spec){
 const di=N(spec.di)/1000,do_=N(spec.do)/1000,L=N(spec.length)/1000,rho=N(spec.density),cp=N(spec.cp);
 if(![di,do_,L,rho,cp].every(v=>valid(v)&&v>0)||do_<=di)return null;
 return {di,do:do_,L,rho,cp,Ai:Math.PI*di*L,Ao:Math.PI*do_*L,Am:Math.PI*(di+do_)/2*L};
}
function lmtd(a,b){if(!(a>0&&b>0))return NaN;let rel=(a-b)/b;return Math.abs(rel)<1e-8?(a+b)/2:(a-b)/Math.log1p(rel)}
function averages(mode){const rows=mode.rows.map(r=>r.map(N));if(!rows.length||!rows.every(r=>r.every(v=>valid(v)&&v>=0&&v<100)))return null;return [0,1,2,3].map(i=>rows.reduce((s,r)=>s+r[i],0)/rows.length)}
/* Per-trial checks, so one odd reading is not hidden by the average. */
function heatIssues(g){
 const out=[],name=['T₁','T₂','t₁','t₂'];
 for(const k of Object.keys(MW)){
  const m=g.modes[k],sel=(i,j)=>'[data-mode="'+k+'"][data-row="'+i+'"][data-col="'+j+'"]',rows=m.rows.map(r=>r.map(N));
  for(const [f,label] of [['hot','온수'],['cold','냉수']])if(String(m[f]).trim()!==''&&!(N(m[f])>0))out.push(['[data-flow="'+k+'-'+f+'"]',MW[k]+' '+label+' 유량은 0보다 커야 함',k]);
  rows.forEach((v,i)=>{
   const at=MW[k]+' '+(i+1)+'회';
   v.forEach((x,j)=>{if(valid(x)&&!(x>=0&&x<100))out.push([sel(i,j),at+' '+name[j]+': 0~100 °C를 벗어남',k])});
   if(!v.every(valid))return;
   const [hi,ho,co,ci]=v;
   if(hi<=ho)out.push([sel(i,1),at+': 온수 출구가 입구 이상',k]);
   if(co<=ci)out.push([sel(i,2),at+': 냉수 출구가 입구 이하',k]);
   if(!(hi-(k==='counter'?co:ci)>0&&ho-(k==='counter'?ci:co)>0))out.push([sel(i,2),at+': 단말 온도차가 0 이하 (대수평균온도차 불성립)',k]);
  });
  for(let j=0;j<4;j++){
   const col=rows.map(r=>r[j]).filter(valid);if(col.length<3)continue;
   const s=col.slice().sort((a,b)=>a-b),med=(s[(s.length-1)>>1]+s[s.length>>1])/2;
   rows.forEach((r,i)=>{if(valid(r[j])&&Math.abs(r[j]-med)>3)out.push([sel(i,j),MW[k]+' '+(i+1)+'회 '+name[j]+': 다른 회차와 3 °C 넘게 차이',k])});
  }
 }
 return out;
}
function calculate(mode,key,spec){
 const avg=averages(mode),vh=N(mode.hot),vc=N(mode.cold),p=specValues(spec);
 if(!avg||!(valid(vh)&&valid(vc)&&vh>0&&vc>0)||!p)return {ok:false,avg,reason:!p?'장치 규격 및 물성값 확인':!(valid(vh)&&valid(vc)&&vh>0&&vc>0)?'유량 입력 필요':'모든 온도 측정값 입력 필요'};
 const [hi,ho,co,ci]=avg, mh=vh*p.rho/60,mc=vc*p.rho/60,qh=mh*p.cp*(hi-ho),qc=mc*p.cp*(co-ci),q=(qh+qc)/2;
 const d1=hi-(key==='counter'?co:ci),d2=ho-(key==='counter'?ci:co),lm=lmtd(d1,d2);
 if(!(hi>ho&&co>ci&&hi>ci&&valid(lm)))return {ok:false,avg,reason:'열전달 방향 또는 단말 온도차 확인',condition:true};
 return {ok:true,avg,vh,vc,mh,mc,hi,ho,ci,co,qh,qc,q,d1,d2,lm,Ui:q/(p.Ai*lm),Uo:q/(p.Ao*lm),U:q/(p.Am*lm),p,imbalance:Math.abs(qh-qc)/q*100};
}
// epsilon–NTU model. Assumes constant properties, same geometry, no external heat loss.
function predict({hi,ci,vh,vc,U},key,p){
 if(!p||![hi,ci,vh,vc,U].every(valid)||hi<=ci||ci<0||hi>=100||vh<=0||vc<=0||U<=0)return null;
 const Ch=vh*p.rho*p.cp/60,Cc=vc*p.rho*p.cp/60,Cmin=Math.min(Ch,Cc),Cmax=Math.max(Ch,Cc),Cr=Cmin/Cmax,NTU=U*p.Am/Cmin;
 let eps;
 if(key==='parallel')eps=-Math.expm1(-NTU*(1+Cr))/(1+Cr);
 else if(Math.abs(1-Cr)<1e-8)eps=NTU/(1+NTU);
 else{let e=Math.exp(-NTU*(1-Cr));eps=(1-e)/(1-Cr*e)}
 const q=eps*Cmin*(hi-ci),ho=hi-q/Ch,co=ci+q/Cc;
 return {hi,ho,ci,co,q,U,eps,NTU,lm:lmtd(hi-(key==='counter'?co:ci),ho-(key==='counter'?ci:co))};
}
function safeProject(raw){
 if(raw?.module==='linear')return linSafe(raw);
 if(raw?.module==='adsorb')return adSafe(raw);
 if(KIT_DEFS[raw?.module])return kitSafe(raw);
 if(!raw||raw.module!=='heat'||raw.version!==1||typeof raw.name!=='string'||!raw.name.trim()||!Array.isArray(raw.groups)||!raw.groups.length||raw.groups.length>80)return null;
 const rawVal=x=>typeof x==='string'&&x.length<100?x:typeof x==='number'&&valid(x)?String(x):'';
 const p=MODULES.heat.create(raw.name.trim().slice(0,100));p.id=typeof raw.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(raw.id)?raw.id:uid();p.updated=typeof raw.updated==='string'?raw.updated:p.updated;
 for(const k of ['di','do','length','density','cp'])p.spec[k]=rawVal(raw.spec?.[k]??DEFAULTS[k]);
 p.spec.temperaturePlaces=Number(raw.spec?.temperaturePlaces)===0?0:1;p.spec.significant=Number(raw.spec?.significant)===2?2:3;
 p.groups=raw.groups.map((g,i)=>{let o=blankGroup(typeof g.name==='string'?g.name.slice(0,60):'비교 '+i);if(typeof g.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(g.id))o.id=g.id;for(const k of Object.keys(MW)){let m=g.modes?.[k];if(m){o.modes[k].hot=rawVal(m.hot);o.modes[k].cold=rawVal(m.cold);if(Array.isArray(m.rows)&&m.rows.length&&m.rows.length<=200)o.modes[k].rows=m.rows.map(r=>Array.from({length:4},(_,j)=>rawVal(r?.[j])));}}return o});
 if(raw.view&&typeof raw.view==='object'){
 p.view={chartMode:['profile','q','U','lm','custom'].includes(raw.view.chartMode)?raw.view.chartMode:'profile',xMetric:['vh','vc','q','lm','U','hi','ho','ci','co','imbalance'].includes(raw.view.xMetric)?raw.view.xMetric:'vh',yMetric:['vh','vc','q','lm','U','hi','ho','ci','co','imbalance'].includes(raw.view.yMetric)?raw.view.yMetric:'U',flowFilter:['both','counter','parallel'].includes(raw.view.flowFilter)?raw.view.flowFilter:'both',profileMode:raw.view.profileMode==='parallel'?'parallel':'counter',simMode:raw.view.simMode==='parallel'?'parallel':'counter'};
 }

 p.simulations={};for(const g of p.groups)for(const mode of ['counter','parallel']){const key=g.id+'-'+mode,v=raw.simulations?.[key];if(v&&typeof v==='object')p.simulations[key]=Object.fromEntries(['hi','ci','vh','vc','U'].map(k=>[k,rawVal(v[k])]))}
 return p;
}

const ICONS={"collapse": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z\"/>\n  <path d=\"M9 4v16\"/>\n  <path d=\"M15 10l-2 2l2 2\"/>\n", "sliders": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M14 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/>\n  <path d=\"M4 6l8 0\"/>\n  <path d=\"M16 6l4 0\"/>\n  <path d=\"M8 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/>\n  <path d=\"M4 12l2 0\"/>\n  <path d=\"M10 12l10 0\"/>\n  <path d=\"M17 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/>\n  <path d=\"M4 18l11 0\"/>\n  <path d=\"M19 18l1 0\"/>\n", "table": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14z\"/>\n  <path d=\"M3 10h18\"/>\n  <path d=\"M10 3v18\"/>\n", "calculator": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M4 3m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z\"/>\n  <path d=\"M8 7m0 1a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1v1a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1z\"/>\n  <path d=\"M8 14l0 .01\"/>\n  <path d=\"M12 14l0 .01\"/>\n  <path d=\"M16 14l0 .01\"/>\n  <path d=\"M8 17l0 .01\"/>\n  <path d=\"M12 17l0 .01\"/>\n  <path d=\"M16 17l0 .01\"/>\n", "book": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0\"/>\n  <path d=\"M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0\"/>\n  <path d=\"M3 6l0 13\"/>\n  <path d=\"M12 6l0 13\"/>\n  <path d=\"M21 6l0 13\"/>\n", "chart-line": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M4 19l16 0\"/>\n  <path d=\"M4 15l4 -6l4 2l4 -5l4 4\"/>\n", "message": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M8 9h8\"/>\n  <path d=\"M8 13h6\"/>\n  <path d=\"M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z\"/>\n", "question-mark": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M8 8a3.5 3 0 0 1 3.5 -3h1a3.5 3 0 0 1 3.5 3a3 3 0 0 1 -2 3a3 4 0 0 0 -2 4\"/>\n  <path d=\"M12 19l0 .01\"/>\n", "arrows-exchange": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M7 10h14l-4 -4\"/>\n  <path d=\"M17 14h-14l4 4\"/>\n", "file-text": "<path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\"/>\n  <path d=\"M14 3v4a1 1 0 0 0 1 1h4\"/>\n  <path d=\"M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z\"/>\n  <path d=\"M9 9l1 0\"/>\n  <path d=\"M9 13l6 0\"/>\n  <path d=\"M9 17l6 0\"/>\n"};
const E=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>'<svg class="svg-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[n]||ICONS.table)+'</svg>';
const B=(label,action,c='',extra='')=>'<button type="button" class="'+c+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
const action=(label,action,c='',extra='')=>B(esc(label),action,c,extra);
const STORE='lap-mate-product-v1';let projects=[],project=null,groupIndex=0,page='data',storageOK=true,dialogMode='',chartMode='profile',xMetric='vh',yMetric='U',flowFilter='both',profileMode='counter',simMode='counter',simState=null,activePlot=null;
try{const raw=JSON.parse(localStorage.getItem(STORE)||'[]');projects=Array.isArray(raw)?raw.map(safeProject).filter(Boolean):[]}catch(e){storageOK=false}
function save(){if(project){project.updated=new Date().toISOString();project.view={chartMode,xMetric,yMetric,flowFilter,profileMode,simMode};}try{localStorage.setItem(STORE,JSON.stringify(projects));storageOK=true}catch(e){storageOK=false}if(E('save-status'))E('save-status').textContent=saveText()}
function saveText(){if(!storageOK)return '저장 불가 · 백업 필요';const d=new Date(project?.updated);return '이 브라우저에 저장'+(isNaN(d)?'':' · '+d.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}))}
function notify(s){const t=E('toast');t.textContent=s;t.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.hidden=true,2600)}
function activeGroup(){return project.groups[groupIndex]}
function result(key,g=activeGroup()){return calculate(g.modes[key],key,project.spec)}
const dp=()=>project.spec.temperaturePlaces===0?0:1;
const sig=x=>sf(x,project.spec.significant||3);
const fmtTemp=x=>round(x,dp());
const fmtQ=x=>sig(x/1000);
function val(n){return esc(n)}
function exportFile(filename,content,type='text/plain;charset=utf-8'){const blob=content instanceof Blob?content:new Blob([content],{type});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function safeName(s){return s.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)||'LAP_MATE'}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const backupName=p=>safeName(p.name+'_'+MODULES[p.module].name)+'_'+today()+'.lapmate.json';
function backup(){if(!project)return;exportFile(backupName(project),JSON.stringify(project,null,2),'application/json')}
function home(){project=null;page='data';groupIndex=0;render()}
function openProject(id){project=projects.find(p=>p.id===id);if(!project)return;groupIndex=0;page='data';chartMode=project.view?.chartMode||'profile';profileMode=project.view?.profileMode||'counter';xMetric=project.view?.xMetric||'vh';yMetric=project.view?.yMetric||'U';flowFilter=project.view?.flowFilter||'both';simMode=project.view?.simMode||'counter';simState=null;render()}
function render(){
 E('rail').hidden=!project;E('main').className=project?'work':'home';E('trail').textContent=project?project.name+' / '+MODULES[project.module].name:'내 실험';
 E('header-end').innerHTML=project?'<span class="note" id="save-status">'+saveText()+'</span>'+action('프로젝트 백업','backup','quiet')+action('내 실험','home','quiet'):'';
 if(!project){renderHome();return}
 E('rail').innerHTML=B(icon('collapse'),'collapse','collapse-button','aria-label="도구 메뉴 접기/펼치기"')+[
 ['data','table','실험 데이터'],['calc','calculator','결과 산출'],['graph','chart-line','데이터 분석'],['verify','arrows-exchange','결과 검증'],['export','file-text','내보내기'],['theory','book','실험 이론'],['sim','sliders','시뮬레이터']
 ].filter(([k])=>!MODULES[project.module].pages||MODULES[project.module].pages[k]).map(([k,i,t])=>(k==='theory'?'<div class="tool-sep"></div>':'')+'<button class="tool" title="'+t+'" aria-label="'+t+'" aria-current="'+(page===k)+'" data-action="page" data-page="'+k+'"><span class="icon-tile">'+icon(i)+'</span><span class="tool-label">'+t+'</span></button>').join('');
 E('main').innerHTML='<div class="workspace" id="workspace"></div>';
 const fn=(MODULES[project.module].pages||{data:renderData,calc:renderCalc,graph:renderGraph,verify:renderVerify,export:renderExport,theory:renderTheory,sim:renderSim})[page];fn();
 if(page==='sim')E('workspace').insertAdjacentHTML('beforeend','<p class="safety">안전: '+SAFETY[project.module]+'</p>');
}
function renderHome(){
 const available=projects.slice().sort((a,b)=>b.updated.localeCompare(a.updated));
 E('main').innerHTML='<div class="heading"><h1>내 실험</h1><div class="actions">'+action('불러오기','import')+B('+ 새 실험','new','primary')+'</div></div>'+(available.length?'<div class="project-list">'+available.map(p=>'<div class="project-row"><button class="project-open" data-action="open" data-id="'+esc(p.id)+'">'+icon('file-text')+'<div><strong>'+esc(p.name)+'</strong><small>'+MODULES[p.module].name+'</small></div></button><span class="project-meta note">'+esc(p.updated.slice(0,10))+'</span>'+action('백업','backup-id','quiet','data-id="'+esc(p.id)+'"')+action('삭제','delete-id','quiet','data-id="'+esc(p.id)+'"')+'</div>').join('')+'</div>':'<div class="empty">새 실험을 만들어 데이터를 기록하고 분석하세요.</div>')+'<p class="notice">프로젝트는 현재 브라우저에 저장됩니다. 다른 기기에서 사용하려면 백업 파일을 내보내세요.</p>';
}
function showDialog(html){E('dialog').innerHTML=html;E('dialog').showModal()}
let newModule='heat';
const SAFETY={heat:'항온조와 온수 배관은 뜨거우니 화상에 주의합니다.',linear:'히터와 고온부 시편은 화상 위험이 있으니 식힌 뒤 분해합니다.',adsorb:'아세트산과 NaOH를 다룰 때 보안경과 장갑을 착용합니다.',diffusion:'아세톤은 인화성이므로 화기를 멀리하고 환기합니다.',vle:'메탄올은 인화성·독성 물질입니다. 직화를 피하고 환기합니다.',crystal:'뜨거운 용액과 유리기구에 주의하고, 유기용매는 후드에서 다룹니다.',extract:'CH₂Cl₂는 후드에서 다루고, 분별깔때기는 자주 압력을 빼 줍니다.',fuelcell:'메탄올은 인화성·독성 물질입니다. 피부 접촉과 증기 흡입을 피합니다.'};
const WEEKS={linear:2,heat:4,adsorb:6,diffusion:7,vle:9,crystal:12,extract:13,fuelcell:14};
function newProject(){dialogMode='select';showDialog('<h2>실험 선택</h2>'+Object.entries(MODULES).sort(([a],[b])=>WEEKS[a]-WEEKS[b]).map(([id,m],i)=>'<button class="module" data-action="choose" data-module="'+id+'"><span><strong>'+(i+1)+'. '+m.name+'</strong><small>'+m.category+'</small></span><span>›</span></button>').join('')+'<div class="actions">'+action('취소','close','quiet')+'</div>')}
function chooseModule(id){newModule=id;const m=MODULES[id];dialogMode='create';E('dialog').innerHTML='<h2>새 실험</h2><p class="muted">'+m.name+'</p><label for="project-name">프로젝트 이름</label><input id="project-name" class="text" placeholder="'+m.example+'" maxlength="100"><p id="dialog-error" class="error-msg"></p><div class="actions">'+action('이전','choose-back','quiet')+action('실험 시작','create','primary')+'</div>';E('project-name').focus()}
function createProject(){const name=E('project-name').value.trim();if(!name){E('dialog-error').textContent='이름을 입력하세요.';return}const p=MODULES[newModule].create(name);projects.push(p);E('dialog').close();openProject(p.id);save()}
function groupTabs(){return '<div class="group-tabs">'+project.groups.map((g,i)=>{const del=project.groups.length>1;return '<span class="tab-wrap'+(del?' has-del':'')+'">'+action(g.name,'group','group-tab','data-index="'+i+'" aria-pressed="'+(i===groupIndex)+'"')+(del?'<button type="button" class="tab-del" data-action="delete-group" data-index="'+i+'" title="'+esc(g.name)+' 삭제" aria-label="'+esc(g.name)+' 삭제">×</button>':'')+'</span>'}).join('')+action('+ 비교 데이터','add-group','quiet')+'</div>'}
function header(title,actions=''){return '<div class="heading"><h1>'+title+'</h1><div class="actions">'+actions+'</div></div>'}
function statusMode(k){let r=result(k);return r.ok?'':'<span class="'+(r.condition?'warning':'muted')+'">'+esc(r.reason)+'</span>'}
function field(label,key,v,u,kind='spec',extra=''){return '<div class="field"><label for="'+kind+'-'+key+'">'+label+'</label><input class="number" type="number" step="any" id="'+kind+'-'+key+'" data-'+kind+'="'+key+'" value="'+val(v)+'" '+extra+'><span class="unit">'+u+'</span></div>'}
function renderData(){
 let g=activeGroup(),p=project.spec;
 E('workspace').innerHTML=header('실험 데이터',action('모의 데이터 불러오기','sample')+action('비우기','clear','quiet'))+groupTabs()+
 '<details class="spec"><summary>실험 조건 · 장치 및 물성</summary><div class="field-grid">'+field('전열 길이','length',p.length,'mm')+field('내관 안지름','di',p.di,'mm')+field('내관 바깥지름','do',p.do,'mm')+field('물 밀도 ρ','density',p.density,'kg/L')+field('물 비열 Cₚ','cp',p.cp,'J/(kg·K)')+'</div><p class="note">장치 규격은 제공한 실험 보고서 기준입니다. 물성값은 일정 밀도·비열 가정이며, 실험 지침에 맞춰 수정하세요.</p><div class="field-grid"><label>온도 표시 <select data-display="temperaturePlaces"><option value="1" '+(dp()===1?'selected':'')+'>소수 첫째 자리</option><option value="0" '+(dp()===0?'selected':'')+'>정수</option></select></label><label>계산 결과 <select data-display="significant"><option value="3" '+(p.significant===3?'selected':'')+'>유효숫자 3자리</option><option value="2" '+(p.significant===2?'selected':'')+'>유효숫자 2자리</option></select></label></div></details>'+
 '<div class="section-heading"><h2>'+esc(g.name)+'</h2>'+'</div><div class="measurement-grid">'+Object.keys(MW).map(k=>measurement(k,g.modes[k])).join('')+'</div><div id="input-issues"></div><div class="input-foot"><span class="note">엑셀의 연속 셀을 복사해 측정표에 붙여넣을 수 있습니다.</span>'+action('결과 산출','page','primary','data-page="calc"')+'</div>';
 updateData();
}
function measurement(k,m){
 const head=['T₁','T₂','t₁','t₂'],desc=['온수 입구','온수 출구','냉수 출구','냉수 입구'];
 return '<section><div class="section-heading"><h2>'+MW[k]+'</h2><span class="note" id="status-'+k+'"></span></div><div class="flow-set">'+field('온수 유량',k+'-hot',m.hot,'L/min','flow')+field('냉수 유량',k+'-cold',m.cold,'L/min','flow')+'</div><div class="data-wrap"><table class="data-table"><thead><tr><th>회차</th>'+head.map((h,i)=>'<th>'+h+' (°C)<span>'+desc[i]+'</span></th>').join('')+'</tr></thead><tbody>'+m.rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.map((v,j)=>'<td><input class="cell" type="number" step="any" data-mode="'+k+'" data-row="'+i+'" data-col="'+j+'" value="'+val(v)+'" aria-label="'+MW[k]+' '+(i+1)+'회 '+desc[j]+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div><div class="input-foot row-tools"><button class="quiet" data-action="add-row" data-mode="'+k+'">+ 회차 추가</button><button class="quiet" data-action="remove-row" data-mode="'+k+'" '+(m.rows.length<=1?'disabled':'')+'>− 회차 삭제</button></div></section>';
}
function updateData(){
 for(const k of Object.keys(MW)){
  const m=activeGroup().modes[k],a=averages(m);
  for(let j=0;j<4;j++){const td=E('mean-'+k+'-'+j);if(td){let vals=m.rows.map(r=>N(r[j]));td.textContent=vals.every(v=>valid(v)&&v>=0&&v<100)?fmtTemp(vals.reduce((a,b)=>a+b,0)/vals.length):'—'}}
  if(E('status-'+k))E('status-'+k).innerHTML=statusMode(k);
 }
 document.querySelectorAll('[data-mode][data-row]').forEach(el=>{let v=N(el.value);el.setAttribute('aria-invalid',String(el.value!==''&&!(valid(v)&&v>=0&&v<100)))});
 document.querySelectorAll('[data-flow]').forEach(el=>el.setAttribute('aria-invalid',String(el.value!==''&&!(N(el.value)>0))));
 showIssues(heatIssues(activeGroup()));
}
function afterEdit(){save();if(page==='data')(MODULES[project.module].update||updateData)()}
const cols=[['qh','온수 방출열','kW',fmtQ],['qc','냉수 흡수열','kW',fmtQ],['q','평균 전열량','kW',fmtQ],['lm','대수평균온도차','K',fmtTemp],['Ui','내표면 기준 Uᵢ','W/(m²·K)',sig],['Uo','외표면 기준 Uₒ','W/(m²·K)',sig],['U','평균면적 기준 U','W/(m²·K)',sig]];
function calcTable(){const results=Object.keys(MW).map(k=>result(k));return '<table class="result-table"><thead><tr><th>항목</th><th>향류</th><th>병류</th></tr></thead><tbody>'+[['hi','평균 온수 입구 T₁','°C',fmtTemp],['ho','평균 온수 출구 T₂','°C',fmtTemp],['co','평균 냉수 출구 t₁','°C',fmtTemp],['ci','평균 냉수 입구 t₂','°C',fmtTemp],...cols].map(([key,label,unit,fmt])=>'<tr><td>'+label+' <span class="note">('+unit+')</span></td>'+results.map(r=>'<td>'+(r.ok?fmt(r[key]):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
const fml=s=>'<span class="formula-line">'+s+'</span>';
function formulaLines(key,r){
 if(!r.ok)return ['계산 불가: '+r.reason];
 const p=r.p,dt=(a,b)=>fmtTemp(a)+' − '+fmtTemp(b),n=sig,f=fmtTemp,w=x=>'('+n(x)+')';
 const lmA=Math.abs(r.d1-r.d2)<1e-8?f(r.d1):f(r.d1)===f(r.d2)?'원정밀도 단말 온도차 적용':'('+f(r.d1)+' − '+f(r.d2)+')/ln('+f(r.d1)+'/'+f(r.d2)+')';
 return [
 'ṁₕ = ρVₕ/60 ≈ '+n(p.rho)+' × '+n(r.vh)+'/60 ≈ '+n(r.mh)+' kg/s',
 'ṁᶜ = ρVᶜ/60 ≈ '+n(p.rho)+' × '+n(r.vc)+'/60 ≈ '+n(r.mc)+' kg/s',
 'Aᵢ = πDᵢL ≈ π × '+n(p.di)+' × '+n(p.L)+' ≈ '+n(p.Ai)+' m²',
 'Aₒ = πDₒL ≈ π × '+n(p.do)+' × '+n(p.L)+' ≈ '+n(p.Ao)+' m²',
 'Aₘ = (Aᵢ + Aₒ)/2 ≈ ('+n(p.Ai)+' + '+n(p.Ao)+')/2 ≈ '+n(p.Am)+' m²',
 'qₕ = ṁₕCₚ(T₁−T₂) ≈ '+n(r.mh)+' × '+w(p.cp)+' × ('+dt(r.hi,r.ho)+') W ≈ '+fmtQ(r.qh)+' kW',
 'qᶜ = ṁᶜCₚ(t₁−t₂) ≈ '+n(r.mc)+' × '+w(p.cp)+' × ('+dt(r.co,r.ci)+') W ≈ '+fmtQ(r.qc)+' kW',
 'q̄ = (qₕ + qᶜ)/2 ≈ ('+fmtQ(r.qh)+' + '+fmtQ(r.qc)+')/2 ≈ '+fmtQ(r.q)+' kW',
 'ΔT₁ ≈ '+dt(r.hi,key==='counter'?r.co:r.ci)+' ≈ '+f(r.d1)+' K',
 'ΔT₂ ≈ '+dt(r.ho,key==='counter'?r.ci:r.co)+' ≈ '+f(r.d2)+' K',
 'ΔTₗₘ = (ΔT₁−ΔT₂)/ln(ΔT₁/ΔT₂) ≈ '+lmA+' ≈ '+f(r.lm)+' K',
 'Uᵢ = q̄/(AᵢΔTₗₘ) ≈ '+w(r.q)+'/('+n(p.Ai)+' × '+f(r.lm)+') ≈ '+n(r.Ui)+' W/(m²·K)',
 'Uₒ = q̄/(AₒΔTₗₘ) ≈ '+w(r.q)+'/('+n(p.Ao)+' × '+f(r.lm)+') ≈ '+n(r.Uo)+' W/(m²·K)',
 'U = q̄/(AₘΔTₗₘ) ≈ '+w(r.q)+'/('+n(p.Am)+' × '+f(r.lm)+') ≈ '+n(r.U)+' W/(m²·K)'
 ];
}
function renderCalc(){E('workspace').innerHTML=header('결과 산출',action('표 복사','copy-tables')+action('계산식 복사','copy-formulas')+action('결과표 CSV','results-csv'))+groupTabs()+issueNotice(heatIssues(activeGroup()))+'<div class="section">'+calcTable()+'</div><h2>계산 과정</h2>'+Object.keys(MW).map(k=>'<details class="formula-details"><summary><strong>'+MW[k]+'</strong></summary><div class="theory-body">'+formulaLines(k,result(k)).map(l=>'<div class="formula-line">'+esc(l)+'</div>').join('')+'</div></details>').join('')+'<p class="notice">대입값과 결과는 표시용 반올림(≈)을 적용하며 내부 계산은 원정밀도를 유지합니다. U는 산술평균 전열면적 Aₘ 기준이며 열수지 불일치 시 검증이 필요합니다.</p>'}
const metrics={vh:['온수 유량','L/min',x=>x, x=>sig(x)],vc:['냉수 유량','L/min',x=>x,x=>sig(x)],q:['평균 전열량','kW',x=>x/1000,fmtQ],lm:['대수평균온도차','K',x=>x,fmtTemp],U:['총괄전열계수','W/(m²·K)',x=>x,sig],hi:['온수 입구','°C',x=>x,fmtTemp],ho:['온수 출구','°C',x=>x,fmtTemp],ci:['냉수 입구','°C',x=>x,fmtTemp],co:['냉수 출구','°C',x=>x,fmtTemp],imbalance:['열수지 차이','%',x=>x,x=>round(x,1)]};
function option(label,value,current){return '<option value="'+value+'" '+(value===current?'selected':'')+'>'+label+'</option>'}
const metricOptions=k=>Object.entries(metrics).map(([id,m])=>option(m[0],id,k)).join('');
function allResults(){return shownGroups().flatMap((g,i)=>Object.keys(MW).map(k=>({g:g.name,k,i,r:result(k,g)}))).filter(x=>x.r.ok)}
function svgNode(tag,attrs,content=''){return '<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'>'+esc(content)+'</'+tag+'>'}
function bounds(vals,force){
 if(force)return force;
 let min=Math.min(...vals),max=Math.max(...vals);if(!valid(min)||!valid(max))return [0,1,.2];
 if(max===min){const d=Math.max(Math.abs(min)*.1,.1);min-=d;max+=d}
 const span=max-min,rough=span/4,base=10**Math.floor(Math.log10(rough)),step=[1,2,2.5,5,10].map(n=>n*base).find(n=>n>=rough)||base*10;
 return [Math.floor(min/step)*step,Math.ceil(max/step)*step,step];
}
function drawChart({series,xLabel,yLabel,category=[],xForce=null,yForce=null,legend=true}){
 const pts=series.flatMap(o=>o.points).filter(p=>valid(p.x)&&valid(p.y));
 if(!pts.length){activePlot=null;return '<div class="empty">계산 가능한 데이터를 입력하면 그래프가 표시됩니다.</div>'}
 const width=660,height=330,L=74,R=648,T=23,B=278;
 const xb=bounds(pts.map(p=>p.x),xForce),yb=bounds(pts.map(p=>p.y),yForce),X=x=>L+(x-xb[0])/(xb[1]-xb[0])*(R-L),Y=y=>B-(y-yb[0])/(yb[1]-yb[0])*(B-T);
 const line=(x1,y1,x2,y2,stroke='#B7B7B7',w=.7,dash='')=>svgNode('line',{x1,y1,x2,y2,stroke,'stroke-width':w,'stroke-dasharray':dash});
 const txt=(x,y,t,extra={})=>svgNode('text',{x,y,'text-anchor':'middle',...extra},t);
 const tick=(v,step)=>Math.abs(v)<1e-10?'0':Math.abs(v)>=10000||Math.abs(v)<.001?Number(v.toPrecision(3)).toString():Number(v.toFixed((()=>{let n=0;while(n<8&&Math.abs(step*10**n-Math.round(step*10**n))>1e-7)n++;return n})())).toString();
 let content=svgNode('rect',{x:0,y:0,width,height,fill:'#fff'});
 for(let v=yb[0],i=0;v<=yb[1]+yb[2]*1e-6&&i++<30;v+=yb[2]){content+=line(L,Y(v),R,Y(v))+txt(L-8,Y(v)+4,tick(v,yb[2]),{'text-anchor':'end'})}
 if(category.length){category.forEach((t,i)=>{let x=X(i);content+=line(x,T,x,B,'#c8c8c8')+txt(x,B+17,t,{'font-size':10})})}
 else{for(let v=xb[0],i=0;v<=xb[1]+xb[2]*1e-6&&i++<30;v+=xb[2])content+=line(X(v),T,X(v),B,'#c8c8c8')+txt(X(v),B+17,tick(v,xb[2]))}
 content+=svgNode('rect',{x:L,y:T,width:R-L,height:B-T,fill:'none',stroke:'#202124','stroke-width':1.2})+txt((L+R)/2,316,xLabel,{class:'axis-title'})+txt(15,(T+B)/2,yLabel,{transform:'rotate(-90 15 '+(T+B)/2+')',class:'axis-title'});
 function marker(x,y,o){return o.shape==='triangle'?svgNode('path',{d:'M '+x+' '+(y-5)+' l -5 9 h 10 z',fill:o.color}):svgNode('circle',{cx:x,cy:y,r:4,fill:o.color})}
 series.forEach(o=>{
  if(o.connect&&o.points.length>1){content+=svgNode('polyline',{points:o.points.map(p=>X(p.x)+','+Y(p.y)).join(' '),fill:'none',stroke:o.color,'stroke-width':1.6,'stroke-dasharray':o.dash||'5 4'})}
  if(!o.noMarker)o.points.forEach(p=>{if(valid(p.x)&&valid(p.y))content+='<g>'+marker(X(p.x),Y(p.y),o)+svgNode('title',{},p.label||o.label)+'</g>'})
 });
 if(legend){let lx=L+4;series.filter(o=>o.points.length&&o.label).forEach(o=>{content+=marker(lx+5,11,o)+txt(lx+15,15,o.label,{'text-anchor':'start','font-size':11});lx+=Math.max(90,o.label.length*12+25)})}
 const svg='<svg xmlns="http://www.w3.org/2000/svg" class="plot-svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(yLabel+' / '+xLabel)+'">'+content+'</svg>';
 activePlot=svg;return svg;
}
function renderGraph(){
 E('workspace').innerHTML=header('데이터 분석',action('PNG 저장','graph-png')+action('SVG 저장','graph-svg'))+groupTabs()+'<div class="chart-controls"><label for="chart-mode">그래프</label><select id="chart-mode">'+[['profile','온도 분포'],['q','조건별 전열량'],['U','조건별 총괄전열계수'],['lm','조건별 대수평균온도차'],['custom','사용자 지정']].map(([k,t])=>option(t,k,chartMode)).join('')+'</select><span id="chart-extra"></span></div>'+dataPicker()+'<div id="graph-content"></div>';graphControls();graphContent();
}
function graphControls(){E('chart-extra').innerHTML=chartMode==='profile'?'<label>흐름 <select id="profile-mode">'+Object.keys(MW).map(k=>option(MW[k],k,profileMode)).join('')+'</select></label>':chartMode==='custom'?'<label>X축 <select id="xmetric">'+metricOptions(xMetric)+'</select></label> <label>Y축 <select id="ymetric">'+metricOptions(yMetric)+'</select></label> <label>계열 <select id="filter">'+option('전체','both',flowFilter)+option('향류','counter',flowFilter)+option('병류','parallel',flowFilter)+'</select></label>':''}
function graphContent(){
 let graph='',table='',note='';
 if(chartMode==='profile'){
  const r=result(profileMode);
  if(r.ok){const c=profileMode==='counter'?[r.co,r.ci]:[r.ci,r.co];graph=drawChart({series:[{label:'온수',color:'#202124',points:[{x:0,y:r.hi},{x:1,y:r.ho}],connect:true},{label:'냉수',color:'#666666',shape:'triangle',points:[{x:0,y:c[0]},{x:1,y:c[1]}],connect:true}],xLabel:'온수 흐름 방향 (x/L)',yLabel:'온도 (°C)',xForce:[0,1,.25]});table='<table class="result-table"><thead><tr><th>측정 온도</th><th>입구 (°C)</th><th>출구 (°C)</th></tr></thead><tbody><tr><td>온수</td><td>'+fmtTemp(r.hi)+'</td><td>'+fmtTemp(r.ho)+'</td></tr><tr><td>냉수</td><td>'+fmtTemp(r.ci)+'</td><td>'+fmtTemp(r.co)+'</td></tr></tbody></table>'}
  else{activePlot=null;graph='<div class="empty">'+esc(r.reason)+'</div>'}
  note='마커는 측정 평균값입니다. 점선은 두 끝점의 연결선이며 중간 구간의 실측 온도가 아닙니다.';
 }else{
  const custom=chartMode==='custom',m=metrics[custom?yMetric:chartMode],xM=metrics[xMetric],arr=allResults().filter(o=>!custom||flowFilter==='both'||flowFilter===o.k);
  const groupLabels=shownGroups().map(g=>g.name.length>9?g.name.slice(0,8)+'…':g.name);
  const series=Object.keys(MW).map(k=>({label:MW[k],color:k==='counter'?'#202124':'#777',shape:k==='counter'?'circle':'triangle',points:arr.filter(o=>o.k===k).map(o=>({x:custom?xM[2](o.r[xMetric]):o.i+(k==='counter'?-.065:.065),y:m[2](o.r[custom?yMetric:chartMode]),label:o.g+' '+MW[k]+' '+m[3](o.r[custom?yMetric:chartMode])+' '+m[1]}))}));
  graph=drawChart({series,xLabel:custom?xM[0]+' ('+xM[1]+')':'실험 그룹',yLabel:m[0]+' ('+m[1]+')',category:custom?[]:groupLabels,xForce:custom?null:[-.5,Math.max(.5,shownGroups().length-.5),1]});
  if(custom){table='<table class="result-table"><thead><tr><th>그룹</th><th>X ('+xM[1]+')</th><th>Y ('+m[1]+')</th></tr></thead><tbody>'+arr.map(o=>'<tr><td>'+esc(o.g)+' · '+MW[o.k]+'</td><td>'+xM[3](o.r[xMetric])+'</td><td>'+m[3](o.r[yMetric])+'</td></tr>').join('')+'</tbody></table>'}
  else{table='<table class="result-table"><thead><tr><th>그룹</th><th>향류 ('+m[1]+')</th><th>병류 ('+m[1]+')</th></tr></thead><tbody>'+shownGroups().map(g=>'<tr><td>'+esc(g.name)+'</td>'+Object.keys(MW).map(k=>{let r=result(k,g);return '<td>'+(r.ok?m[3](r[chartMode]):'—')+'</td>'}).join('')+'</tr>').join('')+'</tbody></table>'}
  note='데이터는 반올림 전의 값으로 그립니다. 독립 실험 조건 사이의 보간은 하지 않습니다.';
 }
 E('graph-content').innerHTML='<div class="plot-grid"><figure>'+graph+'<figcaption class="note">'+note+'</figcaption></figure><div class="plot-side"><div class="section-heading"><h2>비교 데이터</h2></div>'+table+'</div></div>';
}
function renderVerify(){
 const group=activeGroup(),rows=[];
 for(const k of Object.keys(MW)){
  const r=result(k);if(!r.ok)continue;
  const tiny=Math.abs(r.qh-r.qc)<=Number.EPSILON*16*Math.max(Math.abs(r.qh),Math.abs(r.qc),1);
  rows.push([MW[k]+' 열량 (kW)','냉수 '+fmtQ(r.qc),'온수 '+fmtQ(r.qh),tiny?0:relErr(r.qc,r.qh),'q = ṁCpΔT. 외부 열손실이 없으면 두 값이 같음']);
 }
 checkPage(rows,heatIssues(group));
}
function renderTheory(){
 const list=[
 ['질량유량','ṁ = ρV/60','V: L/min, ρ: kg/L, ṁ: kg/s. 밀도는 물의 온도에 따른 변화가 있을 수 있습니다.'],
 ['전열량','q = ṁC<sub>p</sub>ΔT','q: W, ṁ: kg/s, Cₚ: J/(kg·K), ΔT: K. 온수 방출열과 냉수 흡수열을 각각 구합니다.'],
 ['전열면적','A = πDL','D: m, L: m, A: m². 내표면 Aᵢ, 외표면 Aₒ를 계산합니다. 이 실험의 평균면적은 (Aᵢ + Aₒ)/2입니다.'],
 ['대수평균온도차','<math xmlns="http://www.w3.org/1998/Math/MathML"><msub><mi>ΔT</mi><mi>lm</mi></msub><mo>=</mo><mfrac><mrow><msub><mi>ΔT</mi><mn>1</mn></msub><mo>−</mo><msub><mi>ΔT</mi><mn>2</mn></msub></mrow><mrow><mi>ln</mi><mo>(</mo><msub><mi>ΔT</mi><mn>1</mn></msub><mo>/</mo><msub><mi>ΔT</mi><mn>2</mn></msub><mo>)</mo></mrow></mfrac></math>','향류: ΔT₁ = T₁ − t₁, ΔT₂ = T₂ − t₂. 병류: ΔT₁ = T₁ − t₂, ΔT₂ = T₂ − t₁. 양 끝의 차가 모두 양수여야 하며, 두 값이 같을 때 극한은 동일 온도차입니다.'],
 ['총괄전열계수','<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>U</mi><mo>=</mo><mfrac><mover><mi>q</mi><mo>¯</mo></mover><mrow><mi>A</mi><msub><mi>ΔT</mi><mi>lm</mi></msub></mrow></mfrac></math>','U: W/(m²·K), A: m². 동일한 면적 기준으로 실험 결과를 비교합니다.'],
 ['시뮬레이션 모델','q = ε C<sub>min</sub>(T₁ − t₂)','C = ṁCₚ, NTU = UAₘ/Cmin. ε–NTU 관계는 흐름 방향별로 계산합니다. 정상상태, 일정 물성, 일정 U와 외부 열손실 없음 가정. 추정한 U를 고정하는 조건부 예측이며 독립적인 이론 검증값이 아닙니다.']
 ];
 E('workspace').innerHTML=header('실험 이론')+'<div class="theory-list">'+list.map(([title,formula,body])=>'<details class="formula-details"><summary><h2>'+title+'</h2><span class="formula-line">'+formula+'</span></summary><div class="theory-body">'+esc(body)+'</div></details>').join('')+'</div>';
}
function renderSim(){
 E('workspace').innerHTML=header('시뮬레이터',action('실험값으로 복원','sim-reset'))+groupTabs()+'<iframe class="sim-frame" id="sim-frame" src="sim3d.html" title="이중관식 열교환기 3D 모형"></iframe><div class="sim-fields" id="sim-fields">'+simFields()+'</div><p class="note">실험 추정 U와 일정 물성값을 고정하는 ε–NTU 모델. 변수 변경은 원자료에 반영되지 않습니다.</p><div class="sim-output" id="sim-output"></div>';
 E('sim-frame').addEventListener('load',send3d);
 updateSim();
}
/* Inputs for the chosen flow direction, taken from the saved state or the measured values. */
function simFields(){
 const r=result(simMode);
 if(!simState&&project.simulations?.[activeGroup().id+'-'+simMode])simState=clone(project.simulations[activeGroup().id+'-'+simMode]);
 if(!simState&&r.ok)simState={hi:String(r.hi),ci:String(r.ci),vh:String(r.vh),vc:String(r.vc),U:String(r.U)};
 /* without measurements the simulator still starts from an ordinary condition the user can change */
 if(!simState)simState={hi:'60',ci:'25',vh:'4',vc:'6',U:'900'};
 const s=simState;
 return [['hi','온수 입구','°C'],['ci','냉수 입구','°C'],['vh','온수 유량','L/min'],['vc','냉수 유량','L/min'],['U','고정 U','W/(m²·K)']].map(([k,l,u])=>'<label>'+l+' <input class="number" data-sim="'+k+'" type="number" step="any" value="'+val(s[k]===''?'':valid(N(s[k]))?Number(N(s[k]).toPrecision(k==='hi'||k==='ci'?4:3)):s[k])+'"> <span class="unit">'+u+'</span></label>').join('');
}
/* The flow buttons sit inside the 3D box, so changing direction keeps the model loaded. */
addEventListener('message',e=>{const f=E('sim-frame'),m=e.data?.lapFlow;if(!f||e.source!==f.contentWindow||!Object.hasOwn(MW,m)||m===simMode)return;simMode=m;simState=null;E('sim-fields').innerHTML=simFields();updateSim();save()});
/* The 3D box is sim3d.html; it stays loaded while the inputs change. */
let sim3dData={valid:false};
function send3d(){E('sim-frame')?.contentWindow.postMessage({lapSim:sim3dData},'*')}
addEventListener('message',e=>{const f=E('sim-frame'),h=e.data?.lapSimHeight;if(f&&e.source===f.contentWindow&&Number.isFinite(h)&&h>0)f.style.height=Math.ceil(h)+'px'});
/* Measured means exactly as typed, so an implausible reading still sits beside the prediction. */
function heatMeasured(mode){
 const m=project&&activeGroup().modes[mode],p=specValues(project.spec);
 const col=i=>{const v=m.rows.map(r=>N(r[i])).filter(valid);return v.length?v.reduce((a,b)=>a+b,0)/v.length:NaN};
 const [hi,ho,co,ci]=[0,1,2,3].map(col),vh=N(m.hot),vc=N(m.cold);
 const q=p?(vh*p.rho/60*p.cp*(hi-ho)+vc*p.rho/60*p.cp*(co-ci))/2:NaN;
 return {hi,ho,co,ci,q,lm:lmtd(hi-(mode==='counter'?co:ci),ho-(mode==='counter'?ci:co)),any:[hi,ho,co,ci].some(valid)};
}
function updateSim(){
 if(!simState)simState={hi:'',ci:'',vh:'',vc:'',U:''};
 const r=result(simMode),p=specValues(project.spec),pred=predict(Object.fromEntries(Object.entries(simState).map(([k,v])=>[k,N(v)])),simMode,p);
 sim3dData=pred?{valid:true,counter:simMode==='counter',hi:pred.hi,ci:pred.ci,vh:N(simState.vh),vc:N(simState.vc),U:N(simState.U),di:p.di,do:p.do,L:p.L,cp:p.cp,density:p.rho,out:{ho:pred.ho,co:pred.co,q:pred.q,lm:pred.lm}}:{valid:false,counter:simMode==='counter'};
 send3d();
 const ex=heatMeasured(simMode),out=pred||{},flip=(a,b)=>simMode==='counter'?[a,b]:[b,a];
 if(!pred&&!ex.any){E('sim-output').innerHTML='<div class="empty">유효한 시뮬레이션 조건을 입력하면 출구 온도와 예측 그래프가 표시됩니다.</div>';return}
 const c=flip(ex.co,ex.ci),pc=flip(out.co,out.ci),line=(a,b)=>[{x:0,y:a},{x:1,y:b}].filter(q=>valid(q.y));
 const series=[
 {label:'실험 온수',color:'#202124',connect:true,points:line(ex.hi,ex.ho)},{label:'실험 냉수',color:'#777777',shape:'triangle',connect:true,points:line(c[0],c[1])},
 {label:'예측 온수',color:'#CF5C28',connect:true,points:line(out.hi,out.ho)},{label:'예측 냉수',color:'#0057FF',shape:'triangle',connect:true,points:line(pc[0],pc[1])}
 ];
 E('sim-output').innerHTML='<div class="plot-grid"><figure>'+drawChart({series,xLabel:'온수 흐름 방향 (x/L)',yLabel:'온도 (°C)',xForce:[0,1,.25]})+'<figcaption class="note">끝점 비교이며 중간 구간 연결선은 안내선입니다.</figcaption></figure><div class="plot-side"><h2>실험 / 예측</h2><table class="result-table"><thead><tr><th>항목</th><th>실험</th><th>예측</th></tr></thead><tbody>'+[['온수 출구 (°C)','ho',fmtTemp],['냉수 출구 (°C)','co',fmtTemp],['전열량 (kW)','q',fmtQ],['LMTD (K)','lm',fmtTemp]].map(([t,k,f])=>'<tr><td>'+t+'</td><td>'+(valid(ex[k])?f(ex[k]):'—')+'</td><td>'+(valid(out[k])?f(out[k]):'—')+'</td></tr>').join('')+'</tbody></table>'+(pred?'':'<p class="note">설정 조건을 확인하면 예측값도 표시됩니다.</p>')+'</div></div>';
}
function renderExport(){E('workspace').innerHTML=header('내보내기')+groupTabs()+'<div class="export-list">'+[['원자료','전체 프로젝트의 측정값 · 원문 정밀도 유지','CSV 다운로드','raw-csv'],['계산 결과표','전체 실험의 계산 결과 · 표시 기준 적용','CSV 다운로드','results-csv'],['계산 과정','선택 그룹의 계산식 및 대입 과정','텍스트 복사','copy-formulas'],['계산 과정','선택 그룹의 계산식 및 대입 과정','TXT 다운로드','formula-txt'],['그래프','데이터 분석 화면에서 PNG / SVG 개별 내보내기','데이터 분석','page'],['프로젝트','프로젝트 전체 데이터 백업','JSON 백업','backup']].map(([t,n,b,a])=>'<div class="export-row"><div><strong>'+t+'</strong><p class="note">'+n+'</p></div>'+action(b,a,'',a==='page'?'data-page="graph"':'')+'</div>').join('')+'</div><p class="notice">한글·Word에서 붙여넣을 수 있는 평문 수식입니다. HWP 고유 편집 수식으로의 변환은 별도로 검증해야 합니다.</p>'}
function csvCell(v){let s=String(v??'');if(/^[=+@-]/.test(s)&&!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function csv(rows){return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')}
function rawCSV(){const rows=[['그룹','흐름','회차','온수 유량 (L/min)','냉수 유량 (L/min)','T1 (°C)','T2 (°C)','t1 (°C)','t2 (°C)']];project.groups.forEach(g=>Object.keys(MW).forEach(k=>{let m=g.modes[k];m.rows.forEach((r,i)=>rows.push([g.name,MW[k],i+1,m.hot,m.cold,...r]))}));exportFile(safeName(project.name)+'_raw.csv',csv(rows),'text/csv;charset=utf-8')}
function resultsCSV(){const rows=[['그룹','흐름',...cols.map(c=>c[1]+' ('+c[2]+')'),'상태']];project.groups.forEach(g=>Object.keys(MW).forEach(k=>{let r=result(k,g);rows.push([g.name,MW[k],...cols.map(([key,_,u,fmt])=>r.ok?fmt(r[key]):'—'),r.ok?'계산 가능':r.reason])}));exportFile(safeName(project.name)+'_results.csv',csv(rows),'text/csv;charset=utf-8')}
function formulaText(){const own=MODULES[project.module].formulaText;if(own)return own();returnproject.name+' / '+activeGroup().name+'\n대입값과 결과는 표시용 반올림(≈)을 적용하며 내부 계산은 원정밀도를 유지합니다.\n\n'+Object.keys(MW).map(k=>MW[k]+'\n'+formulaLines(k,result(k)).join('\n')).join('\n\n')}
async function copyFormula(){const t=formulaText();try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(t);else{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();const ok=document.execCommand('copy');a.remove();if(!ok)throw Error()}notify('계산식을 복사했습니다.')}catch(e){exportFile(safeName(project.name)+'_formulas.txt',t);notify('복사를 사용할 수 없어 TXT로 저장했습니다.')}}
/* Every table on screen as tab-separated text, ready to paste into a spreadsheet or document. */
async function copyTables(){
 const t=[...document.querySelectorAll('#workspace table')].map(tb=>[...tb.rows].map(r=>[...r.cells].filter(c=>!c.classList.contains('row-del')).map(c=>(c.querySelector('input,select')?.value??c.innerText).replace(/\s+/g,' ').trim()).join('\t')).join('\n')).join('\n\n');
 if(!t){notify('복사할 표가 없습니다.');return}
 try{await navigator.clipboard.writeText(t);notify('표를 복사했습니다.')}catch(e){exportFile(safeName(project.name)+'_tables.tsv',t);notify('복사를 사용할 수 없어 파일로 저장했습니다.')}
}
function graphExport(png){if(!activePlot){notify('내보낼 그래프가 없습니다.');return}const svg=activePlot.replace('viewBox="0 0 660 330"','width="660" height="330" viewBox="0 0 660 330"').replace('<rect','<style>text{font-family:Arial,sans-serif;font-size:12px;fill:#202124}.axis-title{font-size:13px}</style><rect');const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'});let name=safeName(project.name)+'_graph';if(!png){exportFile(name+'.svg',blob);return}let url=URL.createObjectURL(blob),img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=1320;c.height=660;let ctx=c.getContext('2d');ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,660,330);ctx.drawImage(img,0,0);c.toBlob(b=>{if(b)exportFile(name+'.png',b,'image/png');else notify('PNG 생성에 실패했습니다.');URL.revokeObjectURL(url)},'image/png')};img.onerror=()=>{URL.revokeObjectURL(url);notify('PNG 생성에 실패했습니다. SVG로 저장하세요.')};img.src=url}
function askGroup(){showDialog('<h2>비교 데이터 추가</h2><label for="group-name">그룹 이름</label><input id="group-name" class="text" value="'+esc('데이터 '+(project.groups.length+1))+'" maxlength="60"><div class="actions">'+action('취소','close','quiet')+action('추가','create-group','primary')+'</div>');E('group-name').focus();E('group-name').select()}
function loadExample(){
 const p=specValues(project.spec)||specValues(DEFAULTS);
 const make=key=>{const o={hi:60,ci:25,vh:4,vc:6,U:900},r=predict(o,key,p),row=[o.hi,r.ho,r.co,o.ci].map(v=>v.toFixed(1));return {hot:String(o.vh),cold:String(o.vc),rows:[0,1,2].map(()=>row.slice())}};
 const g=blankGroup('모의 데이터');g.modes={counter:make('counter'),parallel:make('parallel')};simState=null;
 addSimulated([g],q=>Object.values(q.modes).every(m=>m.hot===''&&m.cold===''&&m.rows.every(r=>r.every(v=>v===''))));
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;
 const own=project&&MODULES[project.module].actions?.[a];if(own){own(b);return}
 switch(a){
  case 'new':newProject();break;case 'choose':chooseModule(b.dataset.module);break;case 'choose-back':E('dialog').close();newProject();break;case 'close':E('dialog').close();break;case 'create':createProject();break;case 'open':openProject(b.dataset.id);break;case 'home':home();break;case 'backup':backup();break;case 'delete-id':{let p=projects.find(p=>p.id===b.dataset.id);if(p)showDialog('<h2>실험 삭제</h2><p>'+esc(p.name)+' ('+esc(p.updated.slice(0,10))+')</p><p class="muted">삭제하면 되돌릴 수 없습니다. 필요하면 먼저 백업하세요.</p><div class="actions">'+action('취소','close','quiet')+action('삭제','confirm-delete','primary','data-id="'+esc(p.id)+'"')+'</div>');break}case 'confirm-delete':projects=projects.filter(p=>p.id!==b.dataset.id);E('dialog').close();save();render();break;case 'backup-id':{let p=projects.find(p=>p.id===b.dataset.id);if(p)exportFile(backupName(p),JSON.stringify(p,null,2),'application/json');break}
  case 'copy-tables':copyTables();break;
  case 'import':E('import-file').click();break;case 'collapse':document.body.classList.toggle('collapsed');break;
  case 'page':page=b.dataset.page;if(page==='sim'){/* the simulator always opens on the first data tab and first choice */simState=null;groupIndex=0;simMode='counter';adSim.pick=0;adSim.model='langmuir'}render();window.scrollTo(0,0);break;
  case 'group':groupIndex=Number(b.dataset.index);simState=null;render();break;
  case 'add-group':askGroup();break;case 'create-group':{let name=E('group-name').value.trim();if(!name)return;project.groups.push(blankGroup(name));groupIndex=project.groups.length-1;E('dialog').close();simState=null;save();render();break}
  case 'delete-group':{const i=Number(b.dataset.index??groupIndex);if(project.groups.length>1&&project.groups[i]&&confirm('‘'+project.groups[i].name+'’ 데이터를 삭제할까요?')){project.groups.splice(i,1);if(i<=groupIndex)groupIndex=Math.max(0,groupIndex-1);simState=null;save();render()}}break;
  case 'sample':loadExample();break;case 'clear':if(confirm('선택 그룹 측정값을 비울까요? 장치 규격은 유지합니다.')){activeGroup().modes={counter:blankMode(),parallel:blankMode()};activeGroup().name=activeGroup().name.startsWith('모의')?'데이터 '+(groupIndex+1):activeGroup().name.replace(' (예시)','');save();render()}break;
  case 'add-row':{let mode=b.dataset.mode,m=activeGroup().modes[mode];if(m.rows.length>=200){notify('회차는 최대 200개까지 지원합니다.');break}m.rows.push(['','','','']);save();render();document.querySelector('[data-mode="'+mode+'"][data-row="'+(m.rows.length-1)+'"][data-col="0"]').focus();break}
  case 'remove-row':{let m=activeGroup().modes[b.dataset.mode];if(m.rows.length>1&&confirm('마지막 회차를 삭제할까요?')){m.rows.pop();save();render()}break}
  case 'copy-formulas':copyFormula();break;case 'formula-txt':exportFile(safeName(project.name)+'_formulas.txt',formulaText());break;case 'raw-csv':rawCSV();break;case 'results-csv':resultsCSV();break;
  case 'graph-png':graphExport(true);break;case 'graph-svg':graphExport(false);break;case 'sim-reset':simState=null;if(project.simulations)delete project.simulations[activeGroup().id+'-'+simMode];save();renderSim();break;
 }
});
E('home-btn').addEventListener('click',home);
document.addEventListener('input',e=>{
 let t=e.target;if(!project)return;
 if(t.hasAttribute('data-spec')){project.spec[t.dataset.spec]=t.value;afterEdit()}
 else if(t.hasAttribute('data-flow')){const [mode,key]=t.dataset.flow.split('-');activeGroup().modes[mode][key]=t.value;afterEdit()}
 else if(t.hasAttribute('data-row')){activeGroup().modes[t.dataset.mode].rows[Number(t.dataset.row)][Number(t.dataset.col)]=t.value;afterEdit()}
 else if(t.hasAttribute('data-sim')){if(!simState)simState={};simState[t.dataset.sim]=t.value;project.simulations??={};project.simulations[activeGroup().id+'-'+simMode]=clone(simState);save();updateSim()}
});
document.addEventListener('change',e=>{
 let t=e.target;if(t.hasAttribute('data-display')){project.spec[t.dataset.display]=Number(t.value);afterEdit()}
 if(t.id==='chart-mode'){chartMode=t.value;graphControls();graphContent()}
 if(t.id==='profile-mode'){profileMode=t.value;graphContent()}
 if(t.id==='xmetric'){xMetric=t.value;graphContent()}if(t.id==='ymetric'){yMetric=t.value;graphContent()}if(t.id==='filter'){flowFilter=t.value;graphContent()}
 if(['chart-mode','profile-mode','xmetric','ymetric','filter'].includes(t.id))save()
});
document.addEventListener('change',e=>{
 const id=e.target.dataset?.pick;if(id===undefined||!project)return;
 if(e.target.checked)hiddenData.delete(id);else hiddenData.add(id);
 if(project.groups.every(g=>hiddenData.has(g.id))){hiddenData.delete(id);e.target.checked=true;return}
 render();
});
/* Editing any value of a simulated tab makes it the student's own, so the mock label goes. */
function dropMockLabel(e){
 const el=e.target;
 if(!project||(page!=='data'&&page!=='calc')||!el.matches?.('#workspace input:not([type=checkbox]), #workspace select'))return;
 if(el.id==='lin-unit'||['display','spec','kspec','lspec','aspec'].some(k=>k in el.dataset))return;
 const g=activeGroup(),old=g.name;if(!old.startsWith('모의'))return;
 const rest=old.replace(/^모의 데이터/,'').replace(/^모의/,'').trim();
 g.name=project.module==='adsorb'&&g.temp?(g.temp==='22'?'실온':g.temp+' ℃'):rest&&!rest.startsWith('(')?rest:'데이터 '+(groupIndex+1);
 for(const x of document.querySelectorAll('#workspace .group-tab, #workspace h2, #workspace h3'))if(x.textContent.includes(old))x.textContent=x.textContent.replace(old,g.name);
 save();
}
document.addEventListener('input',dropMockLabel,true);
document.addEventListener('paste',dropMockLabel,true);
document.addEventListener('focusin',e=>{if(e.target.matches('input[type=number]'))e.target.select()});
document.addEventListener('pointerup',e=>{if(e.target.matches('input[type=number]')&&document.activeElement===e.target){/* Preserve select-on-focus for mouse click. */if(e.target.dataset.fresh!=='1'){e.preventDefault();e.target.select();e.target.dataset.fresh='1'}}});
document.addEventListener('focusout',e=>{if(e.target.matches('input[type=number]'))delete e.target.dataset.fresh});
document.addEventListener('keydown',e=>{
 const t=e.target;if(e.key!=='Enter')return;
 if(t.id==='project-name'){e.preventDefault();createProject();return}
 if(t.id==='group-name'){e.preventDefault();E('dialog').querySelector('[data-action=create-group]').click();return}
 if(t.matches('[data-row]')){e.preventDefault();let next=document.querySelector('[data-mode="'+t.dataset.mode+'"][data-row="'+(Number(t.dataset.row)+1)+'"][data-col="'+t.dataset.col+'"]');if(next)next.focus();else t.blur()}
 else if(t.matches('input[type=number]')){e.preventDefault();let list=[...document.querySelectorAll('input[type=number]')].filter(x=>x.offsetParent!==null);list[list.indexOf(t)+1]?.focus()}
});
document.addEventListener('paste',e=>{
 const t=e.target;if(!t.matches('[data-row]'))return;const text=e.clipboardData.getData('text/plain');if(!/[\t\n\r]/.test(text))return;
 e.preventDefault();let rows=text.trimEnd().split(/\r?\n/).map(r=>r.split('\t'));let m=activeGroup().modes[t.dataset.mode],r0=Number(t.dataset.row),c0=Number(t.dataset.col);
 if(rows.length+r0>200||rows.some(r=>r.length+c0>4||r.some(v=>v.trim()!==''&&!valid(N(v))))){notify('붙여넣기 범위 또는 숫자를 확인하세요.');return}
 while(m.rows.length<r0+rows.length)m.rows.push(['','','','']);rows.forEach((r,i)=>r.forEach((v,j)=>m.rows[r0+i][c0+j]=v.trim()));save();render();notify('측정값을 붙여넣었습니다.');
});
E('import-file').addEventListener('change',async e=>{let file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>2e6)throw Error();let p=safeProject(JSON.parse(await file.text()));if(!p)throw Error();if(projects.some(q=>q.id===p.id)){p.id=uid();p.name+=' (복원)'}projects.push(p);openProject(p.id);save();notify('프로젝트를 불러왔습니다.')}catch(e){notify('지원하는 LAP MATE 백업 파일이 아닙니다.')}});
/* Number boxes are one digit wider than their value (12.2 takes the room of 12.23). */
function fitInput(el){if(el.validity.badInput)return;el.style.width='calc('+(Math.max(el.value.length,3)+1)+'ch + 10px)'}
function fitInputs(){document.querySelectorAll('input[type=number]').forEach(fitInput)}
document.addEventListener('input',e=>{if(e.target.matches('input[type=number]'))fitInput(e.target)});
new MutationObserver(fitInputs).observe(document.body,{childList:true,subtree:true});
render();
fitInputs();

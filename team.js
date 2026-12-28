'use strict';
/* 조별 비교 pages (2·4·7주차). Loaded after the modules and before script.js; helpers are used at run time. */

/* ── 4주차: 다른 조는 유량 조건별 결과(q, ΔTm, U)만 받았으므로 그 값을 그대로 적는다. ── */
/* [조, 온수, 냉수, 향류 q, ΔTm, U, 병류 q, ΔTm, U] — 4주차 결과보고서의 다른 조 결과 */
const TEAM_HEAT_SAMPLE=[
 ['2조','6','6','1462.94','29.36','700.81','1671.93','28.48','825.67'],
 ['3조','6','4','2063','28.83','1007.85','2160.2','28.71','1059.75'],
 ['4조','4','4','1864.43','28.49','921.80','1958.14','28.43','970.08'],
 ['5조','6','8','2020.25','24.31','1168.88','2229.23','23.36','1342.37'],
 ['6조','8','6','2261.25','25.72','1236.64','2143.41','28.53','1058.14'],
 ['7조','8','8','2153.79','22.85','1327.57','2321.62','22.90','1427.90']
];
let teamMode='counter';
const teamRows=()=>Array.isArray(project.team)?project.team:(project.team=[]);
const teamHeatSafe=raw=>Array.isArray(raw)?raw.slice(0,60).map(r=>Array.from({length:9},(_,j)=>typeof r?.[j]==='string'?r[j].slice(0,20):'')):[];
function teamHeatOurs(){
 return project.groups.map(g=>{const r=result(teamMode,g);return r.ok?{name:g.name.replace(' (예시)',''),hot:r.vh,cold:r.vc,q:r.q,lm:r.lm,U:r.U}:null}).filter(Boolean);
}
function teamHeatChart(){
 const o=teamMode==='counter'?3:6;
 const list=[...teamHeatOurs().map(d=>({name:'우리 '+d.hot+'/'+d.cold,flow:d.hot+d.cold,hot:d.hot,value:d.U})),
  ...teamRows().map(r=>({name:(r[0]||'?')+' '+r[1]+'/'+r[2],flow:N(r[1])+N(r[2]),hot:N(r[1]),value:N(r[o+2])}))]
  .filter(d=>valid(d.value)&&valid(d.flow)).sort((a,b)=>a.flow-b.flow||a.hot-b.hot);
 E('team-chart').innerHTML=list.length?'<figure class="lin-figure">'+linBars(list,'총괄전열계수 U (W/(m²·K))')+'<figcaption class="note">전체 유량(온수 + 냉수)이 작은 조부터 큰 조 순서 · 이름 옆 숫자는 온수/냉수 유량 (L/min)</figcaption></figure>':'<div class="empty">비교할 값이 있으면 그래프가 표시됩니다.</div>';
}
function teamHeatPage(){
 const o=teamMode==='counter'?3:6,rows=teamRows();
 const cell=(r,i,j,type)=>'<td><input class="cell" '+(type==='text'?'type="text"':'type="number" step="any"')+' data-trow="'+i+'" data-tcol="'+j+'" value="'+esc(r[j]??'')+'" aria-label="'+(i+1)+'행"></td>';
 const ours=teamHeatOurs().map(d=>'<tr class="mean"><td>우리 조'+(project.groups.length>1?'<br><span class="note">'+esc(d.name)+'</span>':'')+'</td><td>'+d.hot+'</td><td>'+d.cold+'</td><td>'+d.q.toFixed(0)+'</td><td>'+d.lm.toFixed(2)+'</td><td>'+d.U.toFixed(1)+'</td></tr>').join('');
 E('workspace').innerHTML=header('조별 비교',action('다른 조 예시값 불러오기','team-sample'))+
 '<div class="group-tabs">'+Object.keys(MW).map(k=>action(MW[k],'team-mode','group-tab','data-mode="'+k+'" aria-pressed="'+(teamMode===k)+'"')).join('')+'</div>'+
 '<div id="team-chart"></div>'+
 '<div class="data-wrap lin-gap"><table class="data-table kit-table"><thead><tr><th>조</th><th>온수<span>L/min</span></th><th>냉수<span>L/min</span></th><th>전열량 q<span>W</span></th><th>ΔTm<span>K</span></th><th>U<span>W/(m²·K)</span></th></tr></thead><tbody>'+ours+
 rows.map((r,i)=>'<tr>'+cell(r,i,0,'text')+cell(r,i,1)+cell(r,i,2)+cell(r,i,o)+cell(r,i,o+1)+cell(r,i,o+2)+'</tr>').join('')+'</tbody></table></div>'+
 '<div class="input-foot"><button class="quiet" data-action="team-add">+ 조 추가</button><button class="quiet" data-action="team-remove" '+(rows.length?'':'disabled')+'>마지막 조 삭제</button></div>';
 teamHeatChart();
}
const TEAM_HEAT_ACTIONS={
 'team-mode':b=>{teamMode=b.dataset.mode;render()},
 'team-add':()=>{if(teamRows().length>=60)return;teamRows().push(Array(9).fill(''));save();render()},
 'team-remove':()=>{if(teamRows().length&&confirm('마지막 조를 삭제할까요?')){teamRows().pop();save();render()}},
 'team-sample':()=>{if(teamRows().length&&!confirm('다른 조 값을 예시값으로 교체할까요?'))return;project.team=TEAM_HEAT_SAMPLE.map(r=>r.slice());save();render()}
};

/* ── 2주차: 조마다 금속 하나를 맡았으므로 금속 탭의 결과를 조별로 모아 본다. ── */
function teamLinTable(){
 const data=project.groups.map((g,i)=>{const r=linNow(g),ref=LIN_MATERIALS[g.material][1];return {g,i,r,ref,metal:LIN_MATERIALS[g.material][0],k:r.ok?r.kSI:NaN}})
  .sort((a,b)=>LIN_ORDER.indexOf(a.g.material)-LIN_ORDER.indexOf(b.g.material));
 E('team-chart').innerHTML='<figure class="lin-figure">'+linBars(data.map(d=>({name:(d.g.team?d.g.team+' ':'')+d.metal,value:d.k})),'실험 k (W/(m·K))')+'</figure>';
 return data;
}
function teamLinPage(){
 E('workspace').innerHTML=header('조별 비교')+'<div id="team-chart"></div><div id="team-table"></div>';
 const data=teamLinTable();
 E('team-table').innerHTML='<div class="data-wrap lin-gap"><table class="data-table kit-table"><thead><tr><th>담당 조</th><th>금속</th><th>Δt<sub>a</sub><span>°C</span></th><th>Δt<sub>b</sub><span>°C</span></th><th>실험 k<span>W/(m·K)</span></th><th>문헌값<span>W/(m·K)</span></th><th>오차율<span>%</span></th></tr></thead><tbody>'+
 data.map(d=>'<tr><td><input class="cell kit-text" type="text" data-tlabel="'+d.i+'" value="'+esc(d.g.team||'')+'" placeholder="조" aria-label="'+d.metal+' 담당 조"></td><td>'+d.metal+'</td><td>'+linNum(d.r.dta)+'</td><td>'+linNum(d.r.dtb)+'</td><td>'+(d.r.ok?sig(d.k):'—')+'</td><td>'+d.ref+'</td><td>'+(d.r.ok?(Math.abs(d.k-d.ref)/d.ref*100).toFixed(1):'—')+'</td></tr>').join('')+'</tbody></table></div>'+
 '<h2 class="lin-title lin-gap">열전도율 순서</h2><dl class="lin-rank">'+[['실험','k'],['문헌','ref']].map(([t,key])=>'<div><dt>'+t+'</dt><dd>'+linRank(linMetals(),key)+'</dd></div>').join('')+'</dl>';
}
LINEAR.pages.team=teamLinPage;

/* ── 7주차: 다른 조의 기체 확산계수 ── */
function teamKitPage(){
 const def=kitDef(),g=activeGroup();
 E('workspace').innerHTML=header('조별 비교')+groupTabs()+'<div id="team-chart"></div>'+def.tables.filter(t=>t.page==='team').map(tb=>kitTable(tb,g)).join('');
 teamKitChart();
}
function teamKitChart(){
 const def=kitDef(),out=def.chart(def.teamChart,project.groups.map(g=>({g,r:kitCalc(g)})),project.spec,{g:activeGroup(),r:kitCalc()});
 E('team-chart').innerHTML='<figure class="lin-figure">'+out.svg+(out.note?'<figcaption class="note">'+esc(out.note)+'</figcaption>':'')+'</figure>';
}

document.addEventListener('input',e=>{
 const t=e.target;if(!project||page!=='team')return;
 if(t.dataset.trow!==undefined){teamRows()[Number(t.dataset.trow)][Number(t.dataset.tcol)]=t.value;save();teamHeatChart()}
 else if(t.dataset.tlabel!==undefined){project.groups[Number(t.dataset.tlabel)].team=t.value.slice(0,20);save();teamLinTable()}
 else if(t.dataset.ktable!==undefined)teamKitChart();
});

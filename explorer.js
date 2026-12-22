'use strict';
const GROUPS = {
  sales:       {name:'営業・パートナー', compact:'営業・提携', color:'#78b3ff', mid:'#315faa', dark:'#223e74'},
  solutions:   {name:'技術導入・顧客支援', compact:'技術導入・支援', color:'#6adcca', mid:'#227e80', dark:'#174b55'},
  admin:       {name:'事務・人事・法務', compact:'事務・人事・法務', color:'#ffbc87', mid:'#aa684a', dark:'#693c39'},
  product:     {name:'プロダクト・マーケ', compact:'製品企画・マーケ', color:'#e3a4ff', mid:'#8952a7', dark:'#503266'},
  research:    {name:'研究・データ分析', compact:'研究・データ分析', color:'#ff97bb', mid:'#ac537a', dark:'#642e51'},
  engineering: {name:'開発・インフラ', compact:'開発・インフラ', color:'#a6a5ff', mid:'#6762b2', dark:'#3a3874'},
  strategy:    {name:'事業企画・運営', compact:'事業企画・運営', color:'#ebd37f', mid:'#948350', dark:'#5b4d37'}
};
const smallMap=matchMedia('(max-width:700px)');
const mobileSheet=matchMedia('(max-width:790px)');
let group='', view='map', pendingFocus=false;
const inspector=$('#inspector');
const groupPageSize = 24;
let groupPage = 1;
let explorerScope = '';
const aggregatedMap = () => !!company && (isUS || companyJobs[company].length > 140);
function groupPageRows(rows) {
  const pages=Math.max(1,Math.ceil(rows.length/groupPageSize));
  groupPage=Math.min(groupPage,pages);
  return rows.slice((groupPage-1)*groupPageSize,groupPage*groupPageSize);
}
function groupPager(total) {
  const pages=Math.ceil(total/groupPageSize);
  if(pages<=1) return '';
  return '<div class="group-pager"><button type="button" data-group-page="'+(groupPage-1)+'" '+(groupPage===1?'disabled':'')+'>前へ</button><span>'+groupPage+' / '+pages+' ページ</span><button type="button" data-group-page="'+(groupPage+1)+'" '+(groupPage===pages?'disabled':'')+'>次へ</button></div>';
}


function searchMatch(j){
  const terms=normalized(query.trim()).split(/\s+/).filter(Boolean);
  return terms.every(word=>searchable.get(j.id).includes(word));
}
function companyMatches(){
  return (companyJobs[company]||[]).filter(j=>(!group||j.group===group)&&searchMatch(j));
}
function mapHash(c='',g='',id=''){
  if(!c) return '#map';
  const params=new URLSearchParams();
  if(g) params.set('group',g);
  if(id) params.set('job',id);
  const tail=params.toString();
  return '#map/'+c+(tail?'?'+tail:'');
}
function selectMap(c='',g='',id='',options={}){
  const hash=mapHash(c,g,id);
  if(options.clearSearch){query='';$('#query').value='';$('#mapQuery').value=''}
  if(location.hash!==hash) history.pushState(null,'',hash);
  updateRoute(options.scroll||'stay');
}
function updateRoute(scroll='auto'){
  const [path,paramsText='']=location.hash.slice(1).split('?');
  const parts=path.split('/'), params=new URLSearchParams(paramsText);
  view=['ranking','profile','compare','saved'].includes(parts[0])?parts[0]:'map';
  let nextCompany=view==='map'&&Object.hasOwn(COMP,parts[1])?parts[1]:'';
  // Old Google job links also resolve after splitting out DeepMind.
  const linked=INDEX.get(params.get('job'));
  if (linked && ['google','deepmind'].includes(nextCompany) && isGoogle(linked) && nextCompany!==linked.company) {
    nextCompany=linked.company;
    history.replaceState(history.state,'',mapHash(nextCompany,params.get('group')||'',linked.id));
  }
  if(nextCompany!==company){query='';$('#query').value='';$('#mapQuery').value='';page=1}
  company=nextCompany;
  for (const [id,region] of [['regionUS','us'],['regionJP','jp']]){
    $('#'+id).href='?region='+region+mapHash(company);
  }
  group=company&&Object.hasOwn(GROUPS,params.get('group'))&&companyJobs[company].some(j=>j.group===params.get('group'))?params.get('group'):'';
  if (explorerScope !== company + '/' + group) {
    groupPage=1;
    explorerScope=company + '/' + group;
  }
  const nextJob=INDEX.get(params.get('job'));
  activeJob=nextJob&&nextJob.company===company&&(!group||group===nextJob.group)?nextJob.id:null;
  category=group?GROUPS[group].name:'';
  const options=company?[...new Set(companyJobs[company].map(j=>j.cat))]:catList;
  $('#category').innerHTML='<option value="">すべての職種</option>'+options.map(c=>'<option>'+esc(c)+'</option>').join('');
  $('#category').value=category;
  for(const id of ['map','ranking','profile','compare','saved']) $('#'+id).hidden=id!==view;
  for(const [id,v] of [['navMap','map'],['navRanking','ranking'],['navProfile','profile'],['navCompare','compare'],['navSaved','saved']]){
    const a=$('#'+id);a.classList.toggle('active',view===v);
    if(view===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  applyMobileDetail();
  if(view==='map'){renderList();renderExplorer()}else if(view==='ranking'){renderRanking()}else if(view==='saved'){renderSaved()}else if(view==='compare'){renderComparison()}else{$('#profileTopics').innerHTML=fitTopics.map(([label,,profile])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(profile)+'</dd></div>').join('')}
  if(scroll==='explorer') $('#explorer').scrollIntoView({block:'start',behavior:'instant'});
  else if(scroll==='auto'&&path==='listing') requestAnimationFrame(()=>$('#listing').scrollIntoView());
  else if(scroll==='auto'&&(!company||view!=='map')) window.scrollTo({top:0,behavior:'instant'});
}
function fmtColor(g){return 'style="--g:'+g.color+';--gm:'+g.mid+';--gd:'+g.dark+'"'}
function defs(){
  return Object.entries(GROUPS).map(([k,g])=>'<radialGradient id="ball-'+k+'" cx="31%" cy="23%" r="90%"><stop offset="0" stop-color="'+g.color+'"/><stop offset=".32" stop-color="'+g.mid+'"/><stop offset="1" stop-color="'+g.dark+'"/></radialGradient>').join('');
}
// Find a compact hexagonal packing inside the circle, reserving space for the group title and count.
function packSeats(n,r){
  const fits=step=>{
    const cells=[],yStart=-r*.36,yEnd=r-4;
    for(let row=0;row<100;row++){
      const y=yStart+step*.47+row*step*.865;
      if(y>yEnd)break;
      for(let col=-20;col<=20;col++){
        const x=(col+(row%2)*.5)*step;
        if(Math.hypot(x,y)+step*.45<=r-4)cells.push({x,y});
      }
    }
    return cells;
  };
  let lo=r*.025,hi=r*.83;
  for(let k=0;k<20;k++){const step=(lo+hi)/2;if(fits(step).length>=n)lo=step;else hi=step}
  const cells=fits(lo).sort((a,b)=>Math.hypot(a.x,a.y-r*.16)-Math.hypot(b.x,b.y-r*.16)).slice(0,n)
      .sort((a,b)=>a.y-b.y||a.x-b.x);
  return {cells,radius:Math.min(lo*.415,r*.32)};
}
function bubbleGroup(key,geom,rows){
  const [cx,cy,r]=geom, g=GROUPS[key];
  const matching=query.trim()?rows.filter(searchMatch).length:rows.length;
  if(aggregatedMap()){
    const count=query.trim()?matching+' / '+rows.length+'件':rows.length+'件';
    const titleSize=Math.min(19,r*1.6/g.compact.length);
    return '<g transform="translate('+cx+' '+cy+')" class="cluster '+(!matching?'no-matches':'')+'" '+fmtColor(g)+'><g class="group-hit aggregate-hit" data-group="'+key+'" role="button" tabindex="0" aria-label="'+g.name+' '+count+'を表示"><title>'+g.name+'の求人を見る</title><circle class="aggregate-ball" r="'+r+'" fill="url(#ball-'+key+')" stroke="'+g.color+'"/><text class="group-name" y="-3" font-size="'+titleSize+'">'+g.compact+'</text><text class="group-total" y="'+(titleSize*1.5)+'" font-size="'+Math.min(24,r*.25)+'">'+count+'</text></g></g>';
  }
  const {cells,radius}=packSeats(rows.length,r);
  const labelSize=Math.min(16.5,r*1.35/g.compact.length);
  const countLabel=query.trim()?matching+' / '+rows.length+'件':rows.length+'件';
  const nodes=rows.map((j,i)=>{
    const cell=cells[i],hit=searchMatch(j);
    const name=esc(fitLabel(j)+' · '+j.short+' — '+j.title);
    return '<g class="jobdot '+(j.id===activeJob?'picked ':'')+(hit?'':'muted')+'" transform="translate('+cell.x+' '+cell.y+')" '+(hit?'data-job="'+j.id+'" role="button" tabindex="0" aria-label="'+name+'"':'aria-hidden="true"')+'><title>'+name+'</title><circle class="selection-ring" r="'+(radius+2.1)+'"/><circle class="orb-surface" r="'+radius+'" fill="url(#ball-'+key+')" stroke="'+g.color+'"/><text class="dot-number" y=".34em" font-size="'+Math.min(15,radius*.93)+'">'+j.num+'</text></g>';
  }).join('');
  return '<g class="cluster '+(!matching?'no-matches':'')+'" '+fmtColor(g)+' transform="translate('+cx+' '+cy+')"><g class="group-hit" data-group="'+key+'" role="button" tabindex="0" aria-label="'+g.name+' '+rows.length+'件を拡大"><title>'+g.name+'を拡大</title><circle class="group-bound" r="'+r+'"/><text class="group-name" y="'+(-r*.55)+'" font-size="'+labelSize+'">'+g.compact+'</text><text class="group-total" y="'+(-r*.55+labelSize+3)+'" font-size="'+Math.max(10,labelSize*.83)+'">'+countLabel+'</text></g>'+nodes+'</g>';
}
function companyChart(){
  const narrow=smallMap.matches,layout=(CLUSTERS[company]||CLUSTERS.google)[narrow?'narrow':'wide'];
  const viewBox=narrow?'0 0 420 510':'0 0 780 416';
  const keys=Object.keys(GROUPS).filter(key=>companyJobs[company].some(j=>j.group===key));
  if (!keys.length) return '<div class="empty">この地域の掲載はありません。<br><a class="profile-link" href="'+esc(COMP[company].url)+'" target="_blank" rel="noopener noreferrer">公式で確認 ↗</a></div>';
  if (keys.length===1) {
    const geom=narrow?[210,255,179]:[390,208,178];
    return '<svg class="cluster-svg" viewBox="'+viewBox+'" aria-label="'+COMP[company].name+'の職種別求人マップ"><defs>'+defs()+'</defs>'+bubbleGroup(keys[0],geom,companyJobs[company])+'</svg>';
  }
  let slots=keys.every(key=>layout[key])?layout:CLUSTERS.google[narrow?'narrow':'wide'];
  if(aggregatedMap() || company==='deepmind'){
    // Reassign the available disjoint circles so the largest category always has the largest footprint.
    const space=Object.values(CLUSTERS.google[narrow?'narrow':'wide']).sort((a,b)=>b[2]-a[2]);
    const order=keys.slice().sort((a,b)=>companyJobs[company].filter(j=>j.group===b).length-companyJobs[company].filter(j=>j.group===a).length);
    slots=Object.fromEntries(order.map((k,i)=>[k,space[i]]));
  }
  const html=Object.entries(slots).filter(([key])=>keys.includes(key)).map(([key,geom])=>bubbleGroup(key,geom,companyJobs[company].filter(j=>j.group===key))).join('');
  return '<svg class="cluster-svg" viewBox="'+viewBox+'" aria-label="'+COMP[company].name+'の職種別求人マップ"><defs>'+defs()+'</defs>'+html+'</svg>';
}
function categoryChart(){
  const rows=companyMatches(), g=GROUPS[group];
  if(!rows.length)return '<div class="empty">この職種に一致する求人がありません。</div>';
  return '<div class="zoom-nodes '+(rows.length<=9?'compact-nodes':'')+'" '+fmtColor(g)+'>' + groupPageRows(rows).map(j=>'<button type="button" class="large-node '+(j.id===activeJob?'picked':'')+'" data-job="'+j.id+'" title="'+esc(j.title+' · '+fitLabel(j))+'" aria-label="'+esc(j.title+' · '+fitLabel(j))+'"><span>志向 '+assessFit(j).score+'%</span><strong>'+esc(j.short)+'</strong><span>要件 '+(assessRequirements(j).must.rate===null?'—':assessRequirements(j).must.rate+'%')+'</span></button>').join('')+'</div>'+groupPager(rows.length);
}
function showExplorerMap(){
  $('#mapTools').hidden=!company;
  const plot=$('#plot'), explorer=$('#explorer');
  explorer.classList.toggle('drilled',!!company);explorer.classList.toggle('has-job',!!activeJob);
  plot.className='plot'+(company?(group?' zoom-view':' grouping'):'');
  $('#mapTitle').innerHTML=icon('orbit')+(!company?'企業・組織別の求人':esc(COMP[company].name)+'<span class="heading-divider">/</span>'+(group?GROUPS[group].name:'職種別の求人'));
  if(!company){
    renderCompanyBubbles();
    $('#mapFoot').innerHTML='<span><b class="ring"></b>件数に応じて円を拡大（表示サイズに上下限あり）</span><span>'+icon('cursor')+'円を選んで職種を表示</span>';
    return;
  }
  $('#crumbs').innerHTML='<button data-company="">全企業</button>'+icon('chev')+(group?'<button data-company="'+company+'">'+COMP[company].name+'</button>'+icon('chev')+'<strong>'+GROUPS[group].name+'</strong>':'<strong>'+COMP[company].name+'</strong>');
  $('#mapQuery').value=query;
  plot.innerHTML=group?categoryChart():companyChart();
  $('#mapFoot').innerHTML='<span><b class="ring"></b>'+(group?'丸を選ぶと求人詳細':aggregatedMap()?'円は職種、数字は求人数':'点線は職種、番号の丸は求人1件')+'</span><span id="hoverHint">'+(group?'志向合致率と要件充足率':aggregatedMap()?'円を選んで職種の求人を表示':'職種名で拡大・丸で詳細')+'</span>';
}
function jobLinkRow(j){
  return '<button type="button" class="side-row" data-job="'+j.id+'">'+scoreBadge(j)+'<span><strong>'+esc(j.short)+'</strong><small>'+esc(j.title)+'</small><small>'+esc(j.cat)+'</small></span>'+icon('chev')+'</button>';
}
function sideDirectory(){
  const rows=companyMatches();
  const heading=group?GROUPS[group].name:'全職種';
  const html=groupPageRows(rows).map(jobLinkRow).join('');
  return '<div class="ins-header"><div class="companyline">'+logo(company)+'<div><small>'+COMP[company].name+' · '+esc(heading)+'</small><h2>志向合致率順 <em>'+rows.length+'件</em></h2></div></div></div><div class="ins-scroll" id="sideDirectory">'+(html||'<div class="empty">条件に一致する求人はありません。</div>')+groupPager(rows.length)+'</div>';
}
function detailContent(j){
  const g=GROUPS[j.group],pay=j.pay,status=pay?.status;
  const payText=pay?.text||areaLabel+'勤務向けの金額は未確認';
  const payLabel=status==='disclosed'?'掲載あり':status==='unlisted'?'金額の記載なし':'未確認';
  return '<div class="ins-header ins-detail-header"><div class="companyline">'+logo(j.company)+'<div><small>'+COMP[j.company].name+'</small><b>求人詳細 <em>#'+j.num+'</em></b></div></div>'+scoreBadge(j)+'<button class="close" data-detail-back aria-label="求人一覧に戻る" title="求人一覧に戻る">'+icon('close')+'</button></div><div class="ins-scroll detail-inner" tabindex="0"><span class="detail-group" '+fmtColor(g)+'><i></i>'+j.cat+'</span><h2 id="roleHeading" tabindex="-1">'+esc(j.short)+'</h2><p class="official-title">'+esc(j.title)+'</p><div class="meta">'+icon('pin')+esc(j.place)+(j.detailChecked?' · 求人票確認 '+esc(j.detailChecked):'')+(j.also?' ほか':'')+'</div>'+fitDetail(j)+'<section class="salary '+(status==='disclosed'?'disclosed':'')+'"><div><span class="yen">'+(isUS?'$':'¥')+'</span><h3>年収・報酬</h3><em>'+payLabel+'</em></div><p>'+esc(payText)+'</p></section>'+section('仕事内容',j.work)+section('応募対象',j.elig)+section(isGoogle(j)?'主な必須条件':'主な応募条件・求める経験',j.must)+section('経験年数・レベルの記載',j.experience)+section('主な歓迎条件',j.plus)+(j.officialText?'<details class="dtSection"><summary>照合に使った公式原文</summary>'+listBody(j.officialText)+'</details>':'')+(isUS && j.originalFields?.length?'<p class="dtSection"><a class="bodylink" href="https://translate.google.com/translate?sl=en&amp;tl=ja&amp;u='+encodeURIComponent(j.url)+'" target="_blank" rel="noopener noreferrer">公式求人を日本語訳で読む</a></p>':'')+(j.automaticText?section('翻訳について',j.originalFields?.length?'一部は公式の原文です。':'募集内容を自動翻訳しています。応募時は公式の募集要項もご確認ください。'):'')+(focus[j.id]&&!j.automaticText?section('応募準備のポイント',focus[j.id][1]):'')+'</div><div class="side-actions"><button class="outline" data-save="'+j.id+'" aria-pressed="'+saved.has(j.id)+'">'+icon('bookmark')+(saved.has(j.id)?'保存済み':'保存')+'</button><a class="action" href="'+esc(j.url)+'" rel="noopener noreferrer" target="_blank">公式の募集要項へ '+icon('external')+'</a></div>';
}
function renderInspector(){
  inspector.classList.toggle('overview',!company);
  inspector.classList.toggle('role-detail',!!activeJob);
  if(!company){inspector.innerHTML='<div class="cardhead"><h2>'+icon('spark')+'Google の注目求人</h2></div><p class="caption">DeepMind を含む志向合致率の上位5件</p><div id="picks">'+picksHTML()+'</div><a class="compLink" href="#ranking">2つの合致率で求人を比べる '+icon('arrow')+'</a>';return}
  inspector.innerHTML=activeJob?detailContent(INDEX.get(activeJob)):sideDirectory();
}
function renderExplorer(){showExplorerMap();renderInspector()}
function selectJob(id,source){
  const j=INDEX.get(id); if(!j)return;
  const rankingOrigin=view==='ranking'?location.hash:null;
  const fromElsewhere=view!=='map'||!source.closest('#explorer');
  selectMap(j.company,company===j.company?group:'',j.id,{scroll:fromElsewhere?'explorer':'stay'});
  if(rankingOrigin) history.replaceState({rankingOrigin},'');
  $('#announcement').textContent=j.short+'の詳細を表示しました';
  if(mobileSheet.matches||fromElsewhere||pendingFocus)$('#roleHeading')?.focus({preventScroll:true});
}
function applyMobileDetail(){
  const overlay=mobileSheet.matches&&!!activeJob&&view==='map';
  document.body.classList.toggle('show-detail',overlay);
  for(const sel of ['header','#jobSync','#map>.region-switch','#map>.intro','.priority-links','#explorer>.mapcard','#listing','footer']){
    $(sel).inert=overlay;
  }
  const updates=document.querySelector('.market-updates'); if(updates) updates.inert=overlay;
  $('#detailShade').hidden=!overlay;
  if(overlay){inspector.setAttribute('role','dialog');inspector.setAttribute('aria-modal','true')}
  else{inspector.removeAttribute('role');inspector.removeAttribute('aria-modal')}
}
function toggleSaved(id,b){
  if(saved.has(id))saved.delete(id);else saved.add(id);
  let persisted=true;
  try{localStorage.setItem(bookmarkKey,JSON.stringify([...saved]))}catch{persisted=false}
  $('#announcement').textContent=persisted?(saved.has(id)?'求人を保存しました':'保存を解除しました'):'この画面でのみ保存しました';
  renderSaved();renderList();
  if(view==='ranking') renderRanking();
  if(b.closest('#inspector')&&activeJob){b.innerHTML=icon('bookmark')+(saved.has(id)?'保存済み':'保存');b.setAttribute('aria-pressed',String(saved.has(id)))}
}
function closeDetail(){
  if(!activeJob)return;
  if(history.state?.rankingOrigin){history.back();return}
  const previous=activeJob;
  selectMap(company,group);
  const backTarget=$('#plot').querySelector('[data-job="'+previous+'"]')||inspector.querySelector('[data-job="'+previous+'"]');
  backTarget?.focus({preventScroll:true});
}
function applySearch(value){
  query=value;page=1;groupPage=1;
  $('#query').value=value;$('#mapQuery').value=value;
  if(activeJob&&!searchMatch(INDEX.get(activeJob))){history.replaceState(null,'',mapHash(company,group));activeJob=null;applyMobileDetail()}
  renderList();renderExplorer();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,[data-bubble],[data-group],[data-job]');
  if(!b){if(e.target===dialog)dialog.close();return}
  if(b.hasAttribute('data-close')){dialog.close();return}
  if(b.hasAttribute('data-detail-back')){closeDetail();return}
  if(b.hasAttribute('data-save')){toggleSaved(b.dataset.save,b);return}
  if(b.dataset.job){selectJob(b.dataset.job,b);return}
  if(b.hasAttribute('data-group-page')){
    const requested=Number(b.dataset.groupPage);
    if(Number.isInteger(requested)&&requested>=1) {
      groupPage=requested;renderExplorer();
      $('#plot')?.scrollTo(0,0); $('#sideDirectory')?.scrollTo(0,0);
    }
    return;
  }
  if(b.dataset.group){page=1;selectMap(company,b.dataset.group,'',{scroll:mobileSheet.matches?'explorer':'stay'});return}
  if(b.dataset.bubble||b.hasAttribute('data-company')){
    page=1;const c=b.dataset.bubble||b.dataset.company;
    selectMap(c,'','',{clearSearch:true,scroll:b.closest('#listing')||mobileSheet.matches?'explorer':'stay'});return;
  }
  if(b.dataset.path){activePath=b.dataset.path;renderComparison();return}
  if(b.dataset.page){page=Number(b.dataset.page);renderList();$('#listing').scrollIntoView();return}
  if(b.id==='sources'){showSources();return}
  if(b.id==='reset'){page=1;selectMap('','','',{clearSearch:true,scroll:'stay'})}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&activeJob&&!dialog.open){e.preventDefault();closeDetail();return}
  const b=e.target.closest('g[role="button"]');
  if(b&&['Enter',' '].includes(e.key)){e.preventDefault();pendingFocus=true;b.dispatchEvent(new MouseEvent('click',{bubbles:true}));pendingFocus=false}
});
function hint(e){
  const node=e.target.closest('[data-job]');
  if(!node||!$('#hoverHint'))return;
  const j=INDEX.get(node.dataset.job);if(j)$('#hoverHint').textContent=j.num+' · '+fitLabel(j);
}
$('#plot').addEventListener('pointerover',hint);$('#plot').addEventListener('focusin',hint);
$('#category').innerHTML='<option value="">すべての職種</option>'+catList.map(c=>'<option>'+esc(c)+'</option>').join('');
$('#category').addEventListener('change',e=>{
  const val=e.target.value;page=1;
  if(company){const slug=Object.keys(GROUPS).find(k=>GROUPS[k].name===val)||'';selectMap(company,slug)}
  else{category=val;renderList()}
});
$('#query').addEventListener('input',e=>applySearch(e.target.value));
$('#mapQuery').addEventListener('input',e=>applySearch(e.target.value));
smallMap.addEventListener('change',showExplorerMap);
mobileSheet.addEventListener('change',applyMobileDetail);
window.addEventListener('hashchange',()=>{page=1;updateRoute()});
$(isUS?'#rankUS':'#rankJP').setAttribute('aria-current','page');
renderSaved();renderComparison();updateRoute();

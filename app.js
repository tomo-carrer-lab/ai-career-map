'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={bookmark:'<path d="M6 4h12v16l-6-4-6 4z"/>',calendar:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',spark:'<path d="m12 3 2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1Z"/>',orbit:'<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-35 12 12)"/>',cursor:'<path d="m5 3 14 10-7 1-3.5 6z"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',chev:'<path d="m9 6 6 6-6 6"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',external:'<path d="M14 4h6v6m0-6L9 15m2-10H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5"/>'};
function icon(name){return '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">'+icons[name]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const COMP={openai:{name:'OpenAI',color:'#72dec5',url:'https://openai.com/careers/search/?l=07c3b9ba-5d64-40b5-a613-6fc23810a87f'},anthropic:{name:'Anthropic',color:'#efa37e',url:'https://job-boards.greenhouse.io/anthropic?offices%5B%5D=4035213008'},google:{name:'Google',color:'#8eb8ff',url:'https://www.google.com/about/careers/applications/jobs/results?location=Japan'}};
const INDEX=new Map(JOBS.map(j=>[j.id,j]));
const counts=Object.fromEntries(Object.keys(COMP).map(k=>[k,JOBS.filter(j=>j.company===k).length]));
const focus={
'google-30':['プロダクト企画','ユーザー調査で発見した課題を、投稿・閲覧の改善案とKPIに落とした例を用意する。自分が企画からリリースまで担った範囲を説明できるか。'],
'openai-15':['AI実装・評価','回答品質を測る設問・指標の設計に加えて、自分で書いたコード、運用開始後の品質やコストの改善まで説明できるか。'],
'anthropic-5':['社会科学・研究','AIが仕事や産業に与える影響を、データと研究手法から説明できるか。経済学博士と研究出版実績が応募条件に含まれる。'],
'google-35':['広告効果・実験','比較群を設けた実験で、広告が追加で生んだ効果をどう推定したか。SQLやダッシュボードで顧客に伝えた事例があるか。'],
'openai-29':['消費者理解・製品発売','ユーザーの調査結果を、ターゲット、製品の訴求、日本での発売判断にどう結び付けたか。'],
'openai-23':['ユーザー理解・成長','顧客の声と利用ログを結びつけ、継続率や課金率を伸ばした実験を説明できるか。経験年数も確認する。'],
'anthropic-0':['技術提案・評価','顧客と成功指標を決め、実データでAIを評価し、社内システムへの組み込みを進めた経験を整理する。'],
'openai-11':['導入設計','精度・プライバシー・導入効果のトレードオフを顧客に説明し、試作して検証した例があるか。'],
'google-65':['モデル・エージェント研究','研究用モデルをコードに落とし、実験を再現できる形で比較した例と、ソフトウェアの開発・設計年数を確認する。'],
'google-50':['因果推論・効果測定','効果測定を8年、経営・技術側の関係者との調整を5年、それぞれどの案件で示せるか。'],
'google-57':['在学中の研究','現在の専攻・研究が募集分野に該当するか、英文の経歴書・成績証明書を用意できるか。'],
'openai-20':['AI導入の推進','導入工程の管理に加えて、本番リリース後に業務効果を追い、改善まで責任を持った案件を示せるか。'],
'google-59':['企業へのAI導入','障害解決の経験と、自分が設計したAPI連携・システム構成を説明できるか。'],
'google-67':['因果機械学習','Pythonを用いた因果推論の実装例と、gReach固有の応募資格を確認する。']};
const paths={'プロダクト・消費者理解':['google-30','openai-29','openai-23'],'AI導入・モデル評価':['openai-15','anthropic-0','openai-11','google-59','openai-20'],'計量分析・効果測定':['google-35','google-50','anthropic-5','google-67'],'研究・モデル開発':['anthropic-5','google-65','google-57']};
const featured=['google-30','openai-15','anthropic-5'];
const rank=new Map(Object.keys(focus).map((id,i)=>[id,i]));
let company='',category='',query='',page=1,activePath=Object.keys(paths)[0],saved=new Set(),activeJob=null;
try{const prev=JSON.parse(localStorage.getItem('orbit-jp-saved-v1')||'[]');if(Array.isArray(prev))saved=new Set(prev.filter(id=>INDEX.has(id)))}catch{}
const catList=[...new Set(JOBS.map(j=>j.cat))].sort((a,b)=>a.localeCompare(b,'ja'));
const size=12;
const normalized=v=>String(v??'').normalize('NFKC').toLowerCase();
const fields=j=>[j.short,j.title,COMP[j.company].name,j.cat,j.place,j.team,j.work,j.must,j.plus,j.experience,j.elig,focus[j.id]?.[0]].flat().filter(Boolean).join(' ');
const searchable=new Map(JOBS.map(j=>[j.id,normalized(fields(j))]));
const sorted=JOBS.slice().sort((a,b)=>(rank.get(a.id)??999)-(rank.get(b.id)??999)||a.title.localeCompare(b.title));
function logo(c){return '<span class="companyIcon '+c+'"><img src="'+c+'.svg" alt=""></span>'}
function saveButton(j){const on=saved.has(j.id);return '<button type="button" class="save '+(on?'on':'')+'" data-save="'+j.id+'" aria-pressed="'+on+'" aria-label="'+esc(j.title)+(on?' の保存を解除':' を保存')+'" title="'+(on?'保存を解除':'この求人を保存')+'">'+icon('bookmark')+'</button>'}
function listBody(v){if(Array.isArray(v))return '<ul>'+v.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>';return '<p>'+esc(v)+'</p>'}
function row(j){return '<article class="jobrow"><button class="rowopen" data-job="'+j.id+'">'+logo(j.company)+'<span class="rowmain"><span class="jobcompany">'+COMP[j.company].name+'</span><strong class="rowtitle">'+esc(j.short)+'</strong><span class="originalTitle">'+esc(j.title)+'</span><span class="meta">'+esc(j.place)+' · '+esc(j.cat)+(j.elig?' · 応募対象の指定あり':'')+'</span><span class="rowdesc">'+esc(j.work)+'</span></span></button>'+saveButton(j)+'</article>'}
function renderCompanyBubbles(){
 const geometry={google:[416,151],openai:[205,107],anthropic:[253,240]};
 const paint={google:['#adcfff','#568be3','#3163b8','#244889'],openai:['#c3f6e7','#4aa99f','#297e76','#225955'],anthropic:['#ffdeca','#d38b73','#a85e50','#80473f']};
 let defs='',nodes='';
 for(const c of ['openai','anthropic','google']){
  const [x,y]=geometry[c],r=121*Math.sqrt(counts[c]/counts.google),p=paint[c],s=r/121;
  defs+='<radialGradient id="grad-'+c+'" cx="34%" cy="26%" r="84%"><stop offset="0%" stop-color="'+p[1]+'"/><stop offset="46%" stop-color="'+p[2]+'"/><stop offset="100%" stop-color="'+p[3]+'"/></radialGradient><radialGradient id="gloss-'+c+'"><stop offset="0%" stop-color="'+p[0]+'" stop-opacity=".47"/><stop offset="100%" stop-color="'+p[0]+'" stop-opacity="0"/></radialGradient>';
  const logoR=c==='google'?25:c==='openai'?17:12;const cy=c==='google'?-48:c==='openai'?-30:-21;const nameY=c==='google'?4:c==='openai'?2:2;
  nodes+='<g class="orb '+(company===c?'selected':'')+'" role="button" tabindex="0" data-bubble="'+c+'" aria-label="'+COMP[c].name+' '+counts[c]+'件の求人を表示" transform="translate('+x+' '+y+')"><circle class="aura" r="'+(r+5)+'" fill="none" stroke="'+p[0]+'" stroke-dasharray="2.7 4.4"/><circle class="disc" r="'+r+'" fill="url(#grad-'+c+')" stroke="'+p[0]+'" stroke-opacity=".68"/><ellipse cx="'+(-r*.32)+'" cy="'+(-r*.45)+'" rx="'+r*.53+'" ry="'+r*.45+'" fill="url(#gloss-'+c+')"/><circle cy="'+cy+'" r="'+logoR+'" fill="#fff" fill-opacity=".97"/><image href="'+c+'.svg" x="'+(-logoR*.62)+'" y="'+(cy-logoR*.62)+'" width="'+logoR*1.24+'" height="'+logoR*1.24+'"/><text y="'+nameY+'" font-size="'+(c==='google'?26:c==='openai'?19:13.2)+'" font-weight="680" letter-spacing="-.8">'+COMP[c].name+'</text><text y="'+(nameY+(c==='google'?45:c==='openai'?33:23))+'" style="font-weight:700;font-family:Inter,Arial,sans-serif;letter-spacing:-1.8px" font-size="'+(c==='google'?44:c==='openai'?32:23)+'">'+counts[c]+'<tspan dx="3" style="letter-spacing:0" font-size="'+(c==='google'?15:c==='openai'?11:8.5)+'">件</tspan></text></g>';
 }
 $('#plot').innerHTML='<svg viewBox="0 0 640 305" aria-label="日本の求人件数。企業を選ぶと一覧を絞り込みます。"><defs>'+defs+'</defs><g aria-hidden="true"><ellipse class="orbitline" cx="324" cy="157" rx="242" ry="90" transform="rotate(-15 324 157)" stroke-dasharray="3 7"/><ellipse class="orbitline" cx="324" cy="157" rx="272" ry="116" transform="rotate(-15 324 157)"/><circle cx="80" cy="205" r="2" fill="#7491ba"/><circle cx="553" cy="58" r="2.4" fill="#8a9eb9"/></g>'+nodes+'</svg>';
}
function picksHTML(){return featured.map(id=>{const j=INDEX.get(id);const title={'google-30':'Product Manager II','openai-15':'Applied AI Engineer','anthropic-5':'Regional Research Economist'}[id];return '<button class="pick" data-job="'+id+'">'+logo(j.company)+'<span class="txt"><small>'+COMP[j.company].name+'</small><strong>'+title+'</strong><span class="tagline">'+{'google-30':'Google Maps の投稿体験を設計','openai-15':'企業のAIを本番実装・評価','anthropic-5':'AIが経済・労働に及ぼす影響を研究'}[id]+'</span></span>'+icon('chev')+'</button>'}).join('')}
function renderList(){
 $('#companies').innerHTML=['',...Object.keys(COMP)].map(c=>'<button type="button" class="chip '+(company===c?'on':'')+'" aria-pressed="'+(company===c)+'" data-company="'+c+'">'+(c?'<b class="dot" style="--dot:'+COMP[c].color+'"></b>'+COMP[c].name:'すべて')+' <em>'+(c?counts[c]:JOBS.length)+'</em></button>').join('');
 const terms=normalized(query.trim()).split(/\s+/).filter(Boolean);
 const arr=sorted.filter(j=>(!company||j.company===company)&&(!category||j.cat===category)&&terms.every(t=>searchable.get(j.id).includes(t)));
 const last=Math.max(1,Math.ceil(arr.length/size));page=Math.min(page,last);
 $('#matchCount').textContent=arr.length+'件';$('#scopeLabel').textContent=company||category||terms.length?'全'+JOBS.length+'件から絞り込み':'日本勤務 · 3社の公式募集';
 $('#joblist').innerHTML=arr.length?arr.slice((page-1)*size,page*size).map(row).join(''):'<div class="empty">一致する求人がありません。企業・職種・検索語を変更してください。</div>';
 $('#pagination').innerHTML=last>1?'<button data-page="'+(page-1)+'" '+(page===1?'disabled':'')+'>前へ</button><span>'+page+' / '+last+'</span><button data-page="'+(page+1)+'" '+(page===last?'disabled':'')+'>次へ</button>':'';
 $('#reset').disabled=!company&&!category&&!query;

}
function renderComparison(){
 $('#paths').innerHTML=Object.keys(paths).map(p=>'<button class="chip '+(p===activePath?'on':'')+'" aria-pressed="'+(activePath===p)+'" data-path="'+esc(p)+'">'+esc(p)+'</button>').join('');
 $('#comparison').innerHTML='<div class="comparegrid">'+paths[activePath].map(id=>{const j=INDEX.get(id);return '<article class="comparecard"><div class="companyline">'+logo(j.company)+COMP[j.company].name+'</div><h3>'+esc(j.title)+'</h3><div class="meta">'+esc(j.place)+'</div><dl><dt>仕事内容</dt><dd>'+esc(j.work)+'</dd><dt>主な応募条件・経験</dt><dd>'+esc([j.must,j.experience].flat().filter(Boolean).join(' '))+'</dd><dt>応募準備のポイント</dt><dd>'+esc(focus[id][1])+'</dd></dl><button class="outline" data-job="'+id+'">募集要件の詳細</button></article>'}).join('')+'</div>';
}
function renderSaved(){$('#savedCount').textContent=saved.size;$('#savedList').innerHTML=saved.size?[...saved].map(id=>row(INDEX.get(id))).join(''):'<div class="empty">保存した求人はまだありません。<br>求人一覧のブックマークを押すと、ここから見返せます。 <a class="bodylink" href="#listing">求人一覧へ</a></div>'}
function section(title,body){return body&&body.length?'<section class="dtSection"><h3>'+title+'</h3>'+listBody(body)+'</section>':''}
const closeBtn='<button class="close" data-close aria-label="閉じる">'+icon('close')+'</button>';
const dialog=$('#modal');
function showSources(){$('#dialogContents').innerHTML='<div class="modalbody source"><div class="modalhead"><h2 id="dialogTitle">出典・集計方法</h2>'+closeBtn+'</div><p>2026年11月30日に各社の採用ページで日本を勤務地に含む募集を確認しました。1つの求人ID・個別URLを1件とし、複数勤務地の求人も1回数えています。</p><div class="sourceLinks">'+Object.entries(COMP).map(([k,c])=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(c.url)+'">'+c.name+' 採用情報（'+counts[k]+'件） ↗</a>').join('')+'</div><p>OpenAIとAnthropicは公式の東京勤務地フィルター、GoogleはJapanフィルターを使用。GoogleにはGoogle DeepMind・YouTubeの求人も含みます。</p><p>求人情報は確認日時点の記録です。応募可否や条件の全文は個別の募集要項からご確認ください。</p><p>仕事内容・応募条件・歓迎条件は公式記載の日本語要約です。職種分類・日本語の職種名・注目求人・応募準備のポイントは本サイトで編集しています。年収は日本勤務向けに公式の個別求人に明記された金額を対象とします。</p></div>';dialog.showModal()}

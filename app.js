'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={bookmark:'<path d="M6 4h12v16l-6-4-6 4z"/>',calendar:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',spark:'<path d="m12 3 2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1Z"/>',orbit:'<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-35 12 12)"/>',cursor:'<path d="m5 3 14 10-7 1-3.5 6z"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',chev:'<path d="m9 6 6 6-6 6"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',external:'<path d="M14 4h6v6m0-6L9 15m2-10H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5"/>'};
function icon(name){return '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">'+icons[name]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const isUS = typeof REGION !== 'undefined' && REGION === 'us';
const areaLabel = isUS ? '米国' : '日本';
const bookmarkKey = 'orbit-' + (isUS ? 'us' : 'jp') + '-saved-v1';
const COMP={
  google:{name:'Google',color:'#8eb8ff',url:'https://www.google.com/about/careers/applications/jobs/results?location=Japan'},
  deepmind:{name:'DeepMind',color:'#c1a9ff',url:'https://www.google.com/about/careers/applications/jobs/results?company=DeepMind&hl=en&location='+(isUS?'United%20States':'Japan')},
  openai:{name:'OpenAI',color:'#72dec5',url:'https://openai.com/careers/search/?l=07c3b9ba-5d64-40b5-a613-6fc23810a87f'},
  anthropic:{name:'Anthropic',color:'#efa37e',url:'https://job-boards.greenhouse.io/anthropic?offices%5B%5D=4035213008'},
  meta:{name:'Meta',color:'#68b6ff',url:'https://www.metacareers.com/jobsearch/'}
};
separateDeepMind(JOBS,REFRESH);
if (isUS) {
  COMP.openai.url = 'https://openai.com/careers/search/';
  COMP.anthropic.url = 'https://job-boards.greenhouse.io/anthropic';
  COMP.google.url = 'https://www.google.com/about/careers/applications/jobs/results?location=United%20States';
}
const focus=isUS ? {} : {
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
const comparisonThemes = [
  {label:'プロダクト・消費者理解', match:/product mana|product lead|product marketing|user research|ux research|market research|consumer insight|growth lead/i, prompt:'利用者理解から製品の改善につなげた経験と、担当範囲・成果指標を確認する。'},
  {label:'AI導入・モデル評価', match:/applied ai|model eval|model behaviou?r|evals?|ai deployment|forward deployed|ai customer engineer|deployment lead|implementation of ai/i, prompt:'AIを実装・評価した環境、品質指標、本番導入後の成果を整理する。'},
  {label:'計量分析・効果測定', match:/research economist|data scien|measurement|economic research|causal|experimentation|quantitative|marketing scien/i, prompt:'扱ったデータ、比較・検証手法と、その結果が変えた意思決定を説明する。'},
  {label:'研究・モデル開発', match:/research scientist|research engineer|researcher|member of technical staff|research economist|student researcher|model training|reinforcement learning|machine learning engineer/i, prompt:'主導した実験・論文・モデル開発のうち、個別の募集条件に対応する実績を選ぶ。'}
];
const jpPaths={'プロダクト・消費者理解':['google-30','openai-29','openai-23'],'AI導入・モデル評価':['openai-15','anthropic-0','openai-11','google-59','openai-20'],'計量分析・効果測定':['google-35','google-50','anthropic-5','google-67'],'研究・モデル開発':['anthropic-5','google-65','google-57']};
const rank=new Map(Object.keys(focus).map((id,i)=>[id,i]));
// Match the listed work and qualifications. A preferred method is surfaced as adjacent
// experience, not presented as the central remit of a vacancy.
function recommendationFor(job) {
  const text = value => [value].flat(Infinity).filter(Boolean).join(' ').normalize('NFKC').toLowerCase().replace(/[‐‑–—]/g,'-');
  const title = text(job.title), work = text(job.work);
  const required = text([job.must, job.experience]), preferred = text(job.plus);
  const core = title + ' ' + work;
  const criteria = required + ' ' + preferred;
  const researchRole = /research|scientist|economist|研究|調査/.test(title);
  const excludedAdjacent = /\bsales\b|account (?:manager|director|executive)|customer engineer|solution[s]? engineer|technical program manager|project manager|調達/.test(title);
  const social = /computational social science|計算社会科学/;
  const societal = /social impact|societal|human decision.making|economic (?:impact|effects?)|labou?r market|labor economics|社会への影響|経済・労働|社会[・的]?影響|労働市場|社会科学|政治意識/;
  const empirical = /empirical|causal|experiments?|surveys?|econometric|quantitative|behavioral data|実証|調査|実験|定量|因果|統計/;
  const silicon = /silicon sampling|シリコンサンプリング/;
  const synthPeople = /synthetic (?:survey )?(?:respondents?|participants?|personas?|panelists?)|simulated (?:survey )?respondents?|合成回答者|合成調査パネル|人工回答者|仮想回答者|デジタルツイン.{0,18}(?:消費者調査|アンケート)|(?:回答者|消費者)のデジタルツイン/;
  const ai = /\bllms?\b|language models?|生成ai|大規模言語モデル/;
  const population = /population simulation researcher|social simulation|agent.based social (?:models?|simulat)|agent.based population (?:models?|simulat)|computational models? of (?:social systems|human populations)|社会シミュレーション|社会集団のシミュレーション|人工社会/;
  const agentMethod = /agent.based (?:simulat|model)|エージェントベース.{0,5}(?:シミュレ|モデル)/;
  const peopleModel = /models? of human behaviou?r|model(?:ing|ling) (?:and predicting )?human behaviou?r|モデル化.{0,12}人間行動|人間行動.{0,12}(?:モデル|再現)|human-ai interaction and simulation/;
  const sim = /simulat|シミュレ/;
  const appliedAudience = /human populations?|human societ|social struct|social systems?|societal|econom(?:ic|y)|consumer populations?|人間集団|社会構造|消費者集団|人口集団|社会科学/;
  const marketingResearch = /(?:marketing|market|consumer|customer|audience|brand) research(?:er)?|consumer insights?|マーケティングリサーチ|市場調査|消費者調査|顧客調査/;
  const surveyWork = /(?:rapid.response )?polling|survey (?:design|research|method)|design.{0,20}surveys|世論調査|アンケート(?:設計|調査)|質問票|調査票/;
  const productTitle = /\bproduct (?:managers?|management|lead|owner)\b|プロダクトマネ[ージャー]+|プロダクト責任者/;
  const marketingTitle = /\bmarketing\b|マーケティング/;
  const matches = [];
  function match(key, score, label, reason) {
    matches.push({key, score, label, reason});
  }

  if(silicon.test(core) || (synthPeople.test(core) && ai.test(core+' '+required))) {
    match('sampling',126,'シリコンサンプリング','調査回答者をAIで再現する手法が、職名または業務に明記されています。');
  } else if((silicon.test(criteria) || synthPeople.test(criteria)) && researchRole) {
    match('sampling',94,'近接 · 合成回答者研究','合成回答者を扱う手法が、応募・歓迎条件に含まれます。');
  }
  if(population.test(core) || (agentMethod.test(core) && appliedAudience.test(core))) {
    match('population',124,'社会・人口シミュレーション','職名または業務で、人々や社会集団をモデル化する仕事を扱います。');
  } else if(peopleModel.test(core) && sim.test(core)) {
    match('population',109,'近接 · 人間行動のシミュレーション','人間行動をモデル化し、シミュレーションで検証する仕事です。');
  } else if(researchRole && agentMethod.test(criteria) && appliedAudience.test(core+' '+criteria)) {
    match('population',88,'近接 · エージェントベース研究','社会・経済を扱う研究職で、エージェントベース手法に応募・歓迎条件で言及しています。');
  }
  if(social.test(core) || (researchRole && social.test(required) && (societal.test(core)||peopleModel.test(core)))) {
    match('social',117,'計算社会科学','職務または応募条件に計算社会科学が明記され、社会・人間行動の研究に携わります。');
  } else if(researchRole && societal.test(core) && empirical.test(core+' '+required)) {
    match('social',102,'近接 · 社会・経済の実証研究','社会や経済への影響を、データ・調査・実験から検証する研究職です。');
  } else if(/economics.*policy|economics? research|political research/.test(title) && /economics|political|polling|政策|経済/.test(work+' '+required)) {
    match('social',86,'近接 · 経済・政策研究','経済や政策を対象にした調査研究に携わります。');
  }
  const measurement = /incrementality|attribution|marketing mix model|advertising effectiveness|conversion lift|広告.{0,15}効果|増分実験|地域実験|リフト実験|アトリビューション|マーケティングミックス/;
  const userResearch = /user research|customer research|consumer research|利用者調査|ユーザー調査|顧客調査|消費者調査/;
  if(marketingResearch.test(title)) {
    match('marketResearch',112,'マーケティングリサーチ','職名に市場調査または消費者理解が明記されています。');
  } else if(!excludedAdjacent && marketingResearch.test(work) && (researchRole || surveyWork.test(work+' '+required))) {
    match('marketResearch',97,'マーケティングリサーチ','仕事内容で市場・消費者調査を扱い、調査経験を生かせます。');
  } else if(!excludedAdjacent && /marketing scien|measurement|ads insights?/.test(title) && measurement.test(work)) {
    match('marketResearch',98,'近接 · マーケティング効果測定','広告やマーケティング施策の効果を、実験・分析で測る仕事です。');
  } else if(!excludedAdjacent && /(?:growth|product|user insights?)/.test(title) && userResearch.test(work) && /experiment|behaviou?ral data|survey|実験|行動データ|アンケート/.test(work)) {
    match('marketResearch',92,'近接 · ユーザー調査と実験','利用者の調査と行動データ・実験を、製品や事業の判断に使います。');
  } else if(!excludedAdjacent && /ux research|ux quantitative researcher|quantitative ux researcher|user experience research|user researcher|research data scientist, ads insights?|measurement specialist|research data scientist, ads insight/.test(title)) {
    match('marketResearch',83,'近接 · ユーザー調査・効果測定','ユーザー調査、広告のデータ分析・効果測定に関わる職種です。');
  } else if(researchRole && surveyWork.test(work)) {
    match('marketResearch',79,'近接 · 調査設計','仕事内容に世論調査や質問票を使った調査が含まれます。');
  }
  if(productTitle.test(title) && !/product management (?:operations|analyst|internship program)|product manager recruitment/.test(title)) {
    const researchTeam=/research (?:scientists?|teams?|engineers?)|scientists?|研究(?:者|チーム)/.test(work);
    const modelEval=/benchmark|model evaluat|model capabilit|evaluat.{0,22}model|モデル(?:評価|能力)|モデルの(?:評価|能力)/.test(work);
    const userKnowledge=/customer research|user research|user feedback|consumer insights?|ユーザー調査|消費者調査|ユーザーの声|顧客調査/.test(work);
    match('product',90+(researchTeam?4:0)+(modelEval?4:0)+(userKnowledge?3:0)+(/claude science|genai, deepmind|chatgpt.*growth/.test(title)?1:0),'プロダクトマネジメント',
      researchTeam && modelEval?'研究チームとの協業と、モデルの能力・評価を扱うPdMです。':
      userKnowledge?'ユーザーや顧客の調査・フィードバックを製品判断に結びつけるPdMです。':'製品の企画・優先順位に責任を持つPdMとして募集されています。');
  }
  if(marketingTitle.test(title) && !/procurement|sourcing|recruiting|sales specialist|sales manager|strategy and operations|strategic operations|business partner|marketing research/.test(title)) {
    const researchUse=marketingResearch.test(work) || surveyWork.test(work);
    match('marketing',76+(researchUse?8:0)+(/consumer marketing|product marketing|marketing scien|marketing analytics/i.test(title)?4:0),'マーケティング',
      researchUse?'マーケティングの担当職で、市場・消費者調査を業務に活用します。':'製品・ブランドの市場展開やマーケティングを担当する募集です。');
  }
  if(!matches.some(m=>m.key==='marketing') && /media manager|growth lead/.test(title) && /advertising|marketing|media campaigns?|広告|獲得施策/.test(work)){
    match('marketing',78,'マーケティング','広告や獲得施策を企画し、事業への効果を検証する職種です。');
  }
  if(!matches.length) return null;
  matches.sort((a,b)=>b.score-a.score);
  return {primary:matches[0],secondary:matches.find(m=>m.key!==matches[0].key)};
}
const size=12;
const normalized=v=>String(v??'').normalize('NFKC').toLowerCase();
const fields=j=>[j.short,j.title,j.company==='deepmind'?'Google DeepMind ディープマインド':COMP[j.company].name,j.cat,j.place,j.team,j.work,j.must,j.plus,j.experience,j.elig,j.googleRole?.minimum,j.googleRole?.preferred,j.criteria?.must,j.criteria?.plus,focus[j.id]?.[0]].flat().filter(Boolean).join(' ');

// Build every derived view before swapping in a newly verified snapshot.
function buildCatalog(JOBS){
  const INDEX=new Map(JOBS.map(j=>[j.id,j]));
  const counts=Object.fromEntries(Object.keys(COMP).map(k=>[k,JOBS.filter(j=>j.company===k).length]));
  const orderedJobs=JOBS.slice().sort((a,b)=>(rank.get(a.id)??999)-(rank.get(b.id)??999)||a.title.localeCompare(b.title)||String(a.id).localeCompare(String(b.id)));
  const recommendationEvidence = new Map();
  for(const job of JOBS){
    const evidence = recommendationFor(job);
    if(evidence) recommendationEvidence.set(job.id,evidence);
    else if(assessFit(job).verified && assessFit(job).overlap!=='none'){
      const fit=assessFit(job);
      recommendationEvidence.set(job.id,{primary:{key:job.group,score:75+fit.score,label:'求人票を個別に確認',reason:fit.rationale}});
    }
  }
  const paths=Object.fromEntries(comparisonThemes.map(theme=>{
    const fromJapan=isUS?[]:(jpPaths[theme.label]||[]).filter(id=>INDEX.has(id));
    const matches=orderedJobs.filter(job=>theme.match.test(job.title)).sort(compareInterest);
    const picked=[...fromJapan];
    // Each theme includes examples from as many matching companies as possible.
    for(const key of Object.keys(COMP)){
      if(!picked.some(id=>INDEX.get(id)?.company===key)){
        const candidate=matches.find(job=>job.company===key);
        if(candidate) picked.push(candidate.id);
      }
    }
    for(const job of matches){if(picked.length>=6)break;if(!picked.includes(job.id))picked.push(job.id);}
    return [theme.label,picked];
  }));
  const catList=[...new Set(JOBS.map(j=>j.cat))].sort((a,b)=>a.localeCompare(b,'ja'));
  const searchable=new Map(JOBS.map(j=>[j.id,normalized(fields(j))]));
  const sorted=orderedJobs;
  const byFit=orderedJobs.slice().sort(compareInterest);
  const companyJobs = Object.fromEntries(Object.keys(COMP).map(c=>[c,byFit.filter(j=>j.company===c)]));
  return {INDEX, counts, recommendationEvidence, paths, catList, searchable, sorted, byFit, companyJobs};
}
let {INDEX, counts, recommendationEvidence, paths, catList, searchable, sorted, byFit, companyJobs} = buildCatalog(JOBS);
let company='',category='',query='',page=1,activePath=Object.keys(paths)[0],saved=new Set(),activeJob=null;
try{const prev=JSON.parse(localStorage.getItem(bookmarkKey)||'[]');if(Array.isArray(prev))saved=new Set(prev.filter(id=>INDEX.has(id)))}catch{}
$('#fitOrder').addEventListener('change',()=>{page=1;renderList()});
function logo(c){return '<span class="companyIcon '+(c==='meta'?'meta-logo':c)+'"><img src="'+c+'.svg" alt=""></span>'}
function saveButton(j){const on=saved.has(j.id);return '<button type="button" class="save '+(on?'on':'')+'" data-save="'+j.id+'" aria-pressed="'+on+'" aria-label="'+esc(j.title)+(on?' の保存を解除':' を保存')+'" title="'+(on?'保存を解除':'この求人を保存')+'">'+icon('bookmark')+'</button>'}
function listBody(v){if(Array.isArray(v))return '<ul>'+v.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>';return '<p>'+esc(v)+'</p>'}
function scoreBadge(j) {
  const r=assessRequirements(j).must;
  const scored=r.total ? r.rate+'%' : '—';
  return `<span class="match-pair" aria-label="${esc(fitLabel(j))}">
    <span class="wish">志向 <b>${assessFit(j).score}%</b></span>
    <span class="qualified">要件 <b>${scored}</b></span>
    <span class="fraction">${r.total ? r.met+'/'+r.total+' 充足' : '未取得'}</span>
  </span>`;
}
function row(j, showReason=false){
  const fit=assessFit(j), r=assessRequirements(j).must;
  const context=showReason===true?'<span class="review-meta">'+overlapLabels[fit.overlap]+(fit.axes.length?' · '+esc(fit.axes.map(a=>careerAxes[a]).join('／')):'')+'</span>':'';
  const gap=showReason===true && fit.verified && fit.condition ? '<span class="rank-condition">確認点　'+esc(fit.condition)+'</span>':'';
  const desc=showReason===true ? fitSummary(fit) : [j.work].flat().filter(Boolean).join(' ');
  return `<article class="jobrow"><button class="rowopen" data-job="${esc(j.id)}">${scoreBadge(j)}
    <span class="rowmain"><span class="jobcompany">${COMP[j.company].name} ${isMapsPM(j)?' · Maps PdM':''}</span>
      <strong class="rowtitle">${esc(j.short||j.title)}</strong>
      ${j.short && j.title!==j.short?'<span class="originalTitle">'+esc(j.title)+'</span>':''}
      <span class="meta">${esc(j.place)} · ${esc(j.cat)}${j.elig?' · 応募対象の指定あり':''}</span>
      <span class="req-counts">${checkCounts(r)}</span>${context}<span class="rowdesc">${esc(desc)}</span>${gap}
    </span></button>${saveButton(j)}</article>`;
}
function renderCompanyBubbles(){
 const narrow=matchMedia('(max-width:700px)').matches;
 const geometry=narrow
   ? {google:[200,198,99],deepmind:[307,61,56],openai:[89,64,56],anthropic:[91,335,56],meta:[307,335,56]}
   : {google:[320,157,115],deepmind:[504,87,69],openai:[132,87,69],anthropic:[132,237,69],meta:[504,237,69]};
 const maxCount=Math.max(1,...Object.values(counts));
 // Minimum target size keeps a small or empty group readable and operable.
 const radii=Object.fromEntries(Object.keys(COMP).map(key=>[key,Math.min(geometry[key][2],
     Math.max(key==='google'?83:narrow?49:50,geometry.google[2]*Math.sqrt(counts[key]/maxCount)))]));
 const paint={deepmind:['#e9dfff','#9c85eb','#684bb4','#423776'],meta:['#d8f2ff','#499df6','#286cc6','#143e88'],google:['#adcfff','#568be3','#3163b8','#244889'],openai:['#c3f6e7','#4aa99f','#297e76','#225955'],anthropic:['#ffdeca','#d38b73','#a85e50','#80473f']};
 let defs='',nodes='';
 for(const c of Object.keys(COMP)){
  const [x,y]=geometry[c],r=radii[c],p=paint[c];
  defs+='<radialGradient id="grad-'+c+'" cx="34%" cy="26%" r="84%"><stop offset="0%" stop-color="'+p[1]+'"/><stop offset="46%" stop-color="'+p[2]+'"/><stop offset="100%" stop-color="'+p[3]+'"/></radialGradient><radialGradient id="gloss-'+c+'"><stop offset="0%" stop-color="'+p[0]+'" stop-opacity=".47"/><stop offset="100%" stop-color="'+p[0]+'" stop-opacity="0"/></radialGradient>';
  const logoR=Math.max(7,r*.21),cy=-r*.4,nameY=r*.03;
  const companyText=Math.max(15,Math.min(28,r*((c==='anthropic'||c==='deepmind') ? .265 : .32)));
  const countText=Math.max(20,Math.min(43,r*.38));
  if (c==='google') nodes+='<circle class="focus-ring" cx="'+x+'" cy="'+y+'" r="'+(r+12)+'" fill="none" stroke="#a6ceff" stroke-opacity=".32"/>';
  nodes+='<g class="orb '+(company===c?'selected':'')+'" role="button" tabindex="0" data-bubble="'+c+'" aria-label="'+COMP[c].name+' '+counts[c]+'件の求人を表示" transform="translate('+x+' '+y+')"><circle class="aura" r="'+(r+5)+'" fill="none" stroke="'+p[0]+'" stroke-dasharray="2.7 4.4"/><circle class="disc" r="'+r+'" fill="url(#grad-'+c+')" stroke="'+p[0]+'" stroke-opacity=".68"/><ellipse cx="'+(-r*.32)+'" cy="'+(-r*.45)+'" rx="'+r*.53+'" ry="'+r*.45+'" fill="url(#gloss-'+c+')"/><circle cy="'+cy+'" r="'+logoR+'" fill="#fff" fill-opacity=".97"/><image href="'+c+'.svg" x="'+(-logoR*.62)+'" y="'+(cy-logoR*.62)+'" width="'+logoR*1.24+'" height="'+logoR*1.24+'"/><text y="'+nameY+'" font-size="'+companyText+'" font-weight="680" letter-spacing="-.8">'+COMP[c].name+'</text><text y="'+(nameY+countText*1.08)+'" style="font-weight:700;font-family:Inter,Arial,sans-serif;letter-spacing:-.6px" font-size="'+countText+'">'+counts[c]+'<tspan dx="3" style="letter-spacing:0" font-size="'+Math.max(8,countText*.36)+'">件</tspan></text></g>';
 }
 $('#plot').innerHTML='<svg viewBox="'+(narrow?'0 0 400 400':'0 0 640 322')+'" aria-label="'+areaLabel+'の求人件数。企業・組織を選んで一覧を絞り込みます。"><defs>'+defs+'</defs><g aria-hidden="true" transform="'+(narrow?'translate(0 52) scale(.62 .92)':'')+'"><ellipse class="orbitline" cx="324" cy="157" rx="242" ry="90" transform="rotate(-15 324 157)" stroke-dasharray="3 7"/><ellipse class="orbitline" cx="324" cy="157" rx="272" ry="116" transform="rotate(-15 324 157)"/><circle cx="80" cy="205" r="2" fill="#7491ba"/><circle cx="553" cy="58" r="2.4" fill="#8a9eb9"/></g>'+nodes+'</svg>';
}
function picksHTML(){
  return byFit.filter(isGoogle).slice(0,5).map(job=>`
    <button type="button" class="pick featured-pick" data-job="${esc(job.id)}">
      <span class="txt"><small>${COMP[job.company].name}${job.elig?' · 応募対象の指定あり':''}</small>
      <strong>${esc(job.short||job.title)}</strong>
      <span class="pick-rates"><span class="wish">志向 ${assessFit(job).score}%</span><span class="qualified">要件 ${rateLabel(job)}</span></span>
      </span>${icon('chev')}</button>`).join('') || '<p class="empty">この地域の Google と DeepMind の求人はありません。</p>';
}
function showPriorityCounts(){
  const google=companyJobs.google, pdm=google.filter(j=>rolePreference(j)==='pdm');
  $('#mapsCount').textContent=pdm.filter(isMapsPM).length+'件';
  $('#pmCount').textContent=pdm.length+'件';
  $('#deepCount').textContent=counts.deepmind+'件';
}
const overlapLabels={direct:'直接生かせる',adjacent:'応用できる',partial:'部分的な接点',none:'接点未確認'};
const rankFilters={order:$('#rankingOrder'),pool:$('#rankingPool'),axis:$('#rankingAxis'),overlap:$('#rankingOverlap')};
rankFilters.axis.add(new Option('Google Maps の PdM','maps'));
rankFilters.axis.add(new Option('PdM','pdm'));
for(const [axis,label] of Object.entries(careerAxes)) rankFilters.axis.add(new Option(label,axis));
function rankingHash(pageNumber=1) {
  const params=new URLSearchParams();
  for(const [key,select] of Object.entries(rankFilters)){
    if(select.value && select.value!==select.options[0].value) params.set(key,select.value);
  }
  if(pageNumber>1) params.set('page',pageNumber);
  return '#ranking'+(params.size?'?'+params:'');
}
for(const select of Object.values(rankFilters)) {
  select.addEventListener('change',()=>{
    if(rankFilters.pool.value==='google' && rankFilters.overlap.value==='none'){
      if(select===rankFilters.overlap) rankFilters.pool.value='inventory';
      else rankFilters.overlap.value='';
    }
    location.hash=rankingHash();
  });
}
function renderRanking(){
  const params=new URLSearchParams(location.hash.split('?')[1]);
  for(const [key,select] of Object.entries(rankFilters)){
    const selected=params.get(key);
    select.value=[...select.options].some(o=>o.value===selected)?selected:select.options[0].value;
  }
  const pool=rankFilters.pool.value, axis=rankFilters.axis.value, overlap=rankFilters.overlap.value;
  const regionJobs=pool==='all'?byFit:byFit.filter(j=>pool==='family'?isGoogle(j):j.company===(pool==='deepmind'?'deepmind':'google'));
  const jobs=orderedFor(regionJobs.filter(job=>{
    const f=assessFit(job);
    return (pool!=='google'||f.overlap!=='none') && (axis==='maps'?isMapsPM(job):axis==='pdm'?f.preference==='pdm':!axis||f.axes.includes(axis)) && (!overlap||f.overlap===overlap);
  }),rankFilters.order.value);
  const pages=Math.max(1,Math.ceil(jobs.length/size));
  const requested=Number(params.get('page'));
  const current=Math.min(pages,Math.max(1,Number.isSafeInteger(requested)?requested:1));
  const offset=(current-1)*size;
  $('#rankingScope').textContent=areaLabel+'勤務 · '+rankFilters.pool.selectedOptions[0].text+' '+regionJobs.length.toLocaleString('ja-JP')+'件中 '+jobs.length.toLocaleString('ja-JP')+'件を表示';
  const empty = (axis==='maps'||axis==='pdm') && (pool==='family'||pool==='inventory')
    ? '<div class="empty">この地域・条件に一致する'+(axis==='maps'?' Google Maps の':'')+' PdM の掲載はありません。<br><a class="profile-link" href="#ranking?pool=inventory">Google の全職種を見る</a>　<a class="profile-link" href="'+esc(COMP.google.url)+'&amp;q=Product%20Manager'+(axis==='maps'?'%20Maps':'')+'" target="_blank" rel="noopener noreferrer">公式で確認 ↗</a></div>'
    : '<p class="empty">この条件に合う求人はありません。絞り込みを変更してください。</p>';
  $('#rankingList').innerHTML=jobs.slice(offset,offset+size).map(job=>{
    return '<div class="rank-entry">'+row(job,true)+'</div>';
  }).join('') || empty;
  const link=(n,label)=>'<a href="'+esc(rankingHash(n))+'">'+label+'</a>';
  $('#rankingPages').innerHTML=jobs.length?(current>1?link(current-1,'前へ'):'')+'<span>'+current+' / '+pages+'</span>'+(current<pages?link(current+1,'次へ'):''):'';
  for(const [id,region] of [['rankJP','jp'],['rankUS','us']]) $('#'+id).href='?region='+region+rankingHash();
}
function renderList(){
 $('#companies').innerHTML=['',...Object.keys(COMP)].map(c=>'<button type="button" class="chip '+(company===c?'on':'')+'" aria-pressed="'+(company===c)+'" data-company="'+c+'">'+(c?'<b class="dot" style="--dot:'+COMP[c].color+'"></b>'+COMP[c].name:'すべて')+' <em>'+(c?counts[c]:JOBS.length)+'</em></button>').join('');
 const terms=normalized(query.trim()).split(/\s+/).filter(Boolean);
 const arr=($('#fitOrder').value==='default'?sorted:orderedFor(byFit,$('#fitOrder').value)).filter(j=>(!company||j.company===company)&&(!category||j.cat===category)&&terms.every(t=>searchable.get(j.id).includes(t)));
 const last=Math.max(1,Math.ceil(arr.length/size));page=Math.min(page,last);
 $('#matchCount').textContent=arr.length+'件';$('#scopeLabel').textContent=company||category||terms.length?'全'+JOBS.length+'件から絞り込み':areaLabel+'勤務 · 4社の公式募集（DeepMind は別集計）';
 $('#joblist').innerHTML=arr.length?arr.slice((page-1)*size,page*size).map(row).join(''):'<div class="empty">一致する求人がありません。企業・職種・検索語を変更してください。</div>';
 $('#pagination').innerHTML=last>1?'<button data-page="'+(page-1)+'" '+(page===1?'disabled':'')+'>前へ</button><span>'+page+' / '+last+'</span><button data-page="'+(page+1)+'" '+(page===last?'disabled':'')+'>次へ</button>':'';
 $('#reset').disabled=!company&&!category&&!query;

}
function renderComparison(){
 $('#paths').innerHTML=Object.keys(paths).map(p=>'<button class="chip '+(p===activePath?'on':'')+'" aria-pressed="'+(activePath===p)+'" data-path="'+esc(p)+'">'+esc(p)+'</button>').join('');
 if(!paths[activePath].length){$('#comparison').innerHTML='<div class="empty">この地域でこのテーマに一致する求人はありません。</div>';return}
 $('#comparison').innerHTML='<div class="comparegrid">'+paths[activePath].filter(id=>INDEX.has(id)).map(id=>{const j=INDEX.get(id);return '<article class="comparecard"><div class="companyline">'+logo(j.company)+COMP[j.company].name+'</div><h3>'+esc(j.title)+'</h3><div class="meta">'+esc(j.place)+'</div>'+scoreBadge(j)+'<dl><dt>仕事内容</dt><dd>'+esc([j.work].flat().filter(Boolean).join(' '))+'</dd><dt>主な応募条件・経験</dt><dd>'+esc([j.must,j.experience].flat().filter(Boolean).join(' '))+'</dd><dt>応募準備のポイント</dt><dd>'+esc((!j.automaticText && focus[id]?.[1]) || comparisonThemes.find(t=>t.label===activePath).prompt)+'</dd></dl><button class="outline" data-job="'+id+'">募集要件の詳細</button></article>'}).join('')+'</div>';
}
function renderSaved(){$('#savedCount').textContent=saved.size;$('#savedList').innerHTML=saved.size?byFit.filter(j=>saved.has(j.id)).map(j=>row(j)).join(''):'<div class="empty">保存した求人はまだありません。<br>求人一覧のブックマークを押すと、ここから見返せます。 <a class="bodylink" href="#listing">求人一覧へ</a></div>'}
function section(title,body){return body&&body.length?'<section class="dtSection"><h3>'+title+'</h3>'+listBody(body)+'</section>':''}
const closeBtn='<button class="close" data-close aria-label="閉じる">'+icon('close')+'</button>';
const dialog=$('#modal');
function checkLabel(key, withTime){
  const entry = typeof REFRESH === 'undefined' ? null : REFRESH[key];
  const iso = entry?.checked;
  if(!iso || !Number.isFinite(Date.parse(iso))) return '未確認';
  const options = {timeZone:'Asia/Tokyo',month:'numeric',day:'numeric'};
  if(withTime && iso.length > 10){options.hour='2-digit';options.minute='2-digit';options.hour12=false}
  const date = new Intl.DateTimeFormat('ja-JP', options).format(new Date(iso));
  const state = entry?.state === 'error' ? ' · 取得失敗、前回分' : entry?.state === 'confirming' ? ' · 件数を再確認中' : '';
  return date + state + (key==='meta' && entry.total?' · 世界の求人票 '+entry.scanned+'/'+entry.total+'件を確認済み':'');
}
function showSources(){
  const byCompany = Object.entries(COMP).map(([key, c])=>{
    const st = typeof REFRESH === 'undefined' ? null : REFRESH[key];
    const changes = st?.state === 'ok' ? '（新規 '+st.added+'・掲載終了 '+st.closed+'・変更 '+st.changed+'）' : '';
    return '<p><a target="_blank" rel="noopener noreferrer" href="'+esc(c.url)+'">'+c.name+' 公式採用情報'+(isUS&&!['google','deepmind'].includes(key)?'（全勤務地）':'')+' ↗</a><br>最終確認 '+esc(checkLabel(key,true))+'（日本時間） · '+counts[key]+'件 '+changes+'</p>';
  }).join('');
  $('#dialogContents').innerHTML='<div class="modalbody source"><div class="modalhead"><h2 id="dialogTitle">出典・更新状況</h2>'+closeBtn+'</div><p>'+areaLabel+'を勤務地に含む公式求人を毎日照合します。複数勤務地の募集は同じ求人IDにつき1件です。Google Careers の組織欄が DeepMind の求人を独立して表示し、Google の件数から除外します。取得に失敗した会社は前回確認できた内容を表示します。Metaは公式一覧と確認済みの日本求人票を毎日照合し、ほかの個別票は順次読み取ります。表示件数は勤務地を確認できた求人の件数です。</p>'+byCompany+'<p>仕事内容・応募条件は公式情報の日本語要約または自動翻訳です。一部は公式原文で表示します。年収は'+areaLabel+'勤務に適用される金額を対象とします。応募時は個別の募集要項をご確認ください。</p></div>';
  dialog.showModal();
}
const freshness = $('#freshness');
freshness.style.cssText = 'display:block;line-height:1.6;font-size:.84rem;white-space:normal';
function showFreshness(){
  showPriorityCounts();
  const same=FEED_KEYS.every(k=>REFRESH[k]?.state==='ok' && REFRESH[k].checked===REFRESH.google.checked);
  const stamp=same ? esc(checkLabel('google',true))+' · 4社' : FEED_KEYS.map(k=>COMP[k].name+' '+esc(checkLabel(k,true))).join('<br>');
  freshness.innerHTML='<b>求人の最終確認（日本時間）</b><br>'+stamp;

}
showFreshness();

function applyJobSnapshot(rows, status) {
  if (!Array.isArray(rows) || !rows.length || rows.some(j => !j.id || !Object.hasOwn(COMP,j.company))
      || !Array.isArray(status.days) || FEED_KEYS.some(k => !status[k]?.state)) {
    throw new Error('Invalid job snapshot');
  }
  separateDeepMind(rows,status);
  const next = buildCatalog(rows);
  if (next.INDEX.size !== rows.length) throw new Error('Duplicate job IDs');
  const previousCategory = category;
  JOBS.splice(0, JOBS.length, ...rows);
  for (const key of Object.keys(REFRESH)) delete REFRESH[key];
  Object.assign(REFRESH, status);
  ({INDEX, counts, recommendationEvidence, paths, catList, searchable, sorted, byFit, companyJobs} = next);
  saved = new Set([...saved].filter(id => INDEX.has(id)));
  showFreshness();
  renderMarketUpdates();
  renderSaved();
  renderComparison();
  updateRoute('stay');
  if (!company && previousCategory && catList.includes(previousCategory)) {
    category = previousCategory;
    $('#category').value = category;
    renderList();
  }
  if (dialog.open && $('#dialogContents .source')) showSources();
}

'use strict';

// DeepMind belongs to the Google Careers feed. Preserve the site IDs, including
// those already saved by visitors, while presenting five disjoint groups.
const FEED_KEYS = ['google','openai','anthropic','meta'];
const isGoogle = j => j.company === 'google' || j.company === 'deepmind';
const isMapsPM = j => isGoogle(j) && rolePreference(j) === 'pdm' &&
  /\bmaps\b|マップ/i.test(j.title);
function separateDeepMind(rows,status) {
  const ids = new Set();
  const deep = j => j.team ? /^(?:Google )?DeepMind$/i.test(String(j.team).trim()) : /\bDeepMind\b/i.test(j.title);
  for (const j of rows) {
    if (isGoogle(j) && (j.company === 'deepmind' || deep(j))) {
      j.company='deepmind';
      ids.add(j.id);
    }
  }
  // A new fetch has the four original sources. Split each history item once.
  if (!status.google || status.deepmind) return;
  for (const day of status.days || []) {
    const g = day.companies?.google;
    if (!g) continue;
    const d = day.companies.deepmind = {state:g.state, checked:g.checked};
    for (const kind of ['added','closed','changed']) {
      const entries = g[kind] || [];
      const dm = j => j.team ? deep(j) : ids.has(j.id) || deep(j);
      d[kind] = entries.filter(dm);
      g[kind] = entries.filter(j=>!dm(j));
    }
  }
  status.deepmind = {state:status.google.state, checked:status.google.checked, attempt:status.google.attempt};
  const latest = status.days?.[0]?.companies;
  for (const key of ['google','deepmind']) {
    for (const kind of ['added','closed','changed']) status[key][kind]=latest?.[key]?.[kind]?.length || 0;
  }
}

// Interest is independent of education, years of experience and self-assessments.
function interestFor(job, preference) {
  const title=job.title || '', duties=job.googleRole?.duties || job.work || '';
  const target = isGoogle(job) ? 50 : 15;
  const role = preference==='pdm' ? [35,'PdM'] :
    preference==='sales' ? [10,'営業'] :
    /\b(?:product lead|product owner|product marketing|program manager|project manager|ux research|user research|consumer insights?|market research)\b/i.test(title) ? [25,'製品企画・調査・プロジェクト推進'] :
    /research|scientist|strateg(?:y|ist)|business development|applied ai|data analyst|insights|deployment lead/i.test(title) ? [20,'研究・分析・事業開発'] :
    [5,'その他の職種'];
  const scope=title+' '+duties;
  const field = /\bmaps\b|マップ/i.test(title) && isGoogle(job) ? [15,'Maps'] :
    /\b(?:AI|ML|LLMs?|Gemini|DeepMind|UX|search|machine learning|user (?:experience|research)|consumer (?:insights?|research)|model evaluation|data quality|data science|new business)\b|人工知能|機械学習|生成AI|ユーザー調査|新規事業|デジタルツイン/i.test(scope) ? [10,'AI・検索・データ・UX・新規事業'] :
    /analyt|data|research|measurement|partner|strateg|データ|調査|測定|戦略/i.test(scope) ? [5,'分析・調査・戦略・提携'] : [0,'関心分野の記載なし'];
  return {score:target+role[0]+field[0],target,role,field};
}

// Count each source bullet once. Do not count translated copies, experience
// snippets duplicated by the feed, or preference-only bullets as requirements.
function criteriaFor(job) {
  const google = job.googleRole;
  const raw = google ? {must:google.minimum, plus:google.preferred} : job.criteria;
  const items = {must:[],plus:[]}, seen = new Set();
  function append(kind, value, heading='') {
    for (const entry of fitParts(value)) {
      const lines = raw || heading==='応募対象' ? entry.split(/\r?\n|[•●]/u) : entry.split(/\r?\n|[•●]|。(?=\S)/u);
      for (const line of lines) {
        const text=line.replace(/^\s*[-*・]\s+/,'').trim();
        if (!text || /^(?:必須条件の区分は公式|職種固有の条件は歓迎欄|(?:minimum |preferred )?(?:qualifications|requirements)\s*:?$|(?:n\/?a|なし|記載なし|未確認)\.?$)/i.test(text)) continue;
        const key=text.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[.。\s]+$/,'').replace(/\s+/g,' ');
        if (seen.has(key)) continue;
        seen.add(key);
        const preferred=/^(?:募集が示す人物像|nice.to.have|preferred\b|bonus (?:if|points)|歓迎)|(?:歓迎|推奨|望ましい|a plus|is preferred)[。.!]?$/i.test(text);
        const section=preferred ? 'plus' : kind;
        items[section].push({text,key,heading});
      }
    }
  }
  append('must',raw?.must ?? job.must);
  if (isGoogle(job) && job.elig) append('must',job.elig,'応募対象');
  // The pre-upgrade summaries for some postings only have the year requirement
  // in a separate field. Google experience labels (e.g. "Mid") never count.
  if (!raw && !isGoogle(job) && typeof job.experience === 'string' && !/年|years?/i.test(String(job.must))) {
    append('must',job.experience,'経験');
  }
  append('plus',raw?.plus ?? job.plus);
  return items;
}

const stateLabels={yes:'満たす',unknown:'要確認',no:'不足'};
const checkCache=new WeakMap();
function summarizeChecks(rows) {
  const total=rows.length, met=rows.filter(i=>i.state==='yes').length;
  const unknown=rows.filter(i=>i.state==='unknown').length;
  return {rows,total,met,unknown,missing:total-met-unknown,rate:total ? Math.round(100*met/total) : null};
}
const judgment = (state,reason) => ({state,reason});
function automaticCheck(item) {
  const t=item.key;
  const yes=reason=>judgment('yes',reason), unknown=reason=>judgment('unknown',reason), no=reason=>judgment('no',reason);
  if (item.heading==='応募対象') return unknown('応募資格を公式の説明と照合してください。');
  // Only match whole, unambiguous requirements. An alternative such as
  // "or equivalent practical experience" stays open when the degree differs.
  if (/^(?:a )?bachelor(?:'s)?(?: or master's)? degree(?:,? or equivalent (?:practical )?experience)?$|^学士号?(?:または同等の実務経験)?$/i.test(t) ||
      /^bachelor's degree in [^.;]*\beconomics\b[^.;]*$/.test(t) && !/\band\b|\d|\bwith\b|\bplus\b/.test(t)) {
    return yes('取得済みの学士号が学歴条件に該当します。');
  }
  if (/^(?:ph\.?d\.?|doctorate|master's degree|博士号|修士号)/.test(t)) {
    if (/equivalent|同等|or |または|相当|pursuing|enrolled/.test(t)) return unknown('学位の代わりに認められる実務・研究経験を確認してください。');
    return no('取得済みの学位では届きません。在学中の課程は取得済みに含めません。');
  }
  if (/degree|学士|博士|修士|在学|currently (?:enrolled|pursuing)/.test(t)) return unknown('専攻・在籍条件や同等の実務経験が該当するか確認してください。');
  if (/^ability to communicate in japanese fluently(?: (?:to|as) [^.;]*)?$/.test(t) && !/english| and (?:\w+ly )?\w+ fluently/.test(t)) return yes('日本語での社内外の業務経験があります。');
  if (/^(?:日本語はネイティブ相当、英語は業務レベル|(?:business.level|professional) (?:proficiency in )?(?:english and japanese|japanese and english))$/.test(t)) return yes('日英での顧客対応・部門連携の経験があります。');
  if (/\b(?:english|japanese)\b|英語|日本語/.test(t)) return unknown('日英での実務経験があります。募集先が求める流暢さや追加条件を確認してください。');
  if (/^(?:[89]|[1-9]\d+)\+? years? of (?:industry |professional |relevant )?experience\b/.test(t) && !/\bor (?:with |at least )?\d|equivalent|advanced degree|bachelor|master|ph\.?d/.test(t)) {
    return no('記載された職歴を通算しても、必要な年数に届きません。');
  }
  const years=t.match(/^(\d+)\+? years? of experience in (product management|project management|(?:b2b )?sales)$/);
  if (years) {
    const documented={'product management':2,'project management':1,'sales':1,'b2b sales':1}[years[2]];
    return Number(years[1])<=documented ? yes('同職種で確認できる実務期間が必要年数に達しています。') :
      no('職種を限定すると、確認できた実務期間は必要年数に届きません。');
  }
  if (/^(?:experience (?:in|with) (?:product management|project management|market research|ux research|user research|survey design|b2b sales|model evaluation|data annotation|cross-functional collaboration)|experience (?:working|collaborating) with cross-functional teams|experience working with advertisers, agencies, or clients|experience in sales, business development, advertising, account management, marketing, or consulting|experience in advertising, consultative sales, business development, online media environment, or marketing role)$/.test(t)) return yes('実務経験に、この項目に該当する業務があります。');
  if (/^experience developing and pitching solutions through various channels .* to prospective customers$/.test(t)) return yes('複数の経路で顧客を開拓し、提案・導入まで担当した実績があります。');
  if (/^experience positioning and selling technical solutions in data management, analytics, infrastructure, or ai\/ml$/.test(t)) return yes('法人向けにAIの活用方法を提案し、受注した経験があります。');
  if (/^experience developing insights, business strategies, or recommendations based on data analysis$/.test(t)) return yes('分析結果を基に、製品改善や事業化を提案した経験があります。');
  if (/^experience (?:partnering|working) with (?:product management|engineering|product) (?:and engineering )?teams$/.test(t)) return yes('プロダクト・開発部門との協業実績があります。');
  if (/\d+\+?\s*(?:years?|年)/.test(t)) return unknown('指定分野での経験年数と担当範囲を確認してください。');
  if (/publications?|conference|journal|論文|査読/.test(t)) return unknown('対象となる論文の投稿・採択実績を確認してください。');
  if (/coding|python|sql|jax|tensorflow|pytorch|開発|実装/.test(t)) return unknown('自分で実装した範囲や、使用した技術の確認が必要です。');
  return unknown('この条件を満たす根拠を自動で確認できませんでした。');
}

function assessmentKey(job) {
  return 'orbit-assessment-v1:' + REGION + ':' + job.id;
}
function assessRequirements(job) {
  if (checkCache.has(job)) return checkCache.get(job);
  let overrides={};
  try { overrides=JSON.parse(localStorage.getItem(assessmentKey(job))||'{}')||{}; } catch {}
  const items=criteriaFor(job), result={};
  for (const kind of ['must','plus']) {
    const rows=items[kind].map(item=>{
      const auto=automaticCheck(item), key=kind+'|'+item.key;
      const manual=Object.hasOwn(stateLabels,overrides[key]) ? overrides[key] : '';
      return {...item,key,auto,manual,state:manual||auto.state};
    });
    result[kind]=summarizeChecks(rows);
  }
  checkCache.set(job,result);
  return result;
}
function saveChecks(job) {
  const {must,plus}=assessRequirements(job);
  const entries=[...must.rows,...plus.rows].filter(i=>i.manual).map(i=>[i.key,i.manual]);
  try {
    if (entries.length) localStorage.setItem(assessmentKey(job),JSON.stringify(Object.fromEntries(entries)));
    else localStorage.removeItem(assessmentKey(job));
    return true;
  } catch { return false; }
}
function rateLabel(job) {
  const r=assessRequirements(job).must;
  return r.total ? r.rate+'%（'+r.met+'/'+r.total+'）' : '未取得';
}
function compareRequirements(a,b) {
  const x=assessRequirements(a).must, y=assessRequirements(b).must;
  return (y.total ? y.met/y.total : -1)-(x.total ? x.met/x.total : -1);
}
function compareInterest(a,b) {
  return assessFit(b).score-assessFit(a).score || compareRequirements(a,b);
}
function orderedFor(list,order) {
  if(order==='requirements') return list.slice().sort((a,b)=>compareRequirements(a,b)||assessFit(b).score-assessFit(a).score);
  return list;
}

function checkCounts(r) {
  return r.total ? '満たす '+r.met+' · 要確認 '+r.unknown+' · 不足 '+r.missing : '項目を取得できませんでした';
}
function checkPanel(job) {
  const {must,plus}=assessRequirements(job);
  const card=(caption,rate,color,sub)=>`<div class="rate-card ${color}">
    <span>${caption}</span><strong>${rate===null?'—':rate+'%'}</strong>
    <span class="rate-track"><i style="width:${rate??0}%"></i></span><small>${sub}</small></div>`;
  const list=(kind,group)=>group.rows.map((item,i)=>{
    const label=(kind==='plus'?'歓迎':'応募')+'条件 '+(i+1);
    const options=Object.entries(stateLabels).map(([key,name])=>`<option value="${key}"${item.manual===key?' selected':''}>${name}</option>`).join('');
    return `<li class="req-item" data-state="${item.state}">
      <div><b>${label}</b><select aria-label="${label}の判定" data-kind="${kind}" data-index="${i}">
      <option value="">自動 · ${stateLabels[item.auto.state]}</option>${options}</select></div>
      <p lang="${/[ぁ-ん一-龥]/.test(item.text)?'ja':'en'}">${esc(item.text)}</p>
      <small>${item.manual?'自分の判定を適用中（自動判定は「'+stateLabels[item.auto.state]+'」）':esc(item.auto.reason)}</small></li>`;
  }).join('');
  const hasEdits=[...must.rows,...plus.rows].some(i=>i.manual);
  return `<div id="jobChecks">
    <div class="rate-grid">
    ${card('志向合致率',assessFit(job).score,'wish','企業・職種・分野')}
    ${card('要件充足率',must.rate,'qualified',must.total?must.met+' / '+must.total+' 項目を充足':'対象項目なし')}</div>
    <div class="req-summary" aria-live="polite">${checkCounts(must)}</div>
    ${job.elig?'<p class="elig-note">応募対象の指定あり · '+esc(fitParts(job.elig).join(' '))+'</p>':''}
    <details class="requirements" open><summary>${isGoogle(job)?'必須条件・応募対象':'主な応募条件'} <span>${must.total}項目</span></summary>
    <p class="req-note">${must.total?'「満たす」の割合です。要確認も分母に含みます。判定はこのブラウザに保存されます。':'公式求人票で条件を確認してください。充足率の計算対象外です。'}</p>
    <ol>${list('must',must)}</ol></details>
    ${plus.total?`<details class="requirements bonus"><summary>歓迎・人物像（採点外） <span>${plus.met}/${plus.total}項目</span></summary><ol>${list('plus',plus)}</ol></details>`:''}
    ${hasEdits?'<button type="button" class="checks-reset">この求人の判定を自動に戻す</button>':''}
    <p class="save-warning" role="status"></p>
  </div>`;
}

function changeCheck(input,reset=false) {
  const job=INDEX.get(activeJob);
  if(!job) return;
  const r=assessRequirements(job);
  const container=$('#jobChecks'), scroller=container.closest('.ins-scroll');
  const scroll=scroller.scrollTop;
  const open=Array.from(container.querySelectorAll('details'),n=>n.open);
  const focusSelector=reset?'summary':`[data-kind="${input.dataset.kind}"][data-index="${input.dataset.index}"]`;
  for (const kind of ['must','plus']) {
    const group=r[kind];
    group.rows.forEach((item,i)=>{
      if (reset) item.manual='';
      else if (kind===input.dataset.kind && i===Number(input.dataset.index)) item.manual=input.value;
      item.state=item.manual||item.auto.state;
    });
    r[kind]=summarizeChecks(group.rows);
  }
  const persisted=saveChecks(job);
  container.outerHTML=checkPanel(job);
  document.querySelectorAll('#jobChecks details').forEach((n,i)=>n.open=open[i]);
  $('#jobChecks '+focusSelector)?.focus({preventScroll:true});
  scroller.scrollTop=scroll;
  if (!persisted) $('#jobChecks .save-warning').textContent='保存できないため、この画面だけで反映しました。';
  $('#announcement').textContent='判定を変更しました。'+fitLabel(job);
  $('#inspector .ins-detail-header .match-pair').outerHTML=scoreBadge(job);
  byFit.sort(compareInterest);
  companyJobs[job.company]=byFit.filter(j=>j.company===job.company);
  renderList();
  renderSaved();
  renderComparison();
  showExplorerMap();
}
document.addEventListener('change',e=>{
  if (e.target.matches('#jobChecks select[data-kind]')) changeCheck(e.target);
});
document.addEventListener('click',e=>{
  if (e.target.matches('#jobChecks .checks-reset')) changeCheck(e.target,true);
});

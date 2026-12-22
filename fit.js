'use strict';
// Synonyms form one topic. Repeating the same term never increases a score.
const fitTopics = [
  ['消費者・市場調査', /usability|UX researchers?|user experience research|market research|consumer (?:research|insights?)|primary research|survey (?:research|design)|user (?:research|behaviou?r)|ux research|市場調査|消費者.{0,7}調査|調査設計|質問票|利用者調査|ユーザー調査/i, '市場調査で、消費者に何をどう尋ねるかを設計し、結果を意思決定につなげる。'],
  ['計算社会科学・行動再現', /computational social science|silicon sampling|synthetic respondents?|agent.based model|human behavio[u]?r|計算社会科学|社会シミュレーション|シリコンサンプリング|デジタルツイン/i, 'AIで個人の回答を再現し、行動や意識をどこまで捉えられるかを研究する。'],
  ['AI導入・評価', /\b(?:AI|artificial intelligence|machine learning|Gemini|LLMs?|agentic|generative AI|AI tools?|AI.enabled|AI.native|applied AI)\b|model eval|生成AI|大規模言語モデル|AI.{0,8}(?:導入|評価|試作|活用)|評価データ|機械学習/i, '生成AIを業務に導入し、出力の品質や再現性を評価する。'],
  ['プロダクト企画', /product (?:manage|strateg|roadmaps?|design|requirements?)|product lifecycle|product lifecycle|プロダクト(?:企画|マネジメント|戦略)|製品企画|優先順位.{0,12}リリース/i, 'ユーザーの課題を調べ、開発の優先順位を決め、製品改善につなげる。'],
  ['効果測定・実験', /incrementality|experiment(?:s|ation)?|measurement|a\/b test|statistical analysis|広告効果|効果測定|実験|統計分析|リフト実験/i, '本人とAIの回答の一致度や相関を測り、条件による違いを検証する。'],
  ['部門連携', /cross.functional|stakeholder|部門.{0,4}(?:横断|連携)/i, '事業・開発部門をまたいで意思決定と実行を支える。'],
  ['法人営業・提案', /consultative sales|enterprise sales|account (?:manage|strateg|executive)|sales (?:cycle|pitch|pipeline|target)|quota.carrying|pitch(?:ing)? solutions|prospective customers|customer outreach|提案営業|法人営業|新規顧客|顧客.{0,8}提案/i, '法人の課題を聞き、AIソリューションの提案・受注につなげる。'],
  ['プロジェクト推進・PMO', /(?:program|project) (?:manag|lead|delivery|plan)|workstreams?|milestones?|delivery roadmap|プロジェクト(?:の)?(?:管理|推進|計画)|進行管理|プログラム管理|PMO/i, '複数チームの進捗と品質を管理し、顧客・開発間で要件をすり合わせる。'],
  ['新規事業・顧客開拓', /business development|new business|new customer acquisition|greenfield|new markets?|market expansion|go.to.market|growth opportunities|pipeline generation|新規事業|新規開拓|事業開発|市場開拓/i, '新しい製品やサービスの市場機会を見つけ、顧客に提案して事業化を進める。'],
  ['事業戦略・営業企画', /go.to.market|\bGTM\b|business (?:strategy|strategies|plans?)|sales (?:strategy|operations)|strategy and operations|strategic planning|事業戦略|営業企画|市場投入戦略/i, '市場・顧客データを基に経営層に施策を提案し、関係部門と実行する。'],
  ['パートナー開発', /partner(?:ship)? (?:development|management|strategy)|strategic partnerships?|joint business plans?|partner ecosystem|partner sales|提携先|協業|パートナー.{0,5}(?:開拓|戦略|管理)/i, '社外の関係者と課題を整理し、事業開発・共同提案につなげる。']
];
const careerAxes = {
  'AI':'AI導入・評価', '営業':'法人営業・提案', '新規':'新規事業・顧客開拓', '戦略':'事業戦略・営業企画',
  '推進':'プロジェクト推進・PMO', '製品':'プロダクト企画', '提携':'パートナー開発', '調査':'消費者・市場調査', '測定':'効果測定・実験', '研究':'計算社会科学・行動再現'
};
const fitParts = value => [value].flat(Infinity).filter(Boolean).map(String);
const fitReviews = {
  '1594361795310835': [4,2,8,'利用者の行動から成長機会を見つけ、実験を設計し、結果を製品の発売判断につなげる。ユーザー理解・定量検証・PdMの経験を同時に生かせる。','分析または製品職4年以上に加え、SQL等でデータを扱った実務と実験を主導した経験も各4年以上。担当期間と成果の確認が必要。'],
  '1472040221613218': [3,1,5,'製品の利用フローから改善余地を見つけ、開発に着手する優先順位を定量化する。','同名の別求人。こちらは関連分野の修士号と職務経験8年を求める。'],
  '435020605866341': [4,2,8,'複雑な利用データと実験からKPIを定め、製品や投資の判断を支援する。調査設計と事業側への提案の両方を生かせる。','定量分析とSQL・Python・R等の実務が原則4年以上。製品の長期的な傾向を分析した実績を確認したい。'],
  '1435536035138632': [3,2,7,'広告主の課題をデータから読み、施策を提案する仕事。市場調査の顧客提案と近い。','運用型マーケティング・デジタルマーケティング・アカウント管理のいずれかで6年以上。該当する担当期間と広告運用の実績を確認したい。'],
  '1534802292037712': [2,1,5,'AIを使う業務改善や経営層への提案は重なる。主な責任は日本市場全体のB2Bマーケティング戦略と売上への貢献。','データに基づくB2Bマーケティング12年以上と、市場または主要事業のマーケティング責任者経験を求める。'],
  '1328138949105236': [4,1,6,'顧客の事業課題からエージェントの導入提案を組み立てる。AIソリューション営業と部門横断の導入経験が直結する。','法人営業10年以上と、商談の発掘から成約まで自ら進めた経験が条件。担当年数が応募判断の分かれ目。'],
  '1107571295091375': [0,0,2,'業務の中心はAPACの光回線・海底回線の設計、設定、現場導入。','光伝送ネットワークの実装・保守経験を確認できていない。'],
  '27754665087526682': [4,1,6,'質問票を作り、ユーザーの態度と行動を測って製品判断につなげる。市場調査と消費者行動研究を直接生かせる。','関連経験は学士で13年、修士で11年、博士で8年が目安。統計分析とRまたはPythonも求める。'],
  '1558754689628941': [4,1,6,'法人向けAIの製品戦略、社内導入、LLMの評価設計を担う。AI導入とPdMの双方に接点がある。','PdMまたはプロダクトデザイン10年以上に加え、大規模な企業向け製品を出荷した実績が必要。'],
  'openai-jf62c5edef5cec7d96377': [4,1,7,'行動ログ・実験・調査を組み合わせ、AIが信頼や意思決定に与える影響を測る仕事。本人とAIの回答のずれを検証する研究で培う測定の視点と、市場調査の設計経験を両方生かせるため、担当業務との接点が大きい。','調査設計には接点がある。博士号または同等の研究経験に加え、自ら主導した実証研究、因果推論、SQLとPythonまたはRによる再現可能な分析を成果物で示せるかが確認点。'],
  'openai-15': [4,2,8,'AIの試作と評価方法の設計は、企業でのAI導入やモデル検証の経験に近い。','自ら書いたPythonコードと、企業の本番環境で品質や信頼性を改善した具体例を確認したい。'],
  'openai-29': [3,2,8,'日本の消費者調査を製品の位置づけと発売判断に結びつける業務が、市場調査と製品企画の両方に重なる。','ハードウェア発売を主導した経験と、発売後の成果を確認したい。'],
  'google-30': [4,2,8,'利用者の課題を調べ、開発の優先順位を決めて新機能を出す。現在のPdM・UX改善と近い。','PdM経験5年、技術製品の企画からリリースまで2年を満たすかが重要。'],
  'google-35': [3,2,7,'広告の増分効果を実験で推定し、顧客の投資判断を支援する。調査・効果検証と顧客提案に接点がある。','広告分野での実装・測定・提案5年と、SQL等による分析基盤づくりの経験を確認したい。'],
  'anthropic-5': [3,0,4,'AIの経済・労働への影響をデータで実証する。計算社会科学の研究関心と重なる。','経済学の博士号と、企画から出版まで研究を主導した実績が応募条件。']
};
const fitCache = new WeakMap();
function fitFingerprint(job) {
  if (job.detailRevision) return job.detailRevision;
  const body = JSON.stringify([job.title,job.work,job.must,job.plus,job.experience,job.elig]);
  let hash = 2166136261;
  for (let i=0; i<body.length; i++) hash=Math.imul(hash^body.charCodeAt(i),16777619);
  return (hash>>>0).toString(16);
}
// Use the role in the title. A team name or a mention of another function in
// the requirements is not enough to classify a person as a PdM or a seller.
function rolePreference(job) {
  const title=String(job.title || '').normalize('NFKC').replace(/\s+/g,' ').trim();
  const role=title.split(/[,、|:]/,1)[0];
  const product=/\b(?:product[ -]managers?|pdm|growth pm)\b|プロダクト[ ・]?マネ[ー]?ジャー?/i;
  const productLead=/^(?:senior |group )?(?:director|head|vp|manager)(?: of|,) product management\b/i;
  const support=/\b(?:recruiter|recruitment|recruiting|assistant to|executive assistant|operations analyst|program manager|project manager)\b/i;
  if (!support.test(role) && (product.test(role) || productLead.test(title) ||
      /^(?:senior )?manager, (?:group )?product managers?\b/i.test(title))) return 'pdm';
  const sales=/\b(?:account (?:associate|executive|director|strategist|manager)|(?:field |partner |technical )?sales (?:representative|manager|executive|specialist|director|associate|lead|development|consultant|leader)|business development representative|industry manager|client partner)\b|\b(?:head|director|vp) of sales\b|(?:法人|提案|新規|個人|技術)営業|^営業(?!企画|事務|支援)/i;
  const salesTeam=/^(?:manager|director|head), (?:solution partner sales manager|account executives?|sales(?:,|$))/i;
  if (!/\b(?:technical account manager|account management operations|sales operations|sales enablement|sales strategy|sales support)\b/i.test(role)
      && (sales.test(role) || salesTeam.test(title) || /^sales$/i.test(role))) return 'sales';
  return '';
}
function assessFit(job) {
  if (fitCache.has(job)) return fitCache.get(job);
  const source=job.googleRole;
  const tasks=fitParts([job.work,source?.duties]), requirements=fitParts([job.must,source?.minimum,job.experience,job.elig]);
  const entry=isGoogle(job) ? googleReviews[job.sourceId] : undefined;
  const review=entry && entry.revision===source?.revision ? entry : null;
  const duties=tasks.join(' '), required=requirements.join(' ');
  const allText=[job.title,duties,required,...fitParts(job.plus),...fitParts(job.officialText)].join(' ');
  const topics=fitTopics.filter(([,re])=>re.test(allText));
  const aligned=fitTopics.filter(([,re])=>re.test(duties));
  const key=fitReviews[job.sourceId]?job.sourceId:job.id;
  const verified=!!review || (!isGoogle(job) && fitReviews[key] && fitVersions[key]===fitFingerprint(job));
  let rationale=tasks.find(t=>aligned.some(([,re])=>re.test(t))) || tasks[0];
  let condition=requirements.find(t=>/\d.{0,6}(?:years|年)|doctor|ph\.?d|博士|修士/i.test(t)) || requirements[0];
  if (review) {
    rationale=review.reason;
    condition=review.condition;
  } else if (verified) {
    [, , ,rationale,condition]=fitReviews[key];
  }
  const axes=review ? review.axes : Object.keys(careerAxes).filter(axis=>topics.some(([label])=>label===careerAxes[axis]));
  const overlap=review ? (review.work===4?'direct':review.work===3?'adjacent':review.work?'partial':'none') :
    aligned.some(([label])=>label!=='部門連携') ? 'adjacent' : axes.length || aligned.length ? 'partial' : 'none';
  const specialist=!verified && isGoogle(job) && /software engineer|hardware engineer|network engineer|data center technician|electrical engineer|attorney|counsel/i.test(job.title);
  const preference=rolePreference(job);
  const interest=interestFor(job,preference);
  const result={fromGoogle:isGoogle(job),axes,overlap:specialist && overlap==='adjacent'?'partial':overlap,
    review,score:interest.score,interest,preference,topics,aligned,verified:!!verified,rationale,condition};
  fitCache.set(job,result);
  return result;
}
function fitLabel(job) {
  return '志向合致率 '+assessFit(job).score+'% · 要件充足率 '+rateLabel(job);
}
function fitSummary(f) {
  if (f.verified) return f.rationale;
  if (f.aligned.length) {
    const labels=f.aligned.map(([label])=>label).join('」「');
    if (f.fromGoogle && f.rationale) {
      const duty=f.rationale.split(/(?<=[。.!?])\s*/u).find(line=>f.aligned.some(([,pattern])=>pattern.test(line))) || f.rationale;
      const excerpt=duty.length>160 ? duty.slice(0,160)+'…' : duty;
      return '「'+labels+'」に接点。担当業務から：'+excerpt;
    }
    return '担当業務に「'+labels+'」との接点。';
  }
  if (f.topics.length) return '「'+f.topics[0][0]+'」の記載あり。担当業務欄での一致は0件。';
  return 'プロフィールのテーマに一致する記述を検出できませんでした。';
}
function fitDetail(job) {
  const f=assessFit(job);
  const fields=[['担当業務の原文',job.googleRole?.duties],['必須条件の原文',job.googleRole?.minimum],['担当業務',job.work],['応募条件',job.must],['経験',job.experience],['応募対象',job.elig],
    ['歓迎条件',job.plus],['職種名',job.title],['公式原文',job.officialText]];
  const evidence=f.topics.map(([label,pattern,profile])=>{
    for(const [field,value] of fields) {
      for(const line of fitParts(value)) {
        const match=pattern.exec(line);
        if(!match) continue;
        const start=Math.max(0,match.index-45), end=Math.min(line.length,match.index+match[0].length+70);
        const quote=(start?'…':'')+esc(line.slice(start,match.index))+'<mark>'+esc(match[0])+'</mark>'+
          esc(line.slice(match.index+match[0].length,end))+(end<line.length?'…':'');
        return '<li><b>'+esc(label)+'</b><p>'+esc(profile)+'</p><small>求人票の'+field+'</small><blockquote>'+quote+'</blockquote></li>';
      }
    }
    return '<li>'+esc(label)+'（求人票全体で一致）</li>';
  });
  const {target,role,field}=f.interest;
  return '<section class="dtSection fit-panel">'+checkPanel(job)+
    '<details class="interest-detail"><summary>志向合致率 '+f.score+'% の内訳</summary>'+
    '<dl class="fit-breakdown"><div><dt>企業</dt><dd>'+target+' / 50</dd></div><div><dt>職種</dt><dd>'+role[0]+' / 35</dd></div><div><dt>関心分野</dt><dd>'+field[0]+' / 15</dd></div></dl>'+
    '<p>'+esc(COMP[job.company].name)+' · '+esc(role[1])+' · '+esc(field[1])+'</p>'+
    '<a class="profile-link" href="#profile">合致率の計算方法を見る →</a></details>'+
    '<h3>経験との接点</h3><p>'+esc(fitSummary(f))+'</p>'+
    (f.verified && f.condition?'<h3>応募前の確認点</h3><p>'+esc(f.condition)+'</p>':'')+
    (evidence.length?'<details><summary>求人票で見つかった関連キーワード</summary><ul class="fit-evidence">'+evidence.join('')+'</ul></details>':'')+
    '</section>';
}
const fitVersions = {
  "openai-15": "176890c6",
  "openai-29": "71a6090d",
  "anthropic-5": "53d07435",
  "google-30": "f065613f",
  "google-35": "719a254e",
  "1534802292037712": "8e3f45b602c25bddb1ef",
  "1435536035138632": "54363e67b6649416c538",
  "1328138949105236": "b045d7d75b5080247549",
  "1107571295091375": "e1d3e09113d3c667cd78",
  "openai-jf62c5edef5cec7d96377": "ff0ff14d",
  "435020605866341": "d499125bf9034de1d403",
  "1472040221613218": "f60cdd3b756b1a320c8a",
  "1594361795310835": "49c916b131b1f31d82bd",
  "1558754689628941": "1ba65c9deb3d6cb96be0",
  "27754665087526682": "7a6a987339ec2f5bb720"
};

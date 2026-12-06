'use strict';
// Synonyms form one topic. Repeating the same term never increases a score.
const fitTopics = [
  ['消費者・市場調査', /market research|consumer (?:research|insights?)|primary research|survey (?:research|design)|user (?:research|behaviou?r)|ux research|市場調査|消費者.{0,7}調査|調査設計|質問票|利用者調査|ユーザー調査/i],
  ['計算社会科学・行動再現', /computational social science|silicon sampling|synthetic respondents?|agent.based model|human behavio[u]?r|計算社会科学|社会シミュレーション|シリコンサンプリング|デジタルツイン/i],
  ['AI導入・評価', /\b(?:LLMs?|agentic|generative AI|AI tools?|AI.enabled|AI.native|applied AI)\b|model eval|生成AI|大規模言語モデル|AI.{0,8}(?:導入|評価|試作|活用)|評価データ/i],
  ['プロダクト企画', /product (?:manage|strateg|roadmap|design)|product lifecycle|プロダクト(?:企画|マネジメント|戦略)|製品企画|優先順位.{0,12}リリース/i],
  ['効果測定・実験', /incrementality|experiment(?:s|ation)?|measurement|a\/b test|statistical analysis|広告効果|効果測定|実験|統計分析|リフト実験/i],
  ['法人提案・部門連携', /solutions? selling|enterprise sales|client relationships?|cross.functional|stakeholder|顧客.{0,8}提案|部門.{0,4}(?:横断|連携)|法人営業/i]
];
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
  'openai-jf62c5edef5cec7d96377': [4,1,7,'AIが意思決定や信頼に与える影響を、行動ログ・実験・サーベイから解明する。計算社会科学と市場調査の接点が大きい。','博士号または同等の研究経験、自立して研究を設計・遂行した実績が条件。因果推論とSQL・PythonまたはRを用いた再現可能な分析を示せるかが重要。'],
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
function assessFit(job) {
  if (fitCache.has(job)) return fitCache.get(job);
  const tasks=fitParts(job.work), requirements=fitParts([job.must,job.experience,job.elig]);
  const duties=tasks.join(' '), required=requirements.join(' ');
  const allText=[job.title,duties,required,...fitParts(job.plus),...fitParts(job.officialText)].join(' ');
  const topics=fitTopics.filter(([,re])=>re.test(allText));
  const aligned=fitTopics.filter(([,re])=>re.test(duties));
  const relevant=fitTopics.filter(([,re])=>re.test(required));
  const core=aligned.filter(([label])=>label!== '法人提案・部門連携').length;
  const words=Math.min(3,topics.length);
  const key=fitReviews[job.sourceId]?job.sourceId:job.id;
  const verified=fitReviews[key] && fitVersions[key]===fitFingerprint(job);
  let work=Math.min(4,core+(aligned.length?1:0)), qualification=Math.min(2,relevant.length);
  let cap=8, rationale=tasks.find(t=>aligned.some(([,re])=>re.test(t))) || tasks[0];
  let condition=requirements.find(t=>/\d.{0,6}(?:years|年)|doctor|ph\.?d|博士|修士/i.test(t)) || requirements[0];
  if (verified) [work,qualification,cap,rationale,condition]=fitReviews[key];
  else if (/(?:currently|actively) (?:enrolled|pursuing).{0,55}(?:ph\.?d|doctor)|博士課程.{0,8}(?:在籍|在学)|経済学の博士号/i.test(required) || /intern.*\(phd\)/i.test(job.title)) cap=4;
  else if (/\b(?:1[0-9]|[2-9][0-9])\+? years|(?:1[0-9]|[2-9][0-9])年以上/i.test(required)) cap=6;
  if (!verified && /optical|silicon design|asic|firmware|electrical engineer|dental|attorney|legal counsel|network engineer|光伝送|回路設計|弁護士/.test(job.title.toLowerCase())) cap=Math.min(cap,4);
  const result={score:Math.max(1,Math.min(cap,words+work+qualification)),words,work,qualification,cap,topics:topics.map(([label,re])=>label+'（'+re.exec(allText)[0]+'）'),verified:!!verified,rationale,condition};
  fitCache.set(job,result);
  return result;
}
function fitLabel(job){return 'マッチ度 '+assessFit(job).score+' / 10'}
function fitDetail(job){
  const f=assessFit(job);
  const scope=f.verified?'求人票を個別に確認':'求人票からの自動仮評価';
  return '<section class="dtSection fit-panel"><h3>'+fitLabel(job)+'</h3><small>'+scope+'</small><p>'+esc(f.rationale||'職務本文の記載を確認できません。')+'</p><b>応募前の確認点</b><p>'+esc(f.condition||'具体的な応募条件は公式求人票で確認してください。')+'</p><details><summary>点数の内訳と一致ワード</summary><p>一致テーマ '+f.words+'/3、担当業務 '+f.work+'/4、応募条件 '+f.qualification+'/3。合計を1〜10に収め、経験年数・学位などの条件を考慮します。'+(f.cap<10?'この求人の上限は'+f.cap+'点です。':'')+'</p><p>'+esc(f.topics.join('、')||'基準ワードの一致なし')+'</p><small>同義語・繰り返しは1テーマ。個別確認では担当業務と経験の重なり、必須条件の充足を判定。自動仮評価は本文の該当テーマ数に基づき、応募条件は最大2点、総合は最大8点です。</small></details></section>';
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
  "openai-jf62c5edef5cec7d96377": "89778e4d",
  "435020605866341": "d499125bf9034de1d403",
  "1472040221613218": "f60cdd3b756b1a320c8a",
  "1594361795310835": "49c916b131b1f31d82bd",
  "1558754689628941": "1ba65c9deb3d6cb96be0",
  "27754665087526682": "7a6a987339ec2f5bb720"
};

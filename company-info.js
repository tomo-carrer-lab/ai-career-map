const HEADCOUNT = [
  {key:'openai',name:'OpenAI',entries:[
    {entity:'OpenAI Japan合同会社',count:'約70人',asOf:'2026年4月の社長取材',note:'日本法人の従業員数。',source:'週刊BCN+（4月13日掲載）',url:'https://www.weeklybcn.com/journal/keyperson/detail/20260413_214801.html'},
    {entity:'参考 · 日本法人の社会保険被保険者',count:'117人',asOf:'2026年11月',note:'社会保険の加入人数。従業員数とは集計対象が異なります。',source:'Compalyze（法人番号4010403030746）',url:'https://compalyze.co.jp/company/4010403030746'}]},
  {key:'anthropic',name:'Anthropic',entries:[
    {entity:'Anthropic Japan合同会社',count:'50人超',asOf:'2026年10月14日の記者説明会',note:'東京オフィス開設1周年に日本法人社長が説明した規模。',source:'PC Watch（記者説明会の取材）',url:'https://pc.watch.impress.co.jp/docs/news/2148019.html'}]},
  {key:'google',name:'Google',entries:[
    {entity:'グーグル合同会社',count:'2,000人',asOf:'公的データ更新 2026年2月13日',note:'在籍人数を数えた基準日は明記されていません。',source:'経済産業省 Gビズインフォ',url:'https://info.gbiz.go.jp/hojin/ichiran?hojinBango=1010401089234'},
    {entity:'グーグル・クラウド・ジャパン合同会社',count:'600人',asOf:'公的データ更新 2026年2月13日',note:'在籍人数を数えた基準日は明記されていません。',source:'経済産業省 Gビズインフォ',url:'https://info.gbiz.go.jp/hojin/ichiran?hojinBango=6010003022051'}],note:'国内の主要2法人の掲載値を合計すると2,600人です。'}
,
  {key:'meta',name:'Meta',entries:[],note:'日本法人の人数は確認できていません。'}
];
const US_HEADCOUNT = [
  {name:'OpenAI',entries:[{entity:'サンフランシスコ本社単独',count:'人数未確認'}, {entity:'参考 · サンフランシスコ・ベイエリア全域',count:'4,310人',asOf:'2026年9月11日掲載',source:'San Francisco Business Times',url:'https://www.bizjournals.com/sanfrancisco/news/2026/09/11/private-companies-list-construction-tech-law.html'}]},
  {name:'Anthropic',entries:[{entity:'サンフランシスコ市内の複数オフィス',count:'2,500人超',asOf:'2026年11月18日掲載',note:'同社が取材に回答。本社ビル単独の内訳は未確認。',source:'The San Francisco Standard',url:'https://sfstandard.com/2026/11/18/anthropic-stock-debut-san-francisco/'}]},
  {name:'Google',entries:[{entity:'マウンテンビュー市内 · Google LLC',count:'23,100人',asOf:'2025年6月期の市年次財務報告書 p.189',note:'市内の全拠点。Googleplex単独の内訳は未確認。',source:'City of Mountain View · Principal Employers',url:'https://www.mountainview.gov/home/showpublisheddocument/12666/639056544370000000'}]},
  {name:'Meta',entries:[{entity:'メンローパーク市内 · Meta',count:'15,110人',asOf:'2024–25年度の市年次財務報告書 p.229',note:'市内の全拠点。本社ビル単独の内訳は未確認。',source:'City of Menlo Park · Principal Employers',url:'https://www.menlopark.gov/files/sharedassets/public/v/1/administrative-services/documents/finance/annual-comprehensive-financial-reports/2025-city-of-menlo-park-acfr.pdf'}]}
];

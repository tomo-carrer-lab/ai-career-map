function renderMarketUpdates() {
  'use strict';
  const insertionPoint = document.querySelector('#map > .topgrid');
  if (!insertionPoint) return;

  const companies = Object.fromEntries(Object.entries(COMP).map(([key,value])=>[key,value.name]));
  const types = [
    {key: 'added', label: '新規掲載', short: '新規', sign: '＋'},
    {key: 'closed', label: '掲載終了', short: '終了', sign: '−'},
    {key: 'changed', label: '条件変更', short: '変更', sign: '↻'}
  ];
  const days = typeof REFRESH !== 'undefined' && Array.isArray(REFRESH.days) ? REFRESH.days : [];
  const headcounts = typeof HEADCOUNT === 'undefined' || !Array.isArray(HEADCOUNT) ? [] : HEADCOUNT;
  const section = el('section', 'market-updates');
  section.setAttribute('aria-label', (typeof REGION !== 'undefined' && REGION==='us'?'米国':'日本')+'の求人動向・企業データ・モデル評価');
  const old = document.querySelector('#map > .market-updates');
  const expanded = old?.querySelector('[aria-expanded="true"]')?.id;
  if (old) old.replaceWith(section);
  else insertionPoint.before(section);
  const actions = el('div', 'mu-actions');
  const panels = {};
  const buttons = {};
  let activePanel = '';
  let dayIndex = 0;
  let companyKey = '';

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function externalURL(raw) {
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  }

  function officialLink(label, raw) {
    const href = externalURL(raw);
    if (!href) return el('span', 'mu-note', label);
    const a = el('a', 'mu-source', label);
    a.href = href;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    return a;
  }

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  function selectControl(label, options, selected, onChange) {
    const wrapper = el('label', 'mu-field');
    const select = el('select');
    for (const [key, name] of options) {
      const option = el('option', '', name);
      option.value = key;
      select.append(option);
    }
    select.value = selected;
    select.addEventListener('change', () => onChange(select.value));
    wrapper.append(el('span', '', label), select);
    return wrapper;
  }

  function jpDate(date) {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    return parts ? parts[1] + '年' + Number(parts[2]) + '月' + Number(parts[3]) + '日' : date;
  }

  function checkedAt(iso) {
    const date = new Date(iso);
    if (!iso || Number.isNaN(date.valueOf())) return '';
    return new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(date) + ' JST';
  }

  function valueText(value) {
    if (value === null || value === undefined || value === '') return '記載なし';
    if (Array.isArray(value)) return value.length ? value.map(valueText).join('\n') : '記載なし';
    if (typeof value === 'object') {
      return Object.entries(value).map(([key, item]) => key + '：' + valueText(item)).join('\n');
    }
    return String(value);
  }

  function jobLink(job, key, kind) {
    let link;
    const current = job.id && (typeof INDEX === 'undefined' || INDEX.has(job.id));
    if (kind === 'closed' || !current) {
      link = officialLink(job.title || job.short || '募集職種', job.url);
    } else {
      link = el('a', 'mu-job-link', job.title || job.short || '募集職種');
      link.href = '#map/' + encodeURIComponent(key) + '?job=' + encodeURIComponent(job.id);
      link.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        requestAnimationFrame(() => {
          if (!matchMedia('(max-width:790px)').matches) insertionPoint.scrollIntoView({block:'start'});
        });
      });
    }
    return link;
  }

  function groupOfJobs(key, info, type) {
    const rows = list(info[type.key]);
    const block = el('section', 'mu-change-group');
    const label = key==='meta' && type.key==='added' ? 'この地域で初めて確認' : type.label;
    block.append(el('h4', 'mu-type mu-' + type.key, label + ' ' + rows.length + '件'));
    const jobs = el('ul', 'mu-job-list');
    for (const job of rows) {
      const row = el('li');
      row.append(jobLink(job, key, type.key));
      if (job.short && job.short !== job.title) row.append(el('div', 'mu-note', job.short));
      if (type.key === 'changed') {
        const fields = list(job.fields);
        if (!fields.length) row.append(el('p', 'mu-note', '変更箇所の詳細は公式募集要項で確認してください。'));
        for (const field of fields) {
          const details = el('div', 'mu-diff');
          details.append(el('b', 'mu-diff-label', field.label || '募集条件'));
          const dl = el('dl');
          for (const [label, value] of [['変更前',field.before], ['変更後',field.after]]) {
            dl.append(el('dt', '', label), el('dd', '', valueText(value)));
          }
          details.append(dl);
          row.append(details);
        }
      }
      jobs.append(row);
    }
    block.append(jobs);
    return block;
  }

  function stateText(info, start) {
    if (!info) return 'この日の記録はありません。';
    if (info.state === 'error') return '取得できなかったため、この日の増減は未確定です。';
    if (info.state === 'confirming') return '公式一覧の変化を再確認しています。確定後に反映します。';
    if (info.state !== 'ok') return 'この日の増減は未確認です。';
    if (info.baseline && !types.some(t => list(info[t.key]).length)) return '初回の在庫確認日です。次の照合から掲載の増減を表示します。';
    if (start && !types.some(t => list(info[t.key]).length)) return 'この日の掲載状況を比較の起点として記録しました。';
    if (!types.some(t => list(info[t.key]).length)) return '新規掲載・掲載終了・条件変更はありません。';
    return '';
  }

  function companyChanges(key, info, start) {
    const card = el('article', 'mu-company');
    const heading = el('div', 'mu-company-heading');
    heading.append(el('h3', '', companies[key]));
    if (info?.checked) heading.append(el('small', 'mu-note', '最終確認 ' + checkedAt(info.checked)));
    card.append(heading);
    const msg = stateText(info, start);
    if (msg) card.append(el('p', 'mu-status', msg));
    if (info) {
      for (const type of types) {
        if (list(info[type.key]).length) card.append(groupOfJobs(key, info, type));
      }
    }
    return card;
  }

  function historyItems(day, content) {
    content.replaceChildren();
    const keys = companyKey ? [companyKey] : Object.keys(companies);
    const records = keys.map(key => day.companies?.[key]).filter(Boolean);
    const allOK = records.length > 0 && records.every(record => record.state === 'ok');
    const totals = types.map(type => records.reduce((sum, record) => sum + list(record[type.key]).length, 0));
    if ((allOK && !day.start) || totals.some(Boolean) || (!day.start && records.some(record => record.state === 'ok'))) {
      const metrics = el('div', 'mu-totals');
      if (!allOK) metrics.append(el('span', 'mu-note', '確認済み分'));
      types.forEach((type, i) => metrics.append(el('strong', 'mu-total mu-' + type.key, type.short + ' ' + totals[i] + '件')));
      content.append(metrics);
    }
    if (day.start) content.append(el('p', 'mu-baseline', '記録開始日。以後、各日の掲載状況を直前の確認結果と比較します。'));
    if (keys.includes('meta') && day.companies?.meta) content.append(el('p','mu-note','Metaの新規件数は、この地域の求人として初めて確認した件数です。公式の掲載日とずれる場合があります。'));
    const cards = el('div', 'mu-cards');
    for (const key of keys) cards.append(companyChanges(key, day.companies?.[key], day.start));
    content.append(cards);
  }

  function renderHistory(panel) {
    if (!days.length) {
      panel.append(el('p', 'mu-status', '求人変更の履歴はまだ登録されていません。'));
      return;
    }
    const controls = el('div', 'mu-controls');
    const content = el('div', 'mu-results');
    controls.append(
      selectControl('確認日', days.map((day, index) => [String(index), jpDate(day.date)]), '0', value => {
        dayIndex = Number(value);
        historyItems(days[dayIndex], content);
      }),
      selectControl('企業', [['', '全企業'], ...Object.entries(companies)], '', value => {
        companyKey = value;
        historyItems(days[dayIndex], content);
      })
    );
    panel.append(controls, content);
    historyItems(days[dayIndex], content);
  }

  function renderHeadcounts(panel, records=headcounts) {
    if (!records.length) {
      panel.append(el('p', 'mu-status', '国内従業員数のデータはまだ登録されていません。'));
      return;
    }
    const cards = el('div', 'mu-cards mu-people');
    for (const company of records) {
      const card = el('article', 'mu-company');
      card.append(el('h3', '', company.name || companies[company.key] || '企業'));
      for (const record of list(company.entries)) {
        const entry = el('div', 'mu-entry');
        if (record.entity) entry.append(el('div', 'mu-note', record.entity));
        entry.append(el('strong', 'mu-count', record.count || '公表値を確認できず'));
        if (record.asOf) entry.append(el('div', 'mu-asof', record.asOf));
        if (record.note) entry.append(el('p', 'mu-status', record.note));
        if (record.url || record.source) entry.append(officialLink(record.source || '出典を見る', record.url));
        card.append(entry);
      }
      if (company.note) card.append(el('p', 'mu-status', company.note));
      if (!list(company.entries).length && !company.note) card.append(el('p', 'mu-status', '国内従業員数の公開情報を確認できていません。'));
      cards.append(card);
    }
    panel.append(cards);
  }

  function renderIntelligence(panel) {
    const index = REFRESH.intelligence;
    if (index) {
      panel.append(el('h3','','Artificial Analysis Intelligence Index'), el('p','mu-status',index.date+' 確認 · 公式一覧に表示された各社の最高スコア。モデル名には推論設定を含みます。'));
      const table = el('table','mu-index-table');
      const head = table.createTHead().insertRow();
      ['企業','モデル・設定','スコア'].forEach(label=>head.append(el('th','',label)));
      const body = table.createTBody();
      for (const item of index.rows) {
        const row = body.insertRow();
        [item.company,item.model,item.score].forEach(value=>row.append(el('td','',value)));
      }
      panel.append(table);
    }
    panel.append(officialLink('Artificial Analysis で全モデルの最新結果を見る ↗','https://artificialanalysis.ai/leaderboards/models'));
  }

  function toggle(key) {
    activePanel = activePanel === key ? '' : key;
    for (const name of Object.keys(panels)) {
      const open = activePanel === name;
      buttons[name].setAttribute('aria-expanded', String(open));
      panels[name].hidden = !open;
    }
  }

  section.append(actions);
  for (const [key, label, render] of [
    ['history','日別の求人変更',renderHistory],
    ['people','日本法人の従業員数',renderHeadcounts],
    ['hq','米国本社・周辺拠点の従業員数',panel=>renderHeadcounts(panel,US_HEADCOUNT)],
    ['intelligence','AIモデルのIntelligence評価',renderIntelligence]
  ]) {
    const btn = el('button', 'mu-toggle', label);
    btn.type = 'button';
    btn.id = 'mu-toggle-' + key;
    btn.setAttribute('aria-controls', 'mu-panel-' + key);
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => toggle(key));
    buttons[key] = btn;
    actions.append(btn);
    const panel = el('div', 'mu-panel');
    panel.id = 'mu-panel-' + key;
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-labelledby', btn.id);
    panels[key] = panel;
    section.append(panel);
    render(panel);
  }
  if (expanded) {
    const key = Object.keys(buttons).find(k => buttons[k].id === expanded);
    if (key) toggle(key);
  }
}
renderMarketUpdates();

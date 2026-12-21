(() => {
  'use strict';
  const start = $('#syncNow'), setup = $('#syncSetup'), input = $('#syncKey');
  const options = $('#syncOptions'), panel = $('#syncPanel'), use = $('#syncUse');
  const log = $('#syncLog'), stop = $('#syncStop'), note = $('#syncNote');
  const base = 'https://api.github.com/repos/tomo-carrer-lab/ai-career-map/actions';
  const workflow = base + '/workflows/refresh.yml';
  const github = $('#syncGithub');
  const key = 'orbit-pending-refresh-v1';
  const canConfigure = window.top === window.self && location.origin === 'https://tomo-carrer-lab.github.io'
    && location.pathname.startsWith('/ai-career-map/');
  const companies = Object.keys(COMP);
  const version = status => Math.max(0,...companies.map(k => Date.parse(status[k]?.attempt || status[k]?.checked) || 0));
  const format = new Intl.DateTimeFormat('ja-JP', {timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  // Only non-secret run information survives a region switch. Authorization is
  // confined to this document and is sent only to the fixed dispatch endpoint.
  let credential = '', pending = null, timer, busy = false, nextRunCheck = 0;

  function message(text, state = '') {
    note.dataset.state = state;
    note.textContent = text;
  }
  function expand(open) {
    panel.hidden = !open;
    options.setAttribute('aria-expanded', String(open));
    if (!open) { input.value = ''; $('#syncWarning').textContent = ''; }
  }
  function paint() {
    start.disabled = use.disabled = busy || !!pending;
    start.setAttribute('aria-busy', String(start.disabled));
    start.querySelector('span').textContent = pending ? '更新待ち' : busy ? '更新中…' : credential ? '公式求人を更新' : '求人を更新';
    stop.hidden = !pending;
    setup.hidden = !canConfigure || !!credential;
    start.title = credential ? '4社の公式情報を照合し、結果を自動で反映します' : '公開済みの最新データを読み込みます';
    $('#syncForget').hidden = !credential;
  }
  function saveRun(run) {
    clearTimeout(timer);
    pending = run;
    try {
      if (run) sessionStorage.setItem(key, JSON.stringify(run));
      else sessionStorage.removeItem(key);
    } catch {}
    log.hidden = !run;
    log.href = run?.id ? 'https://github.com/tomo-carrer-lab/ai-career-map/actions/runs/' + run.id : github.href;
    paint();
  }
  function finish(text, state, showRun = false) {
    const url = log.href;
    saveRun(null);
    if (showRun) { log.href = url; log.hidden = false; }
    message(text, state);
  }
  function statusText(updated) {
    const missing = companies.filter(k=>REFRESH[k]?.state !== 'ok').map(k=>COMP[k].name);
    const stamp = version(REFRESH);
    const label = (updated ? '公開データを反映しました。' : '公開データは最新です。') +
      areaLabel + ' ' + JOBS.length.toLocaleString('ja-JP') + '件' + (stamp ? ' · ' + format.format(stamp) + ' 照合（日本時間）' : '');
    finish(label + (missing.length ? '。' + missing.join('・') + ' は前回確認分を表示中です。' : ''),
      missing.length ? 'warn' : 'ok');
  }

  async function getData(file, name, hash) {
    const res = await fetch(file + '?t=' + Date.now(), {cache:'no-store', signal:AbortSignal.timeout(60000)});
    if (!res.ok) throw new Error('Snapshot unavailable');
    const bytes = await res.arrayBuffer();
    if (hash) {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2,'0')).join('');
      if (hex !== hash) throw new Error('Deployment in transition');
    }
    const source = new TextDecoder().decode(bytes).trim();
    const tag = 'const ' + name + ' = ';
    if (!source.startsWith(tag) || !source.endsWith(';')) throw new Error('Unexpected file');
    return JSON.parse(source.slice(tag.length,-1));
  }

  async function readLatest(run) {
    const info = await getData('job-snapshot.js','JOB_SNAPSHOT');
    const stamp = Date.parse(info.checked), region = info[REGION];
    if (!Number.isFinite(stamp) || !region?.jobs || !region.status) throw new Error('Invalid version');
    if (stamp < version(REFRESH)) throw new Error('Older deployment');
    if (run && stamp <= run.after) return false;
    if (run?.id && info.run !== run.id && Number(info.run) < Number(run.id)) return false;
    if (stamp === version(REFRESH)) return true;
    message('照合済みの求人と変更履歴を読み込んでいます…');
    const [jobs, status] = await Promise.all([
      getData(prefix + 'data.js','JOBS', region.jobs),
      getData(prefix + 'refresh-status.js','REFRESH', region.status)
    ]);
    if (version(status) !== stamp) throw new Error('Mismatched data');
    if (pending !== run) return false;
    applyJobSnapshot(jobs, status);
    return true;
  }

  function watch(run) {
    nextRunCheck = Date.now() + 20000;
    saveRun(run);
    expand(false);
    message(run.id ? '公式求人の照合を受け付けました。完了後に自動で反映します。' :
      'GitHub で実行後、公開データが更新されると自動で反映します。');
    timer = setTimeout(poll, 12000);
  }
  async function poll() {
    const run = pending;
    if (!run || busy) return;
    if (Date.now() - run.started > 90*60000) {
      finish('自動確認を終了しました。実行状況を確認してから、もう一度更新してください。','warn',true);
      return;
    }
    busy = true;
    try {
      const before = version(REFRESH);
      if (await readLatest(run)) {
        if (pending === run) statusText(version(REFRESH) > before);
        return;
      }
      if (pending !== run) return;
      if (Date.now() >= nextRunCheck) {
        nextRunCheck = Date.now() + 120000;
        // The Pages deployment can succeed even if one company failed.
        // The published manifest takes precedence over the overall conclusion.
        const url = run.id ? base + '/runs/' + run.id :
          workflow + '/runs?event=workflow_dispatch&branch=main&per_page=1';
        const response = await fetch(url, {credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});
        if (response.ok) {
          const data = await response.json();
          const item = run.id ? data : data.workflow_runs?.[0];
          if (pending !== run) return;
          if (item && (run.id || Date.parse(item.created_at) >= run.started - 15000)) {
            if (!run.id && Number.isSafeInteger(item.id)) { run.id = String(item.id); saveRun(run); }
            if (item.status === 'completed' && item.conclusion !== 'success' && Date.now() - Date.parse(item.updated_at) > 90000) {
              finish('新しい公開データを確認できませんでした。GitHub の実行結果をご確認ください。','warn',true);
              return;
            }
            message(item.status === 'completed' ? '公開データの反映を待っています…' :
              '照合処理の完了を待っています。ほかの求人も引き続き閲覧できます。');
          }
        }
      }
    } catch {
      if (pending === run) message('更新結果を確認できませんでした。自動で再確認します。','warn');
    } finally {
      busy = false;
      paint();
      if (pending === run) timer = setTimeout(poll, 20000);
    }
  }

  async function refresh() {
    if (pending || busy) return;
    busy = true;
    paint();
    log.hidden = true;
    const started = Date.now(), before = version(REFRESH);
    const direct = !!credential;
    try {
      if (!direct) {
        message('公開済みの最新データを確認しています…');
        await readLatest(null);
        statusText(version(REFRESH) > before);
        return;
      }
      message('日米の公式求人の照合をリクエストしています…');
      const response = await fetch(workflow + '/dispatches', {
        method:'POST', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
        headers:{Authorization:'Bearer ' + credential, Accept:'application/vnd.github+json', 'Content-Type':'application/json'},
        body:JSON.stringify({ref:'main'}), signal:AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        credential = '';
        expand(true);
        setup.open = true;
        message('照合を開始できませんでした。トークンの有効期限と Actions の書き込み権限を確認してください。','warn');
        return;
      }
      const data = response.status === 204 ? null : await response.json().catch(()=>null);
      const id = Number.isSafeInteger(data?.workflow_run_id) ? String(data.workflow_run_id) : '';
      watch({id, started, after:before});
    } catch {
      if (direct) {
        credential = '';
        log.href = github.href;
        log.hidden = false;
        message('照合を受け付けたか確認できません。再実行の前に GitHub で実行状況をご確認ください。','warn');
      } else {
        message('最新の公開データを取得できません。表示中の求人を残しました。少し待ってから再度お試しください。','warn');
      }
    } finally {
      busy = false;
      paint();
    }
  }
  start.addEventListener('click', refresh);
  options.addEventListener('click', () => expand(panel.hidden));
  $('#syncClose').addEventListener('click', () => { expand(false); options.focus(); });
  stop.addEventListener('click', () => finish('自動確認を停止しました。GitHub で開始した処理は続行します。','',true));
  github.addEventListener('click', event => {
    if (busy || pending) { event.preventDefault(); return; }
    watch({id:'', started:Date.now(), after:version(REFRESH)});
  });
  use.addEventListener('click', () => {
    if (!canConfigure || busy || pending) return;
    const value = input.value.trim();
    input.value = '';
    if (!/^github_pat_[a-zA-Z0-9_]{20,}$/.test(value)) {
      $('#syncWarning').textContent = 'GitHub の Fine-grained token を入力してください。';
      input.focus();
      return;
    }
    credential = value;
    expand(false);
    refresh();
  });
  function forget() { credential = ''; input.value = ''; paint(); }
  $('#syncForget').addEventListener('click', () => {
    forget(); expand(false); message('このページのワンクリック設定を解除しました。');
  });
  window.addEventListener('pagehide', forget);
  paint();
  try {
    const run = JSON.parse(sessionStorage.getItem(key));
    if (run && Number.isFinite(run.started) && Number.isFinite(run.after) && /^\d{0,19}$/.test(run.id)
        && Date.now() - run.started < 90*60000) {
      if (version(REFRESH) > run.after) statusText(true);
      else watch(run);
    } else sessionStorage.removeItem(key);
  } catch {}
})();

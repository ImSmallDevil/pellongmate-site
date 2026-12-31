{
  // 문의를 받을 주소. server/Code.gs를 Google Apps Script 웹 앱으로 배포한 뒤 그 주소를 넣습니다.
  // 예: 'https://script.google.com/macros/s/.../exec'
  // 비워 두면 방문자의 메일 앱을 열고, 파일 첨부 칸은 숨깁니다(메일 앱에는 파일을 넘길 수 없음).
  const FORM_ENDPOINT = 'https://script.google.com/macros/s/AKfycby3TEwyFPsYoEJC2DD5zfTjN0zRvxk5kswFnnK5XnaB23fE9wHPKvkS7mby7rieQ53D_A/exec';
  const EMAIL = 'pellongmate@pellongmate.kr';
  const PHONE = '010-8854-7836';

  const $ = id => document.getElementById(id);
  const form = $('form'), send = $('send'), status = $('status'), copy = $('copy');
  const sendLabel = FORM_ENDPOINT ? '문의 보내기' : '메일로 문의 보내기';
  send.textContent = sendLabel;

  // 아래 제한은 server/Code.gs에도 같은 값으로 있습니다.
  const MAX_FILES = 5, MAX_BYTES = 10 * 1024 * 1024;
  const ALLOWED = $('files').accept.split(',');
  let files = [];
  if (FORM_ENDPOINT) {
    $('attach').hidden = false;
    for (const el of document.querySelectorAll('.live')) el.hidden = false;
  }
  const size = n => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`;
  const showFiles = () => {
    $('file-list').replaceChildren(...files.map(file => {
      const li = document.createElement('li'), name = document.createElement('span'), remove = document.createElement('button');
      name.textContent = `${file.name} (${size(file.size)})`;
      remove.type = 'button';
      remove.textContent = '삭제';
      remove.setAttribute('aria-label', `${file.name} 삭제`);
      remove.addEventListener('click', () => {
        files = files.filter(f => f !== file);
        $('files-e').textContent = '';
        showFiles();
        $('files').focus();
      });
      li.append(name, remove);
      return li;
    }));
  };
  $('files').addEventListener('change', e => {
    const problems = new Set();
    for (const file of e.target.files) {
      const ext = '.' + file.name.split('.').pop().toLowerCase();
      if (files.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) continue;
      if (!ALLOWED.includes(ext)) problems.add(`${file.name}: 첨부할 수 없는 형식입니다.`);
      else if (!file.size) problems.add(`${file.name}: 빈 파일입니다.`);
      else if (files.length >= MAX_FILES) problems.add(`파일은 ${MAX_FILES}개까지 첨부할 수 있습니다.`);
      else if (files.reduce((sum, f) => sum + f.size, file.size) > MAX_BYTES) problems.add(`${file.name}: 합계 10MB를 넘어 첨부하지 못했습니다.`);
      else files.push(file);
    }
    e.target.value = '';
    $('files-e').textContent = [...problems].join(' ');
    showFiles();
  });
  const encode = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, type: file.type, data: reader.result.split(',')[1] });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  $('motion').addEventListener('click', e => {
    const paused = $('scene').classList.toggle('paused');
    e.currentTarget.textContent = paused ? '움직임 다시 켜기' : '움직임 멈추기';
  });

  // AI 활용 예시: 탭을 고르면 신호가 지나간 뒤 결과가 나타난다
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const panelOf = tab => $(tab.getAttribute('aria-controls'));
  const play = panel => {
    panel.classList.remove('play');
    void panel.offsetWidth;
    panel.classList.add('play');
  };
  const select = tab => {
    for (const t of tabs) {
      t.setAttribute('aria-selected', String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
      panelOf(t).hidden = t !== tab;
    }
    play(panelOf(tab));
  };
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    seen.disconnect();
    play(panelOf(tabs.find(t => t.tabIndex === 0)));
  }, { threshold: .4 });
  seen.observe(document.querySelector('.stage'));
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', e => {
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = tabs.at(to % tabs.length);
      next.focus();
      select(next);
    });
  });

  const rules = {
    name: el => el.value.trim() ? '' : '이름을 입력해 주세요.',
    phone: el => {
      const digits = el.value.replace(/\D/g, '');
      if (!digits) return '전화번호를 입력해 주세요.';
      return digits.length >= 8 && digits.length <= 13 ? '' : '전화번호를 다시 확인해 주세요. 예: 010-1234-5678';
    },
    message: el => el.value.trim() ? '' : '문의내용을 입력해 주세요.',
    agree: el => el.checked ? '' : '동의해 주셔야 문의를 보낼 수 있습니다.',
  };
  const check = id => {
    const message = rules[id]($(id));
    $(id + '-e').textContent = message;
    $(id).setAttribute('aria-invalid', String(Boolean(message)));
    return !message;
  };
  for (const id of Object.keys(rules)) {
    $(id).addEventListener('input', () => { if ($(id).getAttribute('aria-invalid') === 'true') check(id); });
  }

  const asText = data => `이름: ${data.get('name')}\n전화번호: ${data.get('phone')}\n문의 종류: ${data.get('topic')}\n\n${data.get('message')}`;
  let lastText = '';

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (send.disabled) return;
    copy.hidden = true;
    status.textContent = '';
    const bad = Object.keys(rules).filter(id => !check(id));
    if (bad.length) { $(bad[0]).focus(); return; }

    const data = new FormData(form);
    if (data.get('_gotcha')) return;
    lastText = asText(data);
    const subject = `[홈페이지 문의] ${data.get('topic')} - ${data.get('name')}`;

    if (!FORM_ENDPOINT) {
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lastText.replace(/\r?\n/g, '\r\n'))}`;
      status.textContent = `메일 앱에서 보내기를 누르면 문의가 접수됩니다. 메일 앱이 열리지 않으면 내용을 복사해 ${EMAIL}로 보내 주세요.`;
      copy.hidden = false;
      return;
    }

    send.disabled = true;
    send.textContent = '보내는 중';
    try {
      // 문자열로 보내면 text/plain이 되어 Apps Script가 지원하지 않는 사전 요청(CORS preflight)이 생기지 않습니다.
      const body = JSON.stringify({ ...Object.fromEntries(data), files: await Promise.all(files.map(encode)) });
      const res = await fetch(FORM_ENDPOINT, { method: 'POST', body });
      if (!res.ok || !(await res.json()).ok) throw new Error('접수 실패');
      form.reset();
      files = [];
      $('files-e').textContent = '';
      showFiles();
      status.textContent = '문의가 접수되었습니다. 남겨 주신 번호로 연락드리겠습니다.';
    } catch {
      status.textContent = `문의를 보내지 못했습니다. 잠시 후 다시 시도하거나 ${PHONE}으로 전화해 주세요.`;
      copy.hidden = false;
    } finally {
      send.disabled = false;
      send.textContent = sendLabel;
    }
  });

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(lastText);
      status.textContent = `복사했습니다. ${EMAIL}로 보내 주세요.`;
    } catch {
      status.textContent = `복사하지 못했습니다. ${PHONE}으로 전화해 주세요.`;
    }
  });
}

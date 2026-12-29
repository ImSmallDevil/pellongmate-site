{
  // 문의를 받을 주소. Formspree 같은 폼 서비스의 주소를 넣으면 홈페이지에서 바로 전송됩니다.
  // 예: 'https://formspree.io/f/abcdwxyz'
  // 비워 두면 방문자의 메일 앱을 열어 내용을 채워 줍니다.
  const FORM_ENDPOINT = '';
  const EMAIL = 'pellongmate@pellongmate.kr';
  const PHONE = '010-8854-7836';

  const $ = id => document.getElementById(id);
  const form = $('form'), send = $('send'), status = $('status'), copy = $('copy');
  const sendLabel = FORM_ENDPOINT ? '문의 보내기' : '메일로 문의 보내기';
  send.textContent = sendLabel;

  $('motion').addEventListener('click', e => {
    const paused = $('scene').classList.toggle('paused');
    e.currentTarget.textContent = paused ? '움직임 다시 켜기' : '움직임 멈추기';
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
      data.set('_subject', subject);
      const res = await fetch(FORM_ENDPOINT, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(res.status);
      form.reset();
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

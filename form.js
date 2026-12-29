// صفحة المدرس: تفتح الاستمارة برمز ومفتاح من الرابط بعد #، وتشفّر الإجابة على جهاز المدرس، وترسل كل طالب مرة واحدة. بلا حساب وبلا مكتبات.
(() => {
  'use strict';
  const app = document.getElementById('app'), cfg = window.FORM_CONFIG, enc = new TextEncoder(), dec = new TextDecoder();
  // الرمز والمفتاح بعد # فلا يصلان إلى خادم الصفحة. يُقبل ما يلتصق بالرابط عند نسخه: مسافة أو نقطة أو قوس أو علامة اتجاه مخفية
  const hash = (() => { try { return decodeURIComponent(location.hash); } catch { return location.hash; } })(), m = /(?:^|[^A-Za-z0-9_-])([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(hash), token = m?.[1], key = m?.[2];
  const b64 = (b) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, raw = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const aes = (use) => crypto.subtle.importKey('raw', raw(key), 'AES-GCM', false, [use]);
  const seal = async (ad, v) => { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(ad) }, await aes('encrypt'), enc.encode(JSON.stringify(v)))), o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return b64(o); };
  const open = async (ad, p) => { const b = raw(p); return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(ad) }, await aes('decrypt'), b.subarray(12)))); };
  /** النص يوضع بـ textContent دائماً، فلا يُنفَّذ شيء من محتواه */
  const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in e && k !== 'role') e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter((x) => x !== null)); return e; };
  const show = (...kids) => { app.replaceChildren(...kids.filter((x) => x !== null)); scrollTo(0, 0); }, stop = (title, text, again) => show(el('section', { className: 'card' }, el('h1', { textContent: title }), el('p', { textContent: text }), again ? el('button', { className: 'primary', textContent: 'إعادة المحاولة', onclick: again }) : null));
  const call = async (fn, body) => {
    let r; try { r = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: cfg.key, 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); } catch { throw new Error('net'); }
    let j = null; try { j = await r.json(); } catch { /* ليس من الخادم */ } if (r.ok && j) return j; throw new Error(j?.message === 'fr_form_gone' ? 'gone' : j?.message === 'fr_form_sent' ? 'sent' : 'net');
  };
  const GONE = ['انتهى هذا الرابط', 'انتهت مدته أو أُغلق. اطلب رابطاً جديداً من المرشد التربوي.'];
  let F, sent, until; const drafts = new Map();

  function list(note) {
    const left = F.students.length - sent.size;
    show(el('header', {}, el('h1', { textContent: 'استمارة تقييم الطلاب' }), el('p', { className: 'sub', textContent: [F.school, `المادة: ${F.subject}`, `المدرس: ${F.teacher}`].filter(Boolean).join('، ') })), note,
      left ? el('p', { textContent: `بقي ${left} من ${F.students.length}. اختر طالباً، واملأ ما تعرفه، ثم أرسل. لكل طالب إرسال واحد.` }) : el('div', { className: 'msg ok', role: 'status', textContent: 'تم إرسال كل التقييمات. شكراً لك، ويمكنك إغلاق الصفحة.' }),
      el('section', { className: 'card', 'aria-label': 'الطلاب' }, ...F.students.map((s, n) => el('button', { className: 'who', disabled: sent.has(n), onclick: () => form(n) }, el('span', {}, el('b', { textContent: s.name }), el('small', { textContent: s.section })), el('span', { className: `tag ${sent.has(n) ? 'ok' : ''}`, textContent: sent.has(n) ? 'تم الإرسال' : 'تقييم' })))),
      el('p', { className: 'sub', textContent: `الرابط يعمل حتى ${new Date(until).toLocaleDateString('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' })}. لا تعطه لأحد.` }));
  }
  function form(n) {
    const s = F.students[n], a = drafts.get(n) ?? { levels: {}, strengths: [], weaknesses: [], more: '', behavior: '', notes: '', advice: '' }; drafts.set(n, a);
    const one = (r, i) => el('fieldset', {}, el('legend', { textContent: r }), el('div', { className: 'opts' }, ...F.scale.map((v) => el('label', { className: 'pick' }, el('input', { type: 'radio', name: `r${i}`, checked: a.levels[r] === v, onchange: () => { a.levels[r] = v; } }), v))));
    const many = (title, k, tags) => el('fieldset', {}, el('legend', { textContent: title }), el('div', { className: 'opts many' }, ...tags.map((t) => el('label', { className: 'pick' }, el('input', { type: 'checkbox', checked: a[k].includes(t), onchange: (e) => { a[k] = e.target.checked ? [...a[k], t] : a[k].filter((x) => x !== t); } }), t))));
    const text = (title, k, max, area = true) => el('label', { className: 'text' }, title, el(area ? 'textarea' : 'input', { ...(area ? { rows: 2 } : { type: 'text' }), maxLength: max, value: a[k], oninput: (e) => { a[k] = e.target.value; } }));
    const err = el('div', { className: 'msg err', role: 'alert', hidden: true }), fail = (t) => { err.textContent = t; err.hidden = false; err.scrollIntoView({ block: 'center' }); }, back = el('button', { textContent: 'رجوع إلى الأسماء', onclick: () => list(null) }), send = el('button', { className: 'primary', textContent: 'إرسال التقييم' });
    let sure = false; send.onclick = async () => {
      err.hidden = true; const full = Object.keys(a.levels).length || a.strengths.length || a.weaknesses.length || ['more', 'behavior', 'notes', 'advice'].some((k) => a[k].trim()); if (!full) return fail('اختر تقييماً واحداً على الأقل، أو اكتب ملاحظة.');
      if (!sure) { sure = true; send.textContent = 'تأكيد الإرسال؟ لا يمكن التعديل بعده'; return; } send.disabled = back.disabled = true; send.textContent = 'جارٍ الإرسال…';
      try { await call('fr_form_send', { p_token: token, p_n: n, p_payload: await seal(`answer|${n}`, { v: 1, ...a }) }); sent.add(n); drafts.delete(n); list(el('div', { className: 'msg ok', role: 'status', textContent: `تم إرسال تقييم ${s.name}.` })); }
      catch (e) { if (e.message === 'sent') { sent.add(n); drafts.delete(n); list(el('div', { className: 'msg ok', role: 'status', textContent: `وصل تقييم ${s.name} من قبل، ولا يُرسل مرتين.` })); } else if (e.message === 'gone') stop(...GONE); else { send.disabled = back.disabled = false; sure = false; send.textContent = 'إرسال التقييم'; fail('لم يصل التقييم. تحقق من الإنترنت وأعد الإرسال. ما كتبته باقٍ هنا.'); } }
    };
    show(el('header', {}, el('h1', { textContent: s.name }), el('p', { className: 'sub', textContent: `${s.section}، ${F.subject}` })), el('section', { className: 'card' }, ...F.rows.map(one)), el('section', { className: 'card' }, many('نقاط القوة', 'strengths', F.strengths), text('غيرها', 'more', 120, false)), el('section', { className: 'card' }, many('نقاط تحتاج إلى دعم', 'weaknesses', F.weaknesses)),
      el('section', { className: 'card' }, text('المشكلات السلوكية', 'behavior', 500), text('ملاحظات', 'notes', 500), text('التوصيات', 'advice', 500), el('p', { className: 'sub', textContent: 'لا تكتب هنا معلومات صحية أو عائلية. أخبر المرشد التربوي بها مباشرة.' })), err, send, back);
  }
  async function start() {
    if (hash.length < 2) return stop('استمارة تقييم الطلاب', 'الصفحة تعمل. تُفتح الاستمارة من الرابط الذي يرسله لك المرشد التربوي في واتساب، لا من هذا العنوان وحده.');
    if (!token) return stop('الرابط غير كامل', 'انسخ الرابط كله كما وصلك في واتساب، ثم افتحه.'); if (!cfg?.url || !globalThis.crypto?.subtle) return stop('تعذّر فتح الاستمارة', 'افتح الرابط بمتصفح حديث مثل Chrome.');
    show(el('p', { role: 'status', textContent: 'جارٍ فتح الاستمارة…' }));
    try { const r = await call('fr_form_open', { p_token: token }); F = await open('form', r.p); sent = new Set(r.sent); until = r.until; list(null); }
    catch (e) { if (e.message === 'gone') stop(...GONE); else if (e.message === 'net') stop('لا يوجد اتصال', 'تعذّر الوصول إلى الاستمارة. تحقق من الإنترنت.', start); else stop('الرابط غير كامل', 'انسخ الرابط كله كما وصلك في واتساب، ثم افتحه.'); }
  }
  addEventListener('beforeunload', (e) => { if ([...drafts.values()].some((a) => Object.keys(a.levels).length || a.strengths.length || a.weaknesses.length || a.behavior || a.notes || a.advice || a.more)) e.preventDefault(); });
  // لصق الرابط الكامل والصفحة مفتوحة: يتغير ما بعد # وحده، والمتصفح لا يعيد التحميل من نفسه
  addEventListener('hashchange', () => location.reload());
  void start();
})();

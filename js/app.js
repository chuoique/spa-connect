/*
 * app.js - giao diện app spa.
 * Màn hình: ghép máy -> (tạo quản trị) -> đăng nhập -> giao diện theo vai trò.
 * Quyền thật sự được máy chủ kiểm tra; ở đây chỉ ẩn bớt những gì vai trò không dùng.
 *
 * Thêm màn hình mới: viết hàm vXxx(el), thêm vào VIEWS và TABS.
 */
(() => {
'use strict';
const APP_VERSION = 'Clinic 0.50';
const $ = s => document.querySelector(s);

// ---------- tiện ích giao diện ----------
// Ngôn ngữ: chữ hiện ra (con chữ, placeholder, title) đi qua T() -> tiếng Anh nếu đã chọn (js/i18n.js)
const T = s => (window.I18N ? I18N.t(s) : s);
const TR_ATTR = { placeholder: 1, title: 1, 'aria-label': 1, alt: 1 };
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : TR_ATTR[k] ? T(v) : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c instanceof Node ? c : (typeof c === 'string' ? T(c) : String(c)));
  return el;
}
const money = n => (Math.round(n || 0)).toLocaleString('vi-VN') + ' đ';
const pad = n => String(n).padStart(2, '0');
const hm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dmy = ms => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dayLabel = ms => { const d = new Date(ms); return `${(window.I18N && I18N.wd(d.getDay())) || WD[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dateVal = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fromInputs = (date, time) => new Date(`${date}T${time || '00:00'}`).getTime();
const ROLE = { sysadmin: 'Quản trị hệ thống', chairman: 'Chủ tịch HĐQT', ceo: 'Tổng giám đốc', owner: 'Trợ lý TGĐ', reception: 'Lễ tân', technician: 'Kỹ thuật viên', customer: 'Khách hàng' };
// 3 cấp quản trị đều toàn quyền (máy chủ kiểm tra); cấp thấp không cấp/sửa được tài khoản cấp cao hơn
const RANK = { sysadmin: 4, chairman: 3, ceo: 2, owner: 1 };   // sysadmin: chỉ cấp trên máy chủ, ẩn khỏi danh sách
const myRole = () => (S.me && RANK[S.me.role]) ? 'owner' : (S.me && S.me.role);
const STATUS = { requested: 'Chờ xác nhận', proposed: 'Chờ khách đồng ý', booked: 'Đã đặt', arrived: 'Đã đến', in_service: 'Đang làm', done: 'Xong', cancelled: 'Đã hủy', no_show: 'Không đến' };
const METHOD = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' };
const chip = st => h('span', { class: 'chip ' + st }, STATUS[st] || st);

let toastTimer;
function toast(msg, bad) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, T(msg));
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), bad ? 4500 : 2200);
}
async function api(op, args, quiet) {
  try { return await Conn.request(op, args); }
  catch (e) { if (!quiet) toast(e.message, true); throw e; }
}
function sheet(title, body, actions) {
  const close = () => scrim.remove();
  const scrim = h('div', { class: 'scrim', onclick: e => { if (e.target === scrim) close(); } },
    h('div', { class: 'sheet' },
      h('div', { class: 'bar' }, h('h2', {}, title), h('button', { class: 'x', onclick: close, 'aria-label': 'Đóng' }, '✕')),
      body,
      actions && h('div', { class: 'row' }, actions)));
  document.body.append(scrim);
  const f = scrim.querySelector('input,select,textarea'); if (f && !('ontouchstart' in window)) f.focus();
  return close;
}
function field(label, input) { return h('label', { class: 'f' }, label, input); }

// Bỏ dấu tiếng Việt để tìm: "Nguyễn Lân" -> "nguyen lan"
const vn = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// Ô chọn gõ để lọc (thay cho danh sách thả xuống dài). el.value = id đã chọn, el.text = chữ đang gõ.
function combo(items, label, selectedId, placeholder, onChange) {
  let value = selectedId || '';
  const cur = items.find(i => i.id === selectedId);
  const inp = h('input', { placeholder, value: cur ? label(cur) : '', autocomplete: 'off' });
  const box = h('div', { class: 'pick', hidden: true });
  const pick = i => { value = i ? i.id : ''; inp.value = i ? label(i) : ''; box.hidden = true; if (onChange) onChange(i); };
  const show = () => {
    const q = vn(inp.value), list = items.filter(i => !q || vn(label(i)).includes(q)).slice(0, 40);
    box.replaceChildren(...list.map(i => h('button', { type: 'button', onmousedown: e => e.preventDefault(), onclick: () => pick(i) }, label(i))));
    box.hidden = !list.length;
  };
  inp.addEventListener('focus', show);
  inp.addEventListener('click', () => { if (box.hidden) show(); });
  inp.addEventListener('input', () => { value = ''; if (onChange) onChange(null); show(); });
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) box.hidden = true; }, 150));
  inp.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); box.hidden = true; } });
  // bấm vào danh sách (kể cả thanh cuộn) không làm ô nhập mất chọn -> danh sách không biến mất giữa chừng
  box.addEventListener('mousedown', e => e.preventDefault());
  const el = h('div', { class: 'combo' }, inp, box);
  // bấm / chạm RA NGOÀI ô + danh sách -> ẩn gợi ý (không chỉ dựa vào "blur": chạm vùng trống trên iPhone, kéo cuộn...
  // không làm ô nhập mất chọn). Ô đã bị gỡ khỏi trang thì bỏ theo dõi.
  const outside = e => {
    if (!el.isConnected) { if (el._seen) document.removeEventListener('pointerdown', outside, true); return; } el._seen = 1;
    if (!box.hidden && !el.contains(e.target)) box.hidden = true;
  };
  document.addEventListener('pointerdown', outside, true);
  Object.defineProperty(el, 'value', { get: () => value });
  Object.defineProperty(el, 'text', { get: () => inp.value.trim() });
  return el;
}

// Ảnh QR (thư viện qrcode-generator, chép sẵn trong lib/)
function qrImg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return h('img', { src: q.createDataURL(8, 2), alt: text });
}
function busy(btn, p) { btn.disabled = true; return p.finally(() => { btn.disabled = false; }); }

// ---------- trạng thái app ----------
const S = { welcome: null, me: null, tab: null, services: [], staff: [], view: null, viewTopic: null, log: [] };
Conn.on('log', l => { S.log.push(l); if (S.log.length > 200) S.log.shift(); });

const LOGO = () => h('img', { class: 'brandlogo', src: 'logo.png', alt: 'MND Citta Laser Clinic' });

// ---------- màn hình: ghép máy ----------
function guessName() {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Điện thoại Android' : /Windows/.test(ua) ? 'Máy tính Windows' : /Mac/.test(ua) ? 'Máy Mac' : 'Thiết bị';
}
// Địa chỉ app (mã QR cài app / mã ghép dạng link) và mã spa mặc định: khách đưa mã cho lễ tân quét thì app
// chưa biết spa nào -> lấy ?spa= trên link cài, hoặc mã spa này (app này là app riêng của MND Citta)
const APP_URL = 'https://chuoique.github.io/spa-connect/';
const DEFAULT_SPA = 'WWYZFK';
const URLQ = new URLSearchParams(location.search);
function defaultSpa() {
  const q = (URLQ.get('spa') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (q.length === 6) { try { localStorage.setItem('spa-mac-dinh', q); } catch {} return q; }
  try { const s = localStorage.getItem('spa-mac-dinh'); if (s && s.length === 6) return s; } catch {}
  return DEFAULT_SPA;
}
// Mã ghép trong chuỗi quét được: link ".../?ghep=XXXXXX-XXXXXX" hoặc chính mã
function pairCodeFrom(txt) {
  const s = String(txt || '').trim();
  const m = /[?&]ghep=([A-Za-z0-9-]+)/.exec(s);
  const c = (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 12 ? `${c.slice(0, 6)}-${c.slice(6)}` : null;
}

// ---------- cài app vào màn hình chính ----------
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
let installEvt = null;   // Android / máy tính (Chrome, Edge): trình duyệt cho app tự hiện hộp "Cài đặt"
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; document.querySelectorAll('.instbtn').forEach(b => { b.hidden = false; }); });
window.addEventListener('appinstalled', () => { installEvt = null; document.querySelectorAll('.inst').forEach(b => b.remove()); });
function shareIcon() {
  const s = h('span', { class: 'shareic', 'aria-label': 'Chia sẻ' });
  s.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  return s;
}
function installBox() {
  if (STANDALONE) return null;
  if (IS_IOS) return h('div', { class: 'inst' },
    h('b', {}, '📲 Cài app vào màn hình chính'),
    h('ol', {},
      h('li', {}, 'Bấm nút Chia sẻ ', shareIcon(), ' của Safari (ở thanh dưới, hoặc trong nút ⋯)'),
      h('li', {}, 'Chọn "Thêm vào MH chính" (kéo xuống nếu chưa thấy)'),
      h('li', {}, 'Bấm "Thêm", rồi mở app từ biểu tượng MND Citta trên màn hình')),
    h('p', { class: 'small muted' }, 'Cài xong hãy mở app từ biểu tượng rồi mới kết nối: kết nối làm trong Safari không chuyển sang app được.'));
  return h('div', { class: 'inst' },
    h('button', { class: 'btn instbtn', hidden: !installEvt, onclick: async e => {
      if (!installEvt) return; const ev = installEvt; installEvt = null; e.currentTarget.hidden = true;
      ev.prompt(); try { await ev.userChoice; } catch {}
    } }, '⬇ Cài app'),
    h('p', { class: 'small muted' }, 'Hoặc dùng menu của trình duyệt: "Cài đặt ứng dụng" / "Thêm vào màn hình chính".'));
}

// ---------- màn hình đầu: kết nối máy với spa ----------
function screenPair(msg) {
  const fromLink = pairCodeFrom(URLQ.get('ghep') || '');
  if (fromLink) { try { history.replaceState(null, '', location.pathname); } catch {} URLQ.delete('ghep'); }
  const code = h('input', { placeholder: 'XXXXXX-XXXXXX', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', class: 'big', maxlength: 16, value: fromLink || '' });
  const name = h('input', { value: guessName(), maxlength: 40 });
  const st = h('p', { class: 'small muted' }, msg || '');
  const btn = h('button', { class: 'btn' }, 'Kết nối');
  const pairNow = () => {
    st.textContent = T('Đang tìm máy chủ và kết nối…');
    busy(btn, Conn.pair(code.value, name.value.trim()).then(() => boot()).catch(e => { st.textContent = T(e.message); }));
  };
  btn.onclick = pairNow;
  const typed = h('details', { class: 'typed', open: !!fromLink || undefined }, h('summary', {}, 'Gõ mã (12 ký tự)'),
    h('div', { style: 'display:grid;gap:10px;margin-top:10px' }, field('Mã ghép máy', code), field('Tên máy này', name), btn));
  $('#app').replaceChildren(h('div', { class: 'wrap center' }, h('div', { class: 'card', style: 'display:grid;gap:12px' },
    LOGO(), h('h1', {}, 'Kết nối với Clinic'),
    installBox(),
    h('p', { class: 'muted small' }, 'Mỗi máy chỉ cần kết nối một lần. Chọn cách tiện nhất:'),
    h('button', { class: 'btn', onclick: () => qrCamera('Quét mã QR của lễ tân', txt => {
      const c = pairCodeFrom(txt);
      if (!c) return toast('Không phải mã kết nối của Clinic', true);
      code.value = c; typed.open = true; pairNow();
    }) }, '📷 Quét mã QR'),
    h('button', { class: 'btn ghost', onclick: () => showMyCode(name.value.trim()) }, '🔳 Hiện mã cho lễ tân quét'),
    typed, st,
    h('p', { class: 'small muted' }, APP_VERSION))));
  // mở từ link có mã (camera iPhone quét QR của lễ tân): app đã cài hoặc không phải iPhone -> kết nối luôn;
  // Safari trên iPhone -> chờ: nên cài app trước rồi kết nối trong app (Safari và app không dùng chung dữ liệu)
  if (fromLink) {
    if (STANDALONE || !IS_IOS) pairNow();
    else st.textContent = T('Đã nhận mã. Nên cài app (hướng dẫn ở trên) rồi mở app và quét lại mã. Muốn dùng ngay trong Safari thì bấm Kết nối.');
  }
}
// Khách đưa mã cho lễ tân quét: app tự tạo 6 ký tự, hiện QR, rồi chờ máy chủ duyệt (lễ tân quét trong hồ sơ khách)
function showMyCode(devName) {
  const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rb = crypto.getRandomValues(new Uint8Array(6));
  const secret = [...rb].map(b => AL[b % AL.length]).join('');
  const st = h('p', { class: 'small muted' }, 'Đang chờ lễ tân quét…');
  const box = h('div', { style: 'display:grid;gap:10px;justify-items:center;text-align:center' },
    h('div', { class: 'qr' }, qrImg('SPAKHACH:' + secret)),
    h('div', { class: 'big mono', style: 'letter-spacing:.2em' }, secret),
    h('p', { class: 'small' }, 'Đưa màn hình này cho lễ tân quét. Lễ tân: mở hồ sơ khách → "📱 Kết nối app" → "Quét mã trên máy khách".'),
    st);
  const close = sheet('Mã của bạn', box);
  const watch = setInterval(() => { if (!box.isConnected) { clearInterval(watch); Conn.cancelPair(); } }, 500);
  Conn.pair(defaultSpa() + secret, devName || guessName(), { wait: 10 * 60000, resend: true })
    .then(() => { clearInterval(watch); close(); toast('Đã kết nối'); boot(); })
    .catch(e => { if (box.isConnected) st.textContent = T(e.message.startsWith('Không có trả lời') ? 'Hết thời gian chờ (10 phút). Đóng lại và thử lần nữa.' : e.message); });
}

// Lễ tân: kết nối app cho khách (trong hồ sơ khách)
function appConnect(c) {
  const box = h('div', { style: 'display:grid;gap:10px;justify-items:center;text-align:center' }, h('p', { class: 'small muted' }, 'Đang tạo mã…'));
  const close = sheet(`${T('Kết nối app')} · ${c.name}`, box);
  const scanCust = () => {
    const typed = h('input', { placeholder: 'Hoặc gõ 6 ký tự hiện trên máy khách', autocapitalize: 'characters', autocomplete: 'off', maxlength: 6, class: 'mono' });
    typed.addEventListener('keydown', e => { if (e.key === 'Enter' && typed.value.trim().length === 6) { typed.closest('.scrim') && typed.closest('.scrim').remove(); got('SPAKHACH:' + typed.value.trim()); } });
    qrCamera('Quét mã trên máy khách', got, typed);
  };
  const got = txt => {
    const m = /^SPAKHACH:([A-Z0-9]{6})$/i.exec(String(txt).trim());
    if (!m) return toast('Không phải mã kết nối app của khách', true);
    api('customers.app_code', { customer_id: c.id, secret: m[1].toUpperCase() })
      .then(() => toast(I18N.lang === 'en' ? `Approved: ${c.name}'s phone will connect in a few seconds` : `Đã duyệt: máy của ${c.name} sẽ tự kết nối trong vài giây`)).catch(() => {});
  };
  api('customers.app_code', { customer_id: c.id }).then(r => {
    const end = Date.now() + r.expires_min * 60000, left = h('p', { class: 'small muted' });
    const tm = setInterval(() => {
      if (!left.isConnected) return clearInterval(tm);
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      left.textContent = T(s ? `Hết hạn sau ${Math.floor(s / 60)}:${pad(s % 60)}` : 'Đã hết hạn'); if (!s) clearInterval(tm);
    }, 1000);
    box.replaceChildren(
      h('p', { class: 'small' }, '① Khách mở app MND Citta → "📷 Quét mã QR" → hướng vào mã này:'),
      h('div', { class: 'qr' }, qrImg(APP_URL + '?ghep=' + r.code)),
      h('div', { class: 'big mono' }, r.code), left,
      h('p', { class: 'small' }, '② Hoặc khách bấm "🔳 Hiện mã cho lễ tân quét" → bạn bấm:'),
      h('button', { class: 'btn', onclick: scanCust }, '📷 Quét mã trên máy khách'),
      h('p', { class: 'small muted' }, '③ Hoặc khách gõ mã 12 ký tự ở trên. Mã dùng một lần; kết nối xong khách tự vào đúng hồ sơ của mình, không cần mật khẩu.'));
  }).catch(() => close());
}
// Mã QR cài app (in dán ở quầy): mở app trên điện thoại khách
function installQR() {
  const sp = (Conn.identity() || {}).spa;
  const url = APP_URL + (sp ? '?spa=' + sp : '');
  sheet('QR cài app', h('div', { style: 'display:grid;gap:10px;justify-items:center;text-align:center' },
    h('div', { class: 'print-area', style: 'display:grid;gap:8px;justify-items:center;text-align:center;padding:12px' },
      LOGO(), h('b', {}, 'Quét để cài app MND Citta'), h('div', { class: 'qr' }, qrImg(url)),
      h('p', { class: 'small' }, 'iPhone: mở bằng Safari → Chia sẻ → Thêm vào MH chính. Android: bấm "Cài app".')),
    h('p', { class: 'small muted mono', style: 'word-break:break-all' }, url)),
    h('button', { class: 'btn', onclick: () => window.print() }, I18N.label('In')));
}

// ---------- màn hình: tạo quản trị / đăng nhập ----------
function screenSetup() {
  const un = h('input', { autocomplete: 'username', autocapitalize: 'none' }), dn = h('input', {}), pw = h('input', { type: 'password', autocomplete: 'new-password' }), pw2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const btn = h('button', { class: 'btn' }, 'Tạo tài khoản quản trị');
  btn.onclick = () => {
    if (pw.value !== pw2.value) return toast('Hai lần nhập mật khẩu không khớp', true);
    busy(btn, api('auth.setup_owner', { username: un.value.trim(), display_name: dn.value.trim(), password: pw.value }).then(u => { S.me = u; toast('Đã tạo tài khoản quản trị'); screenMain(); }).catch(() => {}));
  };
  $('#app').replaceChildren(h('div', { class: 'wrap center' }, h('div', { class: 'card' },
    LOGO(), h('h1', {}, 'Chào mừng!'), h('p', { class: 'muted small' }, 'Máy này được ghép bằng mã khởi tạo. Hãy tạo tài khoản quản trị: tài khoản có toàn quyền, dùng để thêm nhân viên, dịch vụ và ghép các máy khác.'),
    field('Tên đăng nhập', un), field('Tên hiển thị', dn), field('Mật khẩu (ít nhất 6 ký tự)', pw), field('Nhập lại mật khẩu', pw2), btn)));
}
function screenLogin() {
  const un = h('input', { autocomplete: 'username', autocapitalize: 'none' }), pw = h('input', { type: 'password', autocomplete: 'current-password' });
  const btn = h('button', { class: 'btn' }, 'Đăng nhập');
  btn.onclick = () => busy(btn, api('auth.login', { username: un.value.trim(), password: pw.value }).then(u => { S.me = u; screenMain(); }).catch(() => {}));
  pw.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
  $('#app').replaceChildren(h('div', { class: 'wrap center' }, h('div', { class: 'card' },
    LOGO(), h('h1', {}, S.welcome ? S.welcome.spa_name : 'Clinic'), h('p', { class: 'muted small' }, `Máy: ${S.welcome ? S.welcome.dev_name : ''}`),
    field('Tên đăng nhập', un), field('Mật khẩu', pw), btn,
    h('div', { class: 'row between' }, connBadge(), h('button', { class: 'btn ghost small', onclick: () => sheet('Kết nối', diagPanel()) }, 'Chẩn đoán')))));
}
function screenConnecting() {
  const d = Conn.diag();
  $('#app').replaceChildren(h('div', { class: 'wrap center' }, h('div', { class: 'card' },
    LOGO(), h('h2', {}, 'Đang kết nối tới máy chủ Clinic…'),
    h('p', { class: 'muted small', id: 'cstate' }, `Nội bộ: ${d.lan.state}`),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost small', onclick: () => sheet('Kết nối', diagPanel()) }, 'Chẩn đoán'),
      h('button', { class: 'btn bad small', onclick: unpair }, 'Gỡ ghép máy')))));
}

// ---------- khung chính theo vai trò ----------
const TABS = {
  owner:      ['appts', 'customers', 'invoices', 'services', 'stock', 'cash', 'bonus', 'staff', 'devices', 'reports', 'system'],
  reception:  ['appts', 'customers', 'invoices', 'services', 'stock', 'system'],
  technician: ['mine', 'customers', 'mybonus', 'system'],
  customer:   ['my', 'book', 'profile', 'system'],
};
const TAB = {
  appts: ['📅', 'Lịch hẹn'], mine: ['📅', 'Lịch của tôi'], customers: ['👤', 'Khách hàng'], invoices: ['🧾', 'Hóa đơn'],
  services: ['💆', 'Dịch vụ'], staff: ['👥', 'Tài khoản'], devices: ['📱', 'Thiết bị'], reports: ['📊', 'Báo cáo'],
  stock: ['📦', 'Kho'], cash: ['💵', 'Thu chi'], bonus: ['🎁', 'Thưởng'], mybonus: ['🎁', 'Thưởng của tôi'],
  system: ['⚙️', 'Hệ thống'], my: ['📅', 'Lịch của tôi'], book: ['➕', 'Đặt lịch'], profile: ['⭐', 'Thông tin'],
};
function connBadge() {
  const d = Conn.diag();
  const b = h('span', { class: 'badge', id: 'cbadge', onclick: () => go('system') },
    h('span', { class: 'dot ' + (d.path || 'none') }), d.pathName + (d.rtt != null ? ` · ${d.rtt} ms` : ''));
  return b;
}
// Mật khẩu tạm / mặc định: bắt đổi trước khi dùng app (máy chủ cũng chặn mọi thao tác khác)
function screenForceChange() {
  const o = h('input', { type: 'password', autocomplete: 'current-password' });
  const n = h('input', { type: 'password', autocomplete: 'new-password' }), n2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const btn = h('button', { class: 'btn' }, 'Đổi mật khẩu');
  btn.onclick = () => {
    if (n.value.length < 6) return toast('Mật khẩu mới cần ít nhất 6 ký tự');
    if (n.value !== n2.value) return toast('Hai lần nhập mật khẩu mới không khớp');
    busy(btn, api('auth.change_password', { old: o.value, new: n.value })
      .then(() => { S.me.must_change = false; toast('Đã đổi mật khẩu'); screenMain(); }).catch(() => {}));
  };
  n2.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
  $('#app').replaceChildren(h('div', { class: 'wrap center' }, h('div', { class: 'card' },
    LOGO(), h('h2', {}, `Chào ${S.me.display_name || S.me.username}`),
    h('p', { class: 'muted small' }, 'Bạn đang dùng mật khẩu tạm. Hãy đặt mật khẩu riêng của mình trước khi dùng app (ít nhất 6 ký tự, không ai khác biết).'),
    field('Mật khẩu hiện tại (mật khẩu tạm)', o), field('Mật khẩu mới', n), field('Nhập lại mật khẩu mới', n2), btn,
    h('button', { class: 'btn ghost', onclick: () => api('auth.logout').then(() => { S.me = null; screenLogin(); }).catch(() => {}) }, 'Đăng xuất'))));
}
function screenMain() {
  if (S.me && S.me.must_change) return screenForceChange();
  const tabs = TABS[myRole()] || ['system'];
  if (!tabs.includes(S.tab)) S.tab = tabs[0];
  $('#app').replaceChildren(
    h('header', { class: 'top' }, h('div', { class: 'in' },
      h('img', { class: 'hlogo', src: 'logo-mnd.png', alt: 'MND' }),
      h('div', { class: 'grow' }, h('div', { class: 'spa' }, S.welcome ? S.welcome.spa_name : 'Clinic'),
        h('div', { class: 'who' }, `${S.me.display_name || S.me.username} · ${T(ROLE[S.me.role] || S.me.role)}`)),
      h('div', { class: 'flags' }, ['vi', 'en'].map(l => h('button', {
        class: 'flag' + (I18N.lang === l ? ' on' : ''), title: l === 'vi' ? 'Tiếng Việt' : 'English', 'aria-label': l === 'vi' ? 'Tiếng Việt' : 'English',
        onclick: () => { if (I18N.lang !== l) { I18N.set(l); screenMain(); } } }, h('img', { src: I18N.flag(l), alt: l.toUpperCase() })))),
      myRole() !== 'customer' && h('button', { class: 'hbtn', title: 'Tìm nhanh', 'aria-label': 'Tìm nhanh', onclick: quickSearch }, '🔍'),
      myRole() !== 'customer' && h('button', { class: 'hbtn', title: 'Quét mã', 'aria-label': 'Quét mã', onclick: scanSheet }, '📷'),
      connBadge())),
    h('div', { id: 'banner' }),
    h('main', { class: 'wrap', id: 'view' }),
    h('nav', { class: 'tabs' }, tabs.map(t => h('button', { class: t === S.tab ? 'on' : '', onclick: () => go(t) },
      h('span', { class: 'ic' }, TAB[t][0]), TAB[t][1]))));
  loadCaches();
  go(S.tab);
  S.pendingN = null;
  refreshPending();
}
// ---------- yêu cầu đặt lịch của khách chờ xác nhận: chấm đỏ trên nút Lịch hẹn + tiếng báo khi có yêu cầu mới ----------
const canAnswer = () => ['owner', 'reception'].includes(myRole());
let pendTimer, pendPoll;
function refreshPending() {
  if (!canAnswer()) return;
  clearTimeout(pendTimer);
  pendTimer = setTimeout(() => api('appointments.pending', {}, true).then(rows => {
    S.pending = rows;
    const n = rows.filter(a => a.status === 'requested').length;
    const ic = document.querySelectorAll('nav.tabs button .ic')[(TABS[myRole()] || []).indexOf('appts')];
    if (ic) { const old = ic.querySelector('.pbadge'); if (old) old.remove(); if (n) ic.append(h('span', { class: 'pbadge' }, n > 99 ? '99+' : String(n))); }
    if (S.pendingN != null && n > S.pendingN) { ding(); toast(`Có ${n - S.pendingN} yêu cầu đặt lịch mới từ khách`); }
    S.pendingN = n;
  }).catch(() => {}), 400);
  clearInterval(pendPoll);
  pendPoll = setInterval(refreshPending, 120000);   // phòng khi lỡ mất thông báo
}
function ding() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      const t = ac.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.start(t); o.stop(t + 0.17);
    });
    setTimeout(() => ac.close(), 800);
  } catch (e) {}
}
function go(tab) {
  S.tab = tab;
  document.querySelectorAll('nav.tabs button').forEach((b, i) => b.classList.toggle('on', (TABS[myRole()] || [])[i] === tab));
  const el = $('#view');
  if (!el) return;
  el.replaceChildren(h('div', { class: 'empty' }, 'Đang tải…'));
  S.view = tab;
  (VIEWS[tab] || vSystem)(el).catch(e => { el.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Không tải được: ' + e.message), h('button', { class: 'btn ghost small', onclick: () => go(tab) }, 'Thử lại'))); });
}
async function loadCaches() {
  if (myRole() === 'customer') { S.services = await api('services.list', {}, true).catch(() => []); return; }
  [S.services, S.staff] = await Promise.all([api('services.list', {}, true).catch(() => []), api('staff.list', {}, true).catch(() => [])]);
}
const TOPIC_VIEWS = { appointments: ['appts', 'mine', 'my', 'reports'], customers: ['customers'], invoices: ['invoices', 'reports'], services: ['services'], staff: ['staff'],
  stock: ['stock'], cash: ['cash'], bonuses: ['bonus', 'mybonus'] };
let refreshTimer;
Conn.on('event', topic => {
  if (topic === 'services' || topic === 'staff') loadCaches();
  if (topic === 'appointments') refreshPending();
  if ((TOPIC_VIEWS[topic] || []).includes(S.view) && !document.querySelector('.scrim')) {
    clearTimeout(refreshTimer); refreshTimer = setTimeout(() => go(S.view), 300);
  }
});

// ---------- lịch hẹn ----------
let apptDay = dayStart(Date.now()), apptStaff = '';
async function vAppts(el, mineOnly) {
  const list = await api('appointments.list', { from: apptDay, to: apptDay + 86400000, staff_id: mineOnly ? '' : apptStaff });
  const staffSel = !mineOnly && h('select', { onchange: e => { apptStaff = e.target.value; go(S.view); } },
    h('option', { value: '' }, 'Tất cả nhân viên'), S.staff.filter(u => u.role !== 'customer').map(u => h('option', { value: u.id, selected: u.id === apptStaff }, u.display_name || u.username)));
  const nav = h('div', { class: 'row between' },
    h('button', { class: 'btn ghost small', onclick: () => { apptDay -= 86400000; go(S.view); } }, '‹'),
    h('div', { class: 'grow', style: 'text-align:center' }, h('b', {}, dayLabel(apptDay)), apptDay === dayStart(Date.now()) ? ' (hôm nay)' : ''),
    h('button', { class: 'btn ghost small', onclick: () => { apptDay = dayStart(Date.now()); go(S.view); } }, 'Hôm nay'),
    h('button', { class: 'btn ghost small', onclick: () => { apptDay += 86400000; go(S.view); } }, '›'));
  const items = list.map(a => h('div', { class: 'item', onclick: () => apptDetail(a, mineOnly) },
    h('div', { class: 'l' }, hm(a.start_at)),
    h('div', { class: 't' }, a.customer_name || '(chưa có khách)'),
    h('div', { class: 'r' }, chip(a.status)),
    h('div', { class: 's' }, [a.service_name, a.staff_name].filter(Boolean).join(' · ') || '—')));
  // Hôm nay: khách đang được phục vụ / đang chờ lên đầu. Bấm vào -> QR + thông tin khách (kỹ thuật viên: bản vắn tắt)
  const live = (title, st, dot) => {
    const rows = list.filter(a => a.status === st);
    return h('div', { class: 'card' }, h('h2', {}, h('span', { style: `color:${dot}` }, '● '), title, ` (${rows.length})`),
      h('div', { class: 'list' }, rows.length ? rows.map(a => h('div', { class: 'item', onclick: () => a.customer_id ? custQuick(a) : apptDetail(a, mineOnly) },
        h('div', { class: 'l' }, hm(a.start_at)), h('div', { class: 't' }, a.customer_name || '(chưa có khách)'),
        h('div', { class: 'r', style: 'font-size:20px' }, '🔳'),
        h('div', { class: 's' }, [a.service_name, a.staff_name, a.doctor_name && 'BS ' + a.doctor_name].filter(Boolean).join(' · ') || '—')))
        : h('div', { class: 'empty' }, st === 'in_service' ? 'Chưa có khách đang làm' : 'Không có khách chờ')));
  };
  const today = apptDay === dayStart(Date.now());
  // Yêu cầu đặt lịch của khách (mọi ngày) chờ lễ tân xử lý
  let pendBox = null;
  if (!mineOnly && canAnswer()) {
    const pend = S.pending = await api('appointments.pending', {}, true).catch(() => S.pending || []);
    const req = pend.filter(a => a.status === 'requested'), prop = pend.filter(a => a.status === 'proposed');
    if (pend.length) pendBox = h('div', { class: 'card', style: req.length ? 'border:2px solid #f59e0b' : '' },
      h('h2', {}, '🔔 Chờ xác nhận', ` (${req.length})`),
      h('div', { class: 'list' }, [...req, ...prop].map(a => h('div', { class: 'item', onclick: () => answerSheet(a) },
        h('div', { class: 'l' }, dmy(a.start_at).slice(0, 5), h('br'), hm(a.start_at)),
        h('div', { class: 't' }, a.customer_name || 'Khách'), h('div', { class: 'r' }, chip(a.status)),
        h('div', { class: 's' }, [a.service_name, a.note && '“' + a.note + '”'].filter(Boolean).join(' · ') || '—')))),
      prop.length ? h('p', { class: 'small muted' }, '"Chờ khách đồng ý": Clinic đã đề nghị giờ khác, khách đồng ý thì tự chuyển sang Đã đặt.') : null);
  }
  el.replaceChildren(...(pendBox ? [pendBox] : []), ...(today ? [live('Đang phục vụ', 'in_service', 'var(--ok)'), live('Đang chờ', 'arrived', '#c58a1b')] : []),
    h('div', { class: 'card' }, nav, staffSel,
    !mineOnly && h('button', { class: 'btn', onclick: () => apptSheet({ start_at: apptDay + 9 * 3600000 }) }, '+ Thêm lịch hẹn'),
    h('div', { class: 'list' }, items.length ? items : h('div', { class: 'empty' }, 'Không có lịch hẹn'))));
}
// Xử lý 1 yêu cầu đặt lịch của khách: Xác nhận (gán KTV, máy kiểm tra trùng giờ) / Đề nghị giờ khác / Từ chối.
// Lời nhắn hiện trong app của khách.
function answerSheet(a) {
  const d = h('input', { type: 'date', value: dateVal(a.start_at) }), t = h('input', { type: 'time', value: hm(a.start_at), step: 300 });
  const st = combo(S.staff.filter(u => (u.role === 'technician' || RANK[u.role]) && u.active), u => u.display_name || u.username, a.staff_id, 'Gõ tên kỹ thuật viên');
  const reply = h('textarea', { placeholder: 'Lời nhắn cho khách (không bắt buộc). VD: Hẹn gặp chị lúc 15:00, nhớ đến sớm 10 phút ạ' });
  const same = h('div', { class: 'list' });
  const dur = (a.duration_min || 60) * 60000;
  let seq = 0;
  const loadSame = () => {
    const my = ++seq, start = fromInputs(d.value, t.value);
    if (!start) return;
    api('appointments.list', { from: dayStart(start), to: dayStart(start) + 86400000 }, true).then(rows => {
      if (my !== seq) return;
      const over = rows.filter(x => x.id !== a.id && !['cancelled', 'no_show', 'done'].includes(x.status) &&
        x.start_at < start + dur && (x.end_at || x.start_at + 3600000) > start);
      same.replaceChildren(...(over.length ? over.map(x => h('div', { class: 'item', style: 'cursor:default' },
        h('div', { class: 'l' }, hm(x.start_at)), h('div', { class: 't' }, x.customer_name || '—'), h('div', { class: 'r' }, chip(x.status)),
        h('div', { class: 's' }, [x.service_name, x.staff_name || 'chưa phân công'].filter(Boolean).join(' · '))))
        : [h('div', { class: 'empty' }, 'Không có lịch nào trùng khung giờ này')]));
    }).catch(() => {});
  };
  d.addEventListener('change', loadSame); t.addEventListener('change', loadSame);
  let close;
  const send = (action, force) => {
    const start = fromInputs(d.value, t.value);
    if (action === 'propose' && start === a.start_at) return toast('Hãy đổi ngày / giờ trước khi đề nghị giờ khác', true);
    if (action === 'confirm' && !st.value && !force && !window.confirm(T('Chưa chọn kỹ thuật viên nên máy không kiểm tra trùng giờ được. Vẫn xác nhận?'))) return;
    if (action === 'reject' && !window.confirm(T('Từ chối yêu cầu đặt lịch này?'))) return;
    const args = { id: a.id, action, start_at: start, staff_id: st.value || '', reply: reply.value.trim() };
    if (force) args.force = true;
    Conn.request('appointments.answer', args).then(() => {
      toast(action === 'confirm' ? 'Đã xác nhận lịch' : action === 'propose' ? 'Đã gửi giờ đề nghị cho khách' : 'Đã từ chối yêu cầu');
      close(); go(S.view); refreshPending();
    }).catch(e => {
      if (/trùng giờ|ngoài giờ/i.test(e.message) && window.confirm(e.message + '. ' + T('Vẫn lưu?'))) send(action, true); else toast(e.message, true);
    });
  };
  close = sheet('Yêu cầu đặt lịch', h('div', { style: 'display:grid;gap:10px' },
    h('dl', { class: 'kv' },
      h('dt', {}, 'Khách'), h('dd', {}, [a.customer_name, a.customer_code].filter(Boolean).join(' · ') || '—'),
      a.customer_phone && h('dt', {}, 'Điện thoại'), a.customer_phone && h('dd', {}, a.customer_phone),
      h('dt', {}, 'Dịch vụ'), h('dd', {}, a.service_name || '—'),
      h('dt', {}, a.status === 'proposed' ? 'Giờ đã đề nghị' : 'Giờ khách xin'), h('dd', {}, `${dayLabel(a.start_at)} ${hm(a.start_at)}`),
      a.note && h('dt', {}, 'Khách ghi'), a.note && h('dd', {}, a.note),
      a.reply && h('dt', {}, 'Đã nhắn khách'), a.reply && h('dd', {}, a.reply),
      h('dt', {}, 'Trạng thái'), h('dd', {}, chip(a.status))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Ngày', d)), h('div', { class: 'grow' }, field('Giờ', t))),
    field('Kỹ thuật viên', st), field('Lời nhắn cho khách', reply),
    h('h3', {}, 'Lịch khác trùng khung giờ'), same,
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => send('confirm') }, '✓ Xác nhận'),
      h('button', { class: 'btn ghost', onclick: () => send('propose') }, '🕒 Đề nghị giờ khác'),
      h('button', { class: 'btn bad', onclick: () => send('reject') }, '✕ Từ chối')),
    h('p', { class: 'small muted' }, 'Xác nhận: lịch chuyển "Đã đặt" theo ngày giờ ở trên. Đề nghị giờ khác: đổi ngày / giờ ở trên rồi bấm, khách đồng ý trong app thì tự chuyển "Đã đặt". Lời nhắn hiện trong app của khách.')));
  loadSame();
}
// QR + thông tin khách của 1 lịch hẹn. Quản lý / lễ tân: đầy đủ (SĐT, tiền, gói, lịch). Kỹ thuật viên: vắn tắt (gói còn bao nhiêu buổi, lịch làm).
async function custQuick(a) {
  const full = ['owner', 'reception'].includes(myRole());
  const c = await api('customers.get', { id: a.customer_id }).catch(() => null);
  if (!c) return;
  const d0 = dayStart(Date.now()), st = c.stats || {};
  const pk = (c.packages || []).filter(p => p.status === 'active');
  const ap = c.appointments || [];
  const next = ap.filter(x => x.id !== a.id && x.start_at >= d0 && !['cancelled', 'no_show', 'done', 'in_service'].includes(x.status)).sort((x, y) => x.start_at - y.start_at).slice(0, full ? 6 : 4);
  const past = ap.filter(x => x.start_at < d0 + 86400000 && x.status === 'done').slice(0, full ? 5 : 3);
  const row = x => h('div', { class: 'item' }, h('div', { class: 'l' }, dmy(x.start_at).slice(0, 5)),
    h('div', { class: 't' }, x.service_name || 'Dịch vụ'), h('div', { class: 'r' }, chip(x.status)),
    h('div', { class: 's' }, [hm(x.start_at), x.staff_name].filter(Boolean).join(' · ')));
  const pkLine = p => h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 'l' }, '💳'), h('div', { class: 't' }, p.name),
    h('div', { class: 'r' }, p.sessions_left != null ? h('b', {}, `${p.sessions_left} buổi`) : null, full || p.sessions_left == null ? [p.sessions_left != null ? h('br') : null, money(p.remaining)] : null),
    full ? h('div', { class: 's' }, `Giá trị gói ${money(p.total)}`) : null);
  let close;
  close = sheet(c.name, h('div', { style: 'display:grid;gap:12px' },
    h('div', { class: 'row qrrow' },
      c.code ? h('div', { class: 'qr', style: 'flex:none' }, qrImg(c.code)) : h('div', { class: 'empty', style: 'flex:none' }, 'Khách chưa có mã'),
      h('div', { class: 'grow', style: 'display:grid;gap:4px;min-width:0' },
        c.code && h('div', { class: 'big' }, c.code),
        h('div', {}, h('b', {}, a.service_name || 'Dịch vụ'), ' ', chip(a.status)),
        h('div', { class: 'small muted' }, `${hm(a.start_at)}${a.end_at ? '–' + hm(a.end_at) : ''} · ${[a.staff_name, a.doctor_name && 'BS ' + a.doctor_name].filter(Boolean).join(' · ') || 'chưa phân công'}`),
        full && c.phone && h('div', { class: 'small' }, '📞 ', c.phone))),
    full && h('div', { class: 'stats' },
      h('div', { class: 'stat' }, 'Còn dư', h('b', {}, money(st.balance || 0))),
      st.sessions ? h('div', { class: 'stat' }, 'Buổi còn', h('b', {}, st.sessions)) : null,
      st.debt > 0 ? h('div', { class: 'stat' }, 'Còn nợ', h('b', { style: 'color:var(--bad)' }, money(st.debt))) : null),
    h('h3', {}, 'Gói trị liệu đang dùng'),
    h('div', { class: 'list' }, pk.length ? pk.map(pkLine) : h('div', { class: 'empty' }, 'Không có gói đang dùng')),
    h('h3', {}, 'Lịch sắp tới'),
    h('div', { class: 'list' }, next.length ? next.map(row) : h('div', { class: 'empty' }, 'Chưa có lịch')),
    h('h3', {}, 'Đã làm gần đây'),
    h('div', { class: 'list' }, past.length ? past.map(row) : h('div', { class: 'empty' }, 'Chưa có')),
    (c.notes || []).length ? [h('h3', {}, 'Ghi chú liệu trình mới nhất'),
      h('div', { class: 'list' }, c.notes.slice(0, full ? 3 : 2).map(n => h('div', { class: 'item', style: 'cursor:default' },
        h('div', { class: 'l' }, dmy(n.created_at).slice(0, 5)), h('div', { class: 't', style: 'white-space:normal' }, n.body), h('div', { class: 'r' }),
        h('div', { class: 's' }, n.staff_name || ''))))] : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', onclick: () => { close(); apptDetail(a, myRole() === 'technician'); } }, 'Lịch hẹn này'),
      h('button', { class: 'btn ghost', onclick: () => { close(); customerDetail(c.id); } }, full ? 'Hồ sơ đầy đủ' : 'Hồ sơ khách'))));
}
function apptDetail(a, mineOnly) {
  const can = ['owner', 'reception'].includes(myRole());
  const statusBtns = (mineOnly || myRole() === 'technician') ? ['arrived', 'in_service', 'done'] : ['booked', 'arrived', 'in_service', 'done', 'no_show', 'cancelled'];
  let close;
  const setStatus = st => api('appointments.status', { id: a.id, status: st }).then(() => { toast('Đã cập nhật'); close(); go(S.view); }).catch(() => {});
  close = sheet(`${hm(a.start_at)} · ${a.customer_name || ''}`, h('div', { style: 'display:grid;gap:10px' },
    h('dl', { class: 'kv' },
      h('dt', {}, 'Dịch vụ'), h('dd', {}, a.service_name || '—'),
      h('dt', {}, 'Nhân viên'), h('dd', {}, a.staff_name || '—'),
      a.doctor_name && h('dt', {}, 'Bác sĩ'), a.doctor_name && h('dd', {}, a.doctor_name),
      a.info && h('dt', {}, 'Loại'), a.info && h('dd', {}, a.info),
      a.amount && h('dt', {}, 'Trừ gói'), a.amount && h('dd', {}, money(a.amount)),
      h('dt', {}, 'Thời gian'), h('dd', {}, `${dayLabel(a.start_at)} ${hm(a.start_at)}–${a.end_at ? hm(a.end_at) : '?'}`),
      h('dt', {}, 'Khách'), h('dd', {}, [a.customer_name, a.customer_phone].filter(Boolean).join(' · ') || '—'),
      h('dt', {}, 'Trạng thái'), h('dd', {}, chip(a.status)),
      a.note && h('dt', {}, 'Ghi chú'), a.note && h('dd', {}, a.note)),
    h('div', { class: 'row' }, statusBtns.map(st => h('button', { class: 'btn ghost small', disabled: st === a.status, onclick: () => setStatus(st) }, STATUS[st]))),
    can && ['requested', 'proposed'].includes(a.status) && h('button', { class: 'btn', onclick: () => { close(); answerSheet(a); } }, '🔔 Xử lý yêu cầu đặt lịch của khách'),
    h('div', { class: 'row' },
      can && h('button', { class: 'btn', onclick: () => { close(); invoiceSheet({ appointment: a }); } }, 'Thanh toán'),
      a.customer_id && !a.amount && h('button', { class: 'btn ghost', onclick: async () => {
        const pk = (await api('packages.list', { customer_id: a.customer_id })).filter(p => p.status === 'active');
        if (!pk.length) return toast('Khách chưa có gói đang dùng', true);
        close();
        if (pk.length === 1) return packageSheet(pk[0], { id: a.customer_id }, a);
        sheet('Chọn gói để trừ', h('div', { class: 'list' }, pk.map(p => h('div', { class: 'item', onclick: () => { document.querySelectorAll('.scrim').forEach(s => s.remove()); packageSheet(p, { id: a.customer_id }, a); } },
          h('div', { class: 'l' }, '💳'), h('div', { class: 't' }, p.name), h('div', { class: 'r' }, money(p.remaining)), h('div', { class: 's' }, p.sessions_left != null ? `${p.sessions_left} buổi` : '')))));
      } }, 'Trừ gói'),
      can && h('button', { class: 'btn ghost', onclick: () => { close(); apptSheet(a); } }, 'Sửa'),
      a.customer_id && h('button', { class: 'btn ghost', onclick: () => { close(); custQuick(a); } }, '🔳 QR & thông tin'),
      a.customer_id && h('button', { class: 'btn ghost', onclick: () => { close(); customerDetail(a.customer_id); } }, 'Hồ sơ khách'),
      ['owner', 'technician'].includes(myRole()) && a.customer_id && h('button', { class: 'btn ghost', onclick: () => { close(); noteSheet(a.customer_id, a.id); } }, 'Ghi chú lịch trình'),
      can && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T('Xóa lịch hẹn này?'))) api('appointments.delete', { id: a.id }).then(() => { close(); go(S.view); }).catch(() => {}); } }, 'Xóa'))));
}
function customerPicker(initial, onPick) {
  let chosen = initial;
  const q = h('input', { placeholder: 'Tìm tên hoặc số điện thoại…', value: initial ? initial.name : '', autocomplete: 'off' });
  const box = h('div', { class: 'pick', hidden: true });
  const el = h('div', { class: 'combo' }, q, box);
  let t, seq = 0;
  const hide = () => { seq++; clearTimeout(t); box.hidden = true; };   // seq++: kết quả tìm đến muộn không mở lại danh sách
  const take = c => { chosen = c; q.value = c.name; hide(); onPick(c); };
  const search = () => { const my = ++seq; api('customers.list', { q: q.value.trim(), limit: 8 }, true).then(rows => {
    if (my !== seq || document.activeElement !== q) return;
    box.replaceChildren(...rows.map(c => h('button', { type: 'button', onclick: () => take(c) }, `${c.name}${c.phone ? ' · ' + c.phone : ''}`)),
      h('button', { type: 'button', onclick: () => { const name = q.value.trim(); hide(); quickCustomer(name, take); } }, `+ Khách mới${q.value.trim() ? ': ' + q.value.trim() : ''}`));
    box.hidden = false;
  }).catch(() => {}); };
  q.addEventListener('input', () => { clearTimeout(t); chosen = null; onPick(null); t = setTimeout(search, 250); });
  q.addEventListener('focus', () => { if (!chosen) search(); });
  q.addEventListener('click', () => { if (box.hidden && !chosen) search(); });
  q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== q) hide(); }, 150));
  q.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { e.stopPropagation(); hide(); } });
  box.addEventListener('mousedown', e => e.preventDefault());
  const outside = e => {
    if (!el.isConnected) { if (el._seen) document.removeEventListener('pointerdown', outside, true); return; } el._seen = 1;
    if (!box.hidden && !el.contains(e.target)) hide();
  };
  document.addEventListener('pointerdown', outside, true);
  return el;
}
function quickCustomer(name, done) {
  const n = h('input', { value: name }), p = h('input', { type: 'tel' });
  let close;
  const btn = h('button', { class: 'btn' }, 'Lưu khách');
  btn.onclick = () => busy(btn, api('customers.save', { name: n.value.trim(), phone: p.value.trim() }).then(c => { close(); done(c); }).catch(() => {}));
  close = sheet('Khách mới', h('div', { style: 'display:grid;gap:10px' }, field('Tên khách', n), field('Số điện thoại', p)), btn);
}
function apptSheet(a) {
  const isNew = !a.id;
  let cust = a.customer_id ? { id: a.customer_id, name: a.customer_name } : null;
  const d = h('input', { type: 'date', value: dateVal(a.start_at || Date.now()) });
  const t = h('input', { type: 'time', value: hm(a.start_at || Date.now()), step: 300 });
  const sv = combo(S.services, s => `${s.name} · ${s.duration_min} phút · ${money(s.price)}`, a.service_id, 'Gõ tên dịch vụ…');
  const st = combo(S.staff.filter(u => (u.role === 'technician' || RANK[u.role]) && u.active), u => u.display_name || u.username, a.staff_id, 'Gõ tên kỹ thuật viên (để trống: chưa phân công)');
  const note = h('textarea', { value: a.note || '' });
  const btn = h('button', { class: 'btn' }, isNew ? 'Thêm lịch hẹn' : 'Lưu');
  let close;
  const save = force => {
    if (!cust) return toast('Hãy chọn khách', true);
    const args = { customer_id: cust.id, service_id: sv.value || null, staff_id: st.value || null, start_at: fromInputs(d.value, t.value), note: note.value };
    if (!isNew) { args.id = a.id; args.end_at = 0; }
    if (force) args.force = true;
    busy(btn, Conn.request('appointments.save', args).then(() => { toast('Đã lưu lịch hẹn'); close(); apptDay = dayStart(args.start_at); go(S.view === 'customers' ? 'customers' : 'appts'); })
      .catch(e => { if (/trùng giờ|ngoài giờ/i.test(e.message) && window.confirm(e.message + '. Vẫn lưu?')) save(true); else toast(e.message, true); }));
  };
  btn.onclick = () => save(false);
  close = sheet(isNew ? 'Lịch hẹn mới' : 'Sửa lịch hẹn', h('div', { style: 'display:grid;gap:10px' },
    field('Khách', customerPicker(cust, c => { cust = c; })),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Ngày', d)), h('div', { class: 'grow' }, field('Giờ', t))),
    field('Dịch vụ', sv), field('Kỹ thuật viên', st), field('Ghi chú', note)), btn);
}

// ---------- khách hàng ----------
let custQ = '';
// Hình người khách: MÀU = liệu trình (vàng sáng: đang có gói còn tiền/buổi; xám: không có / hết),
// VÒNG TRÒN = có tài khoản app. Không liệu trình + không tài khoản: xám mờ.
function personIcon(app, pkg) {
  const cls = 'cav' + (pkg ? ' pkg' : '') + (app ? ' acc' : '');
  const tip = (pkg ? 'Đang có liệu trình' : 'Không có liệu trình') + ' · ' + (app ? 'Có tài khoản app' : 'Chưa có tài khoản app');
  const s = h('span', { class: cls, title: tip });
  s.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="currentColor"/>' +
    '<path d="M3.5 21c0-4.7 3.8-7.6 8.5-7.6s8.5 2.9 8.5 7.6z" fill="currentColor"/></svg>';
  return s;
}
let custPkg = false;   // nút lọc "Đang liệu trình"
async function vCustomers(el) {
  const q = h('input', { placeholder: 'Tìm tên hoặc số điện thoại…', value: custQ, type: 'search' });
  const box = h('div', { class: 'list' });
  // Tải TỪNG PHẦN 150 khách (~37 KB/lần): qua Internet, kênh chuyển tiếp công cộng giới hạn ~128 KB mỗi tin
  // -> tải 1 lần cả nghìn khách (~250 KB) bị bỏ, app báo "Máy chủ không trả lời". Phần đầu hiện ngay, phần sau tự tải tiếp.
  const PAGE = 150;
  let gen = 0;
  const load = async () => {
    const my = ++gen;
    const all = [];
    for (let off = 0; ; off += PAGE) {
      let rows;
      try { rows = await api('customers.list', { q: custQ, pkg: custPkg ? 1 : 0, limit: PAGE, offset: off }); }
      catch (e) {
        if (my !== gen) return;
        if (!off) throw e;                                  // phần đầu lỗi: báo lỗi cả trang như cũ
        render(all, false, h('div', { class: 'empty' }, 'Chưa tải hết danh sách. ',
          h('button', { class: 'btn ghost small', onclick: load }, 'Thử lại')));
        return;
      }
      if (my !== gen) return;                               // đã gõ tìm / đổi bộ lọc: bỏ lần tải cũ
      all.push(...(custPkg ? rows.filter(c => c.has_pkg) : rows));   // máy chủ cũ chưa biết lọc thì lọc tại đây
      const more = rows.length === PAGE;
      render(all, more);
      if (!more) return;
    }
  };
  const render = (rows, more, tail) => box.replaceChildren(...(rows.length ? [
      // Bảng khách: Trạng thái | Mã KH | Họ tên | Số điện thoại | Tổng tiền mua
      // (điện thoại: cột Mã KH + SĐT ẩn đi, hiện thành dòng nhỏ dưới họ tên)
      h('div', { class: 'crow chead' }, h('div', {}, 'Trạng thái'), h('div', { class: 'cc' }, 'Mã KH'), h('div', {}, 'Họ tên'),
        h('div', { class: 'ph' }, 'Số điện thoại'), h('div', { class: 'num' }, 'Tổng tiền mua')),
      ...rows.map(c => h('div', { class: 'crow', onclick: () => customerDetail(c.id) },
        h('div', { class: 'st' }, personIcon(c.has_app, c.has_pkg)),
        h('div', { class: 'cc mono' }, c.code || '—'),
        h('div', { class: 'nm' }, h('div', { class: 't' }, c.name),
          h('div', { class: 's' }, h('span', { class: 'mob' }, [c.phone, c.code].filter(Boolean).join(' · ')),
            c.points ? h('span', {}, `${c.points} điểm`) : null)),
        h('div', { class: 'ph' }, c.phone || '—'),
        h('div', { class: 'num' }, c.paid ? vnd(c.paid) : '—'))),
      more ? h('div', { class: 'empty' }, `Đang tải thêm… (${rows.length} khách)`) : null, tail || null] :
      [more ? h('div', { class: 'empty' }, 'Đang tải…') : h('div', { class: 'empty' }, custQ ? 'Không tìm thấy' : custPkg ? 'Không có khách đang liệu trình' : 'Chưa có khách'), tail || null]).filter(Boolean));
  const vnd = n => Math.round(n).toLocaleString('vi-VN');
  let t;
  q.addEventListener('input', () => { custQ = q.value.trim(); clearTimeout(t); t = setTimeout(load, 250); });
  // 2 nút liền khối: [Đang liệu trình (số khách)] (bật/tắt lọc) | [+ Thêm khách]
  const cnt = h('span', { class: 'cnt' });
  api('customers.pkg_count', {}).then(n => { cnt.textContent = ` (${n})`; }, () => {});   // máy chủ cũ không có thì thôi
  const fbtn = h('button', { class: custPkg ? 'on' : '', 'aria-pressed': String(custPkg),
    onclick: () => { custPkg = !custPkg; fbtn.className = custPkg ? 'on' : ''; fbtn.setAttribute('aria-pressed', String(custPkg)); load(); } },
    'Đang liệu trình', cnt);
  el.replaceChildren(h('div', { class: 'card' }, q,
    h('div', { class: 'seg' }, fbtn,
      ['owner', 'reception'].includes(myRole()) && h('button', { class: 'add', onclick: () => customerEdit({}) }, '+ Thêm khách')), box));
  await load();
}
// Lịch sử chi tiết của khách - giống sheet "Chi tiết khách" cũ: mỗi buổi làm nhiều dòng dịch vụ,
// dưỡng chất / sản phẩm đi kèm là dòng 0 đ, gói mua phát sinh theo ngày. Cũ nhất ở trên, mới nhất ở dưới (cuộn sẵn xuống cuối).
function histTable(c) {
  const box = h('div', { class: 'histwrap' }, h('div', { class: 'empty' }, 'Đang tải…'));
  const fallback = () => box.replaceChildren(h('div', { class: 'list' }, (c.appointments || []).length ? c.appointments.map(a => h('div', { class: 'item' },
    h('div', { class: 'l' }, dmy(a.start_at).slice(0, 5)), h('div', { class: 't' }, a.service_name || '—'), h('div', { class: 'r' }, chip(a.status)),
    h('div', { class: 's' }, a.staff_name || ''))) : h('div', { class: 'empty' }, 'Chưa có')));
  const vnd = n => n ? Math.round(n).toLocaleString('vi-VN') + ' đ' : '';
  const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  // ghi chú nhập từ dữ liệu cũ: "NV: ...; BS: ...; Dịch vụ: ...; Dưỡng chất/SP: A x1, B x2" / "Kèm: ..."
  const parseNote = note => {
    const o = { staff: '', doctor: '', svc: '', items: [], rest: [] };
    for (const p of String(note || '').split('; ').filter(Boolean)) {
      let m;
      if ((m = p.match(/^NV: (.+)$/))) o.staff = m[1];
      else if ((m = p.match(/^BS: (.+)$/))) o.doctor = m[1];
      else if ((m = p.match(/^Dịch vụ: (.+)$/))) o.svc = m[1];
      else if ((m = p.match(/^(?:Dưỡng chất\/SP|Kèm): (.+)$/))) for (const it of m[1].split(', ')) {
        const q = it.match(/^(.*?)\s+x([\d.,]+)$/);
        o.items.push(q ? { name: q[1], qty: q[2] } : { name: it, qty: '' });
      } else o.rest.push(p);
    }
    return o;
  };
  api('customers.history', { id: c.id }, true).then(hs => {
    const days = new Map();        // ngày -> { buy, rows[] }
    const day = k => days.get(k) || (days.set(k, { buy: 0, rows: [], at: 0 }), days.get(k));
    for (const b of hs.buys || []) { const d = day(dayKey(b.created_at)); d.buy += b.total || 0; d.at = d.at || b.created_at; }
    for (const v of hs.visits || []) {
      const d = day(dayKey(v.start_at)); d.at = d.at || v.start_at;
      if (v.remain != null) d.remain = v.remain;          // số tiền còn lại sau buổi (từ sheet cũ / sau này từ gói)
      const n = parseNote(v.note);
      d.rows.push({ at: v.start_at, code: v.svc_code || '', svc: v.svc_name || n.svc || '—', amount: v.amount, qty: v.qty,
        staff: v.staff || n.staff, doctor: v.doctor || n.doctor,
        note: [v.info, ...n.rest, v.status !== 'done' ? T(STATUS[v.status] || v.status) : ''].filter(Boolean).join(' · ') });
      for (const it of n.items) d.rows.push({ at: v.start_at, code: '', svc: it.name, amount: 0, qty: it.qty, staff: '', doctor: '', note: '', item: true });
    }
    const keys = [...days.keys()].sort();
    if (!keys.length) { box.replaceChildren(h('div', { class: 'empty' }, 'Chưa có')); return; }
    const bal = hs.balance || {};
    const tr = [];
    for (const k of keys) {
      const d = days.get(k), [y, mo, dd] = k.split('-');
      const date = `${dd}/${mo}/${y}`;
      const rows = d.rows.length ? d.rows : [{ code: '', svc: '', amount: null, qty: '', staff: '', doctor: '', note: 'Mua gói' }];
      rows.forEach((r, i) => tr.push(h('tr', { class: (i === 0 ? 'dfirst' : '') + (r.item ? ' kem' : '') },
        h('td', { class: 'num buy' }, i === 0 ? vnd(d.buy) : ''),
        h('td', {}, i === 0 ? date : ''),
        h('td', {}, i === 0 && r.at ? hm(r.at) : ''),
        h('td', { class: 'mono' }, r.code),
        h('td', { class: 'svc' }, r.svc),
        h('td', { class: 'num' }, r.amount != null ? (r.amount ? vnd(r.amount) : '0 đ') : ''),
        h('td', { class: 'num' }, r.qty === '' || r.qty == null ? '' : String(r.qty).replace(/\.0$/, '')),
        h('td', { class: 'num rem' + (d.remain < 0 ? ' neg' : '') }, i === rows.length - 1 && d.remain != null ? (d.remain ? vnd(d.remain) : '0 đ') : ''),   // như sheet: ở dòng cuối của ngày
        h('td', {}, r.staff || ''), h('td', {}, r.doctor || ''), h('td', { class: 'note' }, r.note || ''))));
    }
    const scroller = h('div', { class: 'histscroll' }, h('table', { class: 'hist' },
      h('thead', {}, h('tr', {}, ...['Gói mua phát sinh', 'Ngày', 'Giờ làm', 'Mã dịch vụ', 'Dịch vụ', 'Số tiền', 'Số lần làm', 'Số tiền còn lại', 'Nhân viên', 'Bác sĩ', 'Ghi chú'].map(t => h('th', {}, t)))),
      h('tbody', {}, ...tr)));
    box.replaceChildren(
      h('div', { class: 'histsum' },
        h('span', {}, 'Số dư hiện tại: ', h('b', {}, money(bal.balance || 0)), bal.sessions ? ` · còn ${bal.sessions} buổi` : ''),
        // Tổng mua / Đã sử dụng: xem cột phải phía trên (cùng 1 cách tính, khỏi 2 số khác nhau)
        h('span', {}, `${(hs.visits || []).length} dòng dịch vụ · ${keys.length} ngày`)),
      scroller);
    setTimeout(() => { scroller.scrollTop = scroller.scrollHeight; }, 0);   // mới nhất ở cuối: cuộn sẵn xuống
  }, fallback);
  return box;
}
async function customerDetail(id) {
  const c = await api('customers.get', { id });
  const can = ['owner', 'reception'].includes(myRole());
  let close;
  close = sheet(c.name, h('div', { style: 'display:grid;gap:12px' },
    // QR + mã khách luôn nằm cạnh nhau (điện thoại: QR nhỏ lại, không nhảy dòng)
    c.code && h('div', { class: 'row qrrow' }, h('div', { class: 'qr', style: 'flex:none' }, qrImg(c.code)),
      h('div', { class: 'grow', style: 'display:grid;gap:6px;min-width:0' }, h('div', { class: 'big' }, c.code),
        h('p', { class: 'small muted' }, 'Mã khách: quét bằng nút 📷 hoặc máy quét để mở nhanh hồ sơ này.'),
        h('div', { class: 'row' }, h('button', { class: 'btn ghost small', onclick: () => memberCard(c) }, 'In thẻ thành viên'),
          can && h('button', { class: 'btn ghost small', onclick: () => appConnect(c) }, '📱 Kết nối app')))),
    // 2 cột: thông tin khách | tiền (giống sheet "Chi tiết khách hàng" cũ)
    (() => {
      const st = c.stats || {}, dmyS = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—';
      const kv = (k, v, cls) => [h('dt', {}, k), h('dd', cls ? { class: cls } : {}, v == null || v === '' ? '—' : v)];
      return h('div', { class: 'kv2' },
        h('dl', { class: 'kvs' },
          kv('Điện thoại', c.phone), kv('Ngày sinh', c.birthday ? dmyS(c.birthday) : ''), kv('Địa chỉ', c.address),
          kv('Phân loại', c.category), kv('Đến lần đầu', c.first_visit ? dmyS(c.first_visit) : ''), kv('Nguồn khách', c.source)),
        h('dl', { class: 'kvs' },
          kv('Tổng mua', money(st.bought ?? c.legacy_total ?? (c.spent && c.spent.total) ?? 0), 'money'),
          kv('Còn nợ', money(st.debt || 0), st.debt > 0 ? 'money bad' : 'money'),
          kv('Đã sử dụng', money(st.used || 0), 'money'),
          kv('Còn dư', money(st.balance || 0) + (st.sessions ? ` · ${st.sessions} buổi` : ''), 'money due'),
          kv('Điểm tích lũy', String(c.points || 0)),
          kv('Ghi chú', c.note)));
    })(),
    h('div', { class: 'row between' }, h('h3', {}, 'Gói & số dư'),
      can && h('button', { class: 'btn ghost small', onclick: () => { close(); packageNew(c); } }, '+ Mở gói')),
    h('div', { class: 'list' }, (c.packages || []).length ? c.packages.map(p => h('div', { class: 'item', onclick: () => { close(); packageSheet(p, c); } },
      h('div', { class: 'l' }, p.status === 'active' ? '💳' : '✔️'), h('div', { class: 't' }, p.name),
      h('div', { class: 'r' }, h('b', {}, money(p.remaining)), p.sessions_left != null ? [h('br'), `${p.sessions_left} buổi`] : ''),
      h('div', { class: 's' }, p.status === 'active' ? `Giá trị gói ${money(p.total)}` : 'Đã dùng hết'))) : h('div', { class: 'empty' }, 'Chưa có gói')),
    h('div', { class: 'row' },
      can && h('button', { class: 'btn', onclick: () => { close(); apptSheet({ customer_id: c.id, customer_name: c.name, start_at: Date.now() + 3600000 }); } }, 'Đặt lịch'),
      can && h('button', { class: 'btn ghost', onclick: () => { close(); customerEdit(c); } }, 'Sửa'),
      ['owner', 'technician'].includes(myRole()) && h('button', { class: 'btn ghost', onclick: () => { close(); noteSheet(c.id); } }, 'Ghi chú liệu trình'),
      myRole() === 'owner' && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T('Xóa khách này?'))) api('customers.delete', { id: c.id }).then(() => { close(); go('customers'); }).catch(() => {}); } }, 'Xóa')),
    h('h3', {}, 'Lịch sử chi tiết'),
    histTable(c),
    h('h3', {}, 'Ghi chú liệu trình'),
    h('div', { class: 'list' }, (c.notes || []).length ? c.notes.map(n => h('div', { class: 'item' },
      h('div', { class: 'l' }, dmy(n.created_at).slice(0, 5)), h('div', { class: 't', style: 'white-space:normal' }, n.body), h('div', { class: 'r' }),
      h('div', { class: 's' }, n.staff_name || ''))) : h('div', { class: 'empty' }, 'Chưa có'))));
}
// ---------- gói & số dư ----------
function packageNew(c) {
  const name = h('input', { placeholder: 'VD: Gói 8 buổi Glass Skin' }), total = h('input', { type: 'number', min: 0, step: 1000, inputmode: 'numeric' });
  const ses = h('input', { type: 'number', min: 0, inputmode: 'numeric', placeholder: 'Để trống nếu gói tính theo tiền' }), note = h('input', {});
  const btn = h('button', { class: 'btn' }, 'Mở gói');
  let close;
  btn.onclick = () => busy(btn, api('packages.save', { customer_id: c.id, name: name.value.trim(), total: +total.value || 0,
    sessions_left: ses.value === '' ? null : +ses.value, note: note.value.trim() }).then(() => { toast('Đã mở gói'); close(); customerDetail(c.id); }).catch(() => {}));
  close = sheet(`Mở gói cho ${c.name}`, h('div', { style: 'display:grid;gap:10px' }, field('Tên gói', name), field('Giá trị gói (đ)', total),
    field('Số buổi', ses), field('Ghi chú', note), h('p', { class: 'small muted' }, 'Thu tiền gói bằng một hóa đơn riêng ở mục Hóa đơn.')), btn);
}
// Trừ / cộng gói (mọi thay đổi đều ghi lại, không sửa số dư trực tiếp)
function packageSheet(p, c, appointment) {
  const amt = h('input', { type: 'number', step: 1000, inputmode: 'numeric', value: appointment && appointment.service_price ? appointment.service_price : '' });
  const ses = h('input', { type: 'number', inputmode: 'numeric', value: p.sessions_left != null ? 1 : '' });
  const reason = h('input', { value: appointment ? `Làm ${appointment.service_name || 'dịch vụ'} ${dmy(appointment.start_at)}` : '' });
  const hist = h('div', { class: 'list' }, h('div', { class: 'empty' }, 'Đang tải…'));
  let close;
  const go2 = sign => (api('packages.adjust', { id: p.id, delta_amount: sign * (+amt.value || 0), delta_sessions: sign * (+ses.value || 0),
    reason: reason.value.trim() || (sign < 0 ? 'Trừ gói' : 'Cộng gói'), appointment_id: appointment && appointment.id })
    .then(() => { toast(sign < 0 ? 'Đã trừ gói' : 'Đã cộng gói'); close(); customerDetail(c.id || p.customer_id); }).catch(() => {}));
  close = sheet(p.name, h('div', { style: 'display:grid;gap:10px' },
    h('div', { class: 'stats' }, h('div', { class: 'stat' }, 'Còn lại', h('b', {}, money(p.remaining))),
      p.sessions_left != null && h('div', { class: 'stat' }, 'Buổi còn', h('b', {}, p.sessions_left))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Số tiền (đ)', amt)), h('div', { class: 'grow' }, field('Số buổi', ses))),
    field('Lý do', reason),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => go2(-1) }, '− Trừ gói'),
      ['owner', 'reception'].includes(myRole()) && h('button', { class: 'btn ghost', onclick: () => go2(1) }, '+ Cộng thêm')),
    h('h3', {}, 'Lịch sử'), hist));
  api('packages.moves', { id: p.id }, true).then(rows => hist.replaceChildren(...(rows.length ? rows.map(m => h('div', { class: 'item' },
    h('div', { class: 'l' }, dmy(m.at).slice(0, 5)), h('div', { class: 't', style: 'white-space:normal' }, m.reason || ''),
    h('div', { class: 'r' }, h('b', { style: `color:var(--${m.delta_amount < 0 || m.delta_sessions < 0 ? 'bad' : 'ok'})` },
      [m.delta_amount ? (m.delta_amount > 0 ? '+' : '') + money(m.delta_amount) : '', m.delta_sessions ? ` ${m.delta_sessions > 0 ? '+' : ''}${m.delta_sessions} buổi` : ''].join(''))),
    h('div', { class: 's' }, m.by_name || ''))) : [h('div', { class: 'empty' }, 'Chưa có')]))).catch(() => {});
}

// Thẻ thành viên cỡ thẻ ngân hàng (85,6 × 54 mm) có QR mã khách
function memberCard(c) {
  const card = h('div', { class: 'print-area' }, h('div', { class: 'membercard' },
    h('div', { style: 'display:grid;gap:1.6mm' }, h('img', { class: 'logo', src: 'logo.png', alt: 'MND Citta' }),
      h('div', { class: 'n' }, c.name), h('div', { class: 'c' }, c.code), h('div', { style: 'font-size:2.6mm;opacity:.85;letter-spacing:.08em' }, 'THẺ THÀNH VIÊN')),
    qrImg(c.code)));
  sheet('Thẻ thành viên', h('div', { style: 'display:grid;gap:12px' }, card,
    h('p', { class: 'small muted' }, 'Bấm In (hoặc Chia sẻ → In trên iPhone). Chọn khổ giấy nhỏ hoặc in trên giấy cứng rồi cắt theo viền.')),
    h('button', { class: 'btn', onclick: () => window.print() }, I18N.label('In')));
}
function customerEdit(c) {
  const f = { name: h('input', { value: c.name || '' }), phone: h('input', { type: 'tel', value: c.phone || '' }), email: h('input', { type: 'email', value: c.email || '' }),
    birthday: h('input', { type: 'date', value: c.birthday || '' }), gender: h('select', {}, ['', 'Nữ', 'Nam', 'Khác'].map(g => h('option', { value: g, selected: g === (c.gender || '') }, g === 'Nam' ? I18N.label('Nam') : g || '—'))),
    address: h('input', { value: c.address || '' }), note: h('textarea', { value: c.note || '' }),
    code: h('input', { value: c.code || '', autocomplete: 'off', autocapitalize: 'characters', class: 'mono',
                       placeholder: c.id ? '' : 'Để trống: máy chủ tự cấp số tiếp theo' }),
    source: h('input', { value: c.source || '', autocomplete: 'off', list: 'nguon-khach', placeholder: 'Facebook, Passby, Google Maps, khách cũ giới thiệu…' }) };
  // gợi ý nguồn khách đã dùng + mã sẽ được cấp (danh sách gợi ý có sẵn của trình duyệt: tự đóng khi bấm ra ngoài)
  const dl = h('datalist', { id: 'nguon-khach' });
  api('customers.form_info', {}, true).then(x => {
    if (!c.id && x.next_code) f.code.placeholder = I18N.lang === 'en' ? `Leave empty: auto ${x.next_code}` : `Để trống: tự cấp ${x.next_code}`;
    const m = new Map();   // gộp "Facebook" / "FACEBOOK" / "facebook" thành một
    for (const s of x.sources || []) { const k = s.s.toLocaleUpperCase('vi'); m.set(k, (m.get(k) || 0) + s.n); }
    dl.replaceChildren(...[...m].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k]) => h('option', { value: k })));
  }).catch(() => {});
  const btn = h('button', { class: 'btn' }, 'Lưu');
  let close;
  btn.onclick = () => {
    const args = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.value.trim()]));
    args.code = args.code.toUpperCase();
    if (c.id) args.id = c.id;
    busy(btn, api('customers.save', args).then(x => { toast(x && x.code ? `${T('Đã lưu')} · ${x.code}` : 'Đã lưu'); close(); go('customers'); }).catch(() => {}));
  };
  close = sheet(c.id ? 'Sửa khách' : 'Khách mới', h('div', { style: 'display:grid;gap:10px' },
    field('Mã khách hàng', f.code), field('Tên', f.name), field('Điện thoại', f.phone), field('Email', f.email),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Ngày sinh', f.birthday)), h('div', { class: 'grow' }, field('Giới tính', f.gender))),
    field('Địa chỉ', f.address), field('Nguồn khách', f.source), dl, field('Ghi chú', f.note)), btn);
}
function noteSheet(customer_id, appointment_id) {
  const body = h('textarea', { placeholder: 'Tình trạng da, sản phẩm đã dùng, lưu ý cho lần sau…' });
  const btn = h('button', { class: 'btn' }, 'Lưu ghi chú');
  let close;
  btn.onclick = () => busy(btn, api('notes.add', { customer_id, appointment_id, body: body.value.trim() }).then(() => { toast('Đã lưu ghi chú'); close(); }).catch(() => {}));
  close = sheet('Ghi chú liệu trình', body, btn);
}

// ---------- hóa đơn ----------
let invRange = 'today';
function rangeOf(r) {
  const now = Date.now(), t0 = dayStart(now);
  if (r === 'today') return [t0, t0 + 86400000];
  if (r === '7d') return [t0 - 6 * 86400000, t0 + 86400000];
  const d = new Date(now); d.setDate(1); d.setHours(0, 0, 0, 0);
  if (r === 'lastmonth') { const e = d.getTime(); d.setMonth(d.getMonth() - 1); return [d.getTime(), e]; }
  if (r === 'year') { d.setMonth(0); return [d.getTime(), t0 + 86400000]; }
  if (r === 'all') return [0, t0 + 86400000];
  return [d.getTime(), t0 + 86400000];
}
const rangeSel = (val, onchange) => h('select', { onchange: e => onchange(e.target.value) },
  [['today', 'Hôm nay'], ['7d', '7 ngày'], ['month', 'Tháng này'], ['lastmonth', 'Tháng trước'], ['year', 'Năm nay'], ['all', 'Tất cả']].map(([v, l]) => h('option', { value: v, selected: v === val }, l)));
async function vInvoices(el) {
  const [from, to] = rangeOf(invRange);
  const [rows, sum] = await Promise.all([api('invoices.list', { from, to }), api('invoices.summary', { from, to })]);
  el.replaceChildren(h('div', { class: 'card' },
    h('div', { class: 'row between' }, rangeSel(invRange, v => { invRange = v; go('invoices'); }), h('div', { class: 'total' }, money(sum.total))),
    h('p', { class: 'small muted' }, `${sum.count} hóa đơn đã thu` + (rows.length >= 500 ? ' · danh sách hiện 500 hóa đơn gần nhất' : '')),
    h('button', { class: 'btn', onclick: () => invoiceSheet({}) }, '+ Hóa đơn mới'),
    h('div', { class: 'list' }, rows.length ? rows.map(i => h('div', { class: 'item', onclick: () => invoiceDetail(i.id) },
      h('div', { class: 'l' }, hm(i.created_at)), h('div', { class: 't' }, i.customer_name || 'Khách lẻ'),
      h('div', { class: 'r' }, h('b', {}, money(i.total)), h('br'), i.status === 'void' ? chip('void') : h('span', { class: 'muted' }, METHOD[i.method] || i.method)),
      h('div', { class: 's' }, `${i.number} · ${dmy(i.created_at)}`))) : h('div', { class: 'empty' }, 'Chưa có hóa đơn'))));
}
async function invoiceDetail(id) {
  const i = await api('invoices.get', { id });
  let close;
  const biz = S.biz || (S.biz = await api('spa.info').catch(() => null)) || {};
  close = sheet(`Hóa đơn ${i.number}`, h('div', { style: 'display:grid;gap:10px' },
    biz.biz_name && h('div', { class: 'bizhead' }, h('b', {}, biz.biz_name),
      h('div', { class: 'small muted' }, [biz.biz_tax && `MST: ${biz.biz_tax}`, biz.biz_phone && `SĐT: ${biz.biz_phone}`].filter(Boolean).join(' · ')),
      biz.biz_addr && h('div', { class: 'small muted' }, biz.biz_addr)),
    h('dl', { class: 'kv' }, h('dt', {}, 'Khách'), h('dd', {}, i.customer_name || 'Khách lẻ'), h('dt', {}, 'Thời gian'), h('dd', {}, `${dmy(i.created_at)} ${hm(i.created_at)}`),
      i.kind && h('dt', {}, 'Loại'), i.kind && h('dd', {}, i.kind),
      h('dt', {}, 'Thanh toán'), h('dd', {}, (i.paid_cash || i.paid_transfer || i.paid_card)
        ? [i.paid_cash && `Tiền mặt ${money(i.paid_cash)}`, i.paid_transfer && `CK ${money(i.paid_transfer)}`, i.paid_card && `Thẻ ${money(i.paid_card)}`].filter(Boolean).join(' · ')
        : (METHOD[i.method] || i.method)),
      i.debt && h('dt', {}, 'Nợ lại'), i.debt && h('dd', { style: 'color:var(--bad)' }, money(i.debt)),
      i.source && h('dt', {}, 'Nguồn khách'), i.source && h('dd', {}, i.source),
      i.consultant && h('dt', {}, 'NV tư vấn'), i.consultant && h('dd', {}, i.consultant),
      i.note && h('dt', {}, 'Ghi chú'), i.note && h('dd', {}, i.note),
      h('dt', {}, 'Trạng thái'), h('dd', {}, i.status === 'void' ? [chip('void'), ' ', i.void_reason || ''] : 'Đã thu')),
    h('div', { class: 'list' }, (i.items || []).map(it => h('div', { class: 'item' }, h('div', { class: 'l' }, `${it.qty}×`), h('div', { class: 't' }, it.name), h('div', { class: 'r' }, money(it.amount)), h('div', { class: 's' }, money(it.price))))),
    h('dl', { class: 'kv' }, h('dt', {}, 'Tạm tính'), h('dd', {}, money(i.subtotal)), h('dt', {}, 'Giảm giá'), h('dd', {}, money(i.discount)),
      i.vat && h('dt', {}, 'VAT'), i.vat && h('dd', {}, money(i.vat)), h('dt', {}, h('b', {}, 'Tổng')), h('dd', {}, h('b', {}, money(i.total))))),
    myRole() === 'owner' && i.status !== 'void' && h('button', { class: 'btn bad', onclick: () => {
      const reason = window.prompt('Lý do hủy hóa đơn?');
      if (reason) api('invoices.void', { id: i.id, reason }).then(() => { toast('Đã hủy hóa đơn'); close(); go('invoices'); }).catch(() => {});
    } }, 'Hủy hóa đơn'));
}
function invoiceSheet({ appointment }) {
  let cust = appointment && appointment.customer_id ? { id: appointment.customer_id, name: appointment.customer_name } : null;
  const lines = [];
  const linesBox = h('div', { class: 'lines' });
  const disc = h('input', { type: 'number', min: 0, step: 1000, value: 0, inputmode: 'numeric' });
  const method = h('select', {}, Object.entries(METHOD).map(([v, l]) => h('option', { value: v }, l)));
  const totalEl = h('div', { class: 'total' });
  const recalc = () => { const sub = lines.reduce((s, l) => s + (+l.qty.value || 0) * (+l.price.value || 0), 0); totalEl.textContent = money(sub - (+disc.value || 0)); };
  const addLine = (svc) => {
    const L = { name: svc ? svc.name : '', qty: h('input', { type: 'number', min: 1, value: 1, inputmode: 'numeric' }), price: h('input', { type: 'number', min: 0, step: 1000, value: svc ? svc.price : '', inputmode: 'numeric' }) };
    // gõ để lọc dịch vụ; gõ tên khác (sản phẩm bán lẻ…) cũng được, nhập giá tay
    const sel = combo(S.services, s => s.name, svc && svc.id, 'Dịch vụ / sản phẩm…', s => { if (s) { L.name = s.name; L.price.value = s.price; } else L.name = ''; recalc(); });
    L.sel = sel;
    L.qty.oninput = L.price.oninput = recalc;
    const rm = h('button', { class: 'x', type: 'button', onclick: () => { lines.splice(lines.indexOf(L), 1); row.remove(); recalc(); } }, '✕');
    const row = h('div', { class: 'line' }, sel, L.qty, L.price, rm);
    lines.push(L); linesBox.append(row); recalc();
  };
  addLine(appointment && S.services.find(s => s.id === appointment.service_id));
  disc.oninput = recalc;
  const btn = h('button', { class: 'btn' }, 'Thu tiền & lưu hóa đơn');
  let close;
  btn.onclick = () => {
    const items = lines.map(l => ({ service_id: l.sel.value || null, name: l.name || l.sel.text, qty: +l.qty.value, price: +l.price.value, staff_id: appointment && appointment.staff_id }))
      .filter(l => l.name && (l.service_id || l.price));
    busy(btn, api('invoices.create', { customer_id: cust && cust.id, appointment_id: appointment && appointment.id, items, discount: +disc.value || 0, method: method.value })
      .then(inv => { toast(`Đã lưu ${inv.number}`); close(); go(S.view); }).catch(() => {}));
  };
  close = sheet('Hóa đơn mới', h('div', { style: 'display:grid;gap:10px' },
    field('Khách (để trống nếu khách lẻ)', customerPicker(cust, c => { cust = c; })),
    h('div', { class: 'small muted' }, 'Dịch vụ · SL · Đơn giá'), linesBox,
    h('button', { class: 'btn ghost small', type: 'button', onclick: () => addLine() }, '+ Thêm dòng'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Giảm giá (đ)', disc)), h('div', { class: 'grow' }, field('Hình thức', method))),
    h('div', { class: 'row between' }, h('span', { class: 'muted' }, 'Tổng thu'), totalEl)), btn);
}

// ---------- dịch vụ ----------
async function vServices(el) {
  const owner = myRole() === 'owner';
  const rows = await api('services.list', { all: owner });
  el.replaceChildren(h('div', { class: 'card' },
    owner && h('button', { class: 'btn', onclick: () => serviceEdit({}) }, '+ Thêm dịch vụ'),
    h('div', { class: 'list svlist' }, rows.length ? rows.map(s => h('div', { class: 'item', onclick: () => owner && serviceEdit(s) },
      // bên trái: MÃ dịch vụ (vd 01.7step); dòng dưới: thời lượng · nhóm
      h('div', { class: 'l svcode', title: s.code || '' }, s.code || '—'), h('div', { class: 't' }, s.name), h('div', { class: 'r' }, money(s.price), s.active === 0 ? [h('br'), h('span', { class: 'chip' }, 'Ngừng')] : ''),
      h('div', { class: 's' }, [s.duration_min ? `${s.duration_min}'` : '', s.category].filter(Boolean).join(' · ') || s.description || ''))) : h('div', { class: 'empty' }, owner ? 'Chưa có dịch vụ. Thêm dịch vụ đầu tiên.' : 'Chưa có dịch vụ'))));
}
function serviceEdit(s) {
  const f = { name: h('input', { value: s.name || '' }), category: h('input', { value: s.category || '', placeholder: 'Chăm sóc da, Massage, Gội đầu…' }),
    duration_min: h('input', { type: 'number', min: 5, step: 5, value: s.duration_min || 60 }), price: h('input', { type: 'number', min: 0, step: 1000, value: s.price || 0 }),
    description: h('textarea', { value: s.description || '' }), active: h('select', {}, h('option', { value: 1, selected: s.active !== 0 }, 'Đang bán'), h('option', { value: 0, selected: s.active === 0 }, 'Ngừng bán')),
    code: h('input', { value: s.code || '', placeholder: 'VD: 02.MNDlaser' }) };
  const P = k => h('input', { type: 'number', min: 0, step: 1000, inputmode: 'numeric', value: s[k] || '' });
  const pr = { price_trial: P('price_trial'), price_card: P('price_card'), price_pkg4: P('price_pkg4'), price_pkg8: P('price_pkg8') };
  const btn = h('button', { class: 'btn' }, 'Lưu');
  let close;
  btn.onclick = () => {
    const a = { name: f.name.value.trim(), category: f.category.value.trim(), duration_min: +f.duration_min.value, price: +f.price.value, description: f.description.value, active: +f.active.value,
      code: f.code.value.trim() || null, ...Object.fromEntries(Object.entries(pr).map(([k, v]) => [k, v.value === '' ? null : +v.value])) };
    if (s.id) a.id = s.id;
    busy(btn, api('services.save', a).then(() => { toast('Đã lưu'); close(); loadCaches(); go('services'); }).catch(() => {}));
  };
  close = sheet(s.id ? 'Sửa dịch vụ' : 'Dịch vụ mới', h('div', { style: 'display:grid;gap:10px' },
    field('Tên dịch vụ', f.name), h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Mã dịch vụ', f.code)), h('div', { class: 'grow' }, field('Nhóm', f.category))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Thời lượng (phút)', f.duration_min)), h('div', { class: 'grow' }, field('Giá bán lẻ (đ)', f.price))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Giá trải nghiệm', pr.price_trial)), h('div', { class: 'grow' }, field('Giá thẻ tiền', pr.price_card))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Giá gói 4 buổi', pr.price_pkg4)), h('div', { class: 'grow' }, field('Giá gói 8 buổi', pr.price_pkg8))),
    field('Mô tả', f.description), field('Trạng thái', f.active)),
    [btn, s.id && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T('Xóa dịch vụ này?'))) api('services.delete', { id: s.id }).then(() => { close(); loadCaches(); go('services'); }).catch(() => {}); } }, 'Xóa')]);
}

// ---------- nhân viên / tài khoản ----------
async function vStaff(el) {
  // Thứ tự theo chức: Chủ tịch HĐQT > Tổng giám đốc > Trợ lý TGĐ > Lễ tân > Kỹ thuật viên > Khách; cùng chức theo mã NV, tên
  const ORDER = { chairman: 0, ceo: 1, owner: 2, reception: 3, technician: 4, customer: 5 };
  const rows = (await api('staff.list', { customers: true })).sort((a, b) =>
    ((ORDER[a.role] ?? 9) - (ORDER[b.role] ?? 9)) || String(a.staff_code || '~').localeCompare(String(b.staff_code || '~'), 'vi', { numeric: true }) ||
    String(a.display_name || a.username).localeCompare(String(b.display_name || b.username), 'vi'));
  // 2 nhóm: Nhân sự (tài khoản công ty) / Khách hàng - nút chọn liền khối với "+ Thêm tài khoản"
  const isCust = S.accTab === 'customers';
  const shown = rows.filter(u => (u.role === 'customer') === isCust);
  const pickTab = t => { S.accTab = t; vStaff(el); };
  el.replaceChildren(h('div', { class: 'card' },
    h('div', { class: 'seg' },
      h('button', { class: isCust ? '' : 'on', onclick: () => pickTab('staff') }, 'Công ty', h('span', { class: 'n' }, rows.filter(u => u.role !== 'customer').length)),
      h('button', { class: isCust ? 'on' : '', onclick: () => pickTab('customers') }, 'Khách hàng', h('span', { class: 'n' }, rows.filter(u => u.role === 'customer').length)),
      h('button', { class: 'add', onclick: () => staffEdit(isCust ? { role: 'customer' } : {}) }, '+ Thêm tài khoản')),
    h('p', { class: 'small muted' }, isCust ? 'Tài khoản khách hàng: khách tự đặt lịch, xem lịch và điểm của mình trên app.'
      : 'Mỗi người một tài khoản riêng.'),
    h('div', { class: 'list' }, !shown.length ? h('div', { class: 'empty' }, isCust ? 'Chưa có tài khoản khách hàng' : 'Chưa có tài khoản công ty') : shown.map(u => h('div', { class: 'item', onclick: () => staffEdit(u) },
      h('div', { class: 'l' }, RANK[u.role] ? '👑' : u.role === 'customer' ? '⭐' : '👤'), h('div', { class: 't' }, u.display_name || u.username),
      h('div', { class: 'r' }, h('span', { class: 'chip' }, ROLE[u.role] || u.role), u.active ? '' : [h('br'), h('span', { class: 'chip cancelled' }, 'Khóa')],
        u.has_pass === 0 ? [h('br'), h('span', { class: 'chip requested' }, 'Chưa có mật khẩu')] : ''),
      h('div', { class: 's' }, [u.staff_code, u.title, u.username, u.phone].filter(Boolean).join(' · '))))),
    !isCust && h('p', { class: 'small muted' }, 'Nhân viên nhập từ dữ liệu cũ chưa có mật khẩu: bấm vào để đặt mật khẩu khi người đó cần dùng app.')));
}
function staffEdit(u) {
  const isNew = !u.id;
  let cust = u.customer_id ? { id: u.customer_id } : null;
  const f = { username: h('input', { value: u.username || '', autocapitalize: 'none' }), display_name: h('input', { value: u.display_name || '' }),
    role: h('select', {}, Object.entries(ROLE).filter(([v]) => v !== 'sysadmin' && ((RANK[v] || 0) <= (RANK[S.me.role] || 0) || v === u.role))
      .map(([v, l]) => h('option', { value: v, selected: v === (u.role || 'technician') }, l))),
    phone: h('input', { type: 'tel', value: u.phone || '' }), password: h('input', { type: 'password', autocomplete: 'new-password', placeholder: isNew ? '' : 'Để trống nếu không đổi' }),
    staff_code: h('input', { value: u.staff_code || '', placeholder: 'VD: NB015' }), title: h('input', { value: u.title || '', placeholder: 'Bác sĩ, KTV, Lễ tân…' }),
    active: h('select', {}, h('option', { value: 1, selected: u.active !== 0 }, 'Đang hoạt động'), h('option', { value: 0, selected: u.active === 0 }, 'Khóa tài khoản')) };
  const custBox = h('div', {}, field('Gắn với hồ sơ khách', customerPicker(null, c => { cust = c; })));
  const sync = () => { custBox.style.display = f.role.value === 'customer' ? '' : 'none'; };
  f.role.onchange = sync; sync();
  const btn = h('button', { class: 'btn' }, 'Lưu');
  let close;
  btn.onclick = () => {
    const a = { username: f.username.value.trim(), display_name: f.display_name.value.trim(), role: f.role.value, phone: f.phone.value.trim(), active: +f.active.value,
      staff_code: f.staff_code.value.trim() || null, title: f.title.value.trim() || null };
    if (f.password.value) a.password = f.password.value;
    if (a.role === 'customer' && cust) a.customer_id = cust.id;
    if (!isNew) a.id = u.id;
    busy(btn, api('staff.save', a).then(() => { toast('Đã lưu'); close(); loadCaches(); go('staff'); }).catch(() => {}));
  };
  close = sheet(isNew ? 'Tài khoản mới' : 'Sửa tài khoản', h('div', { style: 'display:grid;gap:10px' },
    field('Tên đăng nhập', f.username), field('Tên hiển thị', f.display_name), field('Vai trò', f.role), custBox,
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Mã NV', f.staff_code)), h('div', { class: 'grow' }, field('Chức vụ', f.title))),
    field('Điện thoại', f.phone), field(isNew ? 'Mật khẩu (ít nhất 6 ký tự)' : 'Mật khẩu mới', f.password), field('Trạng thái', f.active)),
    [btn, !isNew && u.id !== S.me.id && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T('Xóa tài khoản này?'))) api('staff.delete', { id: u.id }).then(() => { close(); go('staff'); }).catch(() => {}); } }, 'Xóa')]);
}

// ---------- thiết bị ----------
async function vDevices(el) {
  const rows = (await api('devices.list')).filter(d => !d.revoked);   // máy đã thu hồi: không hiện nữa
  const code = purpose => api('devices.pair_code', { purpose }).then(r => {
    const end = Date.now() + r.expires_min * 60000;
    const left = h('p', { class: 'small muted' });
    const tm = setInterval(() => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); left.textContent = T(s ? `Hết hạn sau ${Math.floor(s / 60)}:${pad(s % 60)}` : 'Đã hết hạn'); if (!s) clearInterval(tm); }, 1000);
    sheet(purpose === 'customer' ? 'Mã ghép máy cho khách' : 'Mã ghép máy nhân viên', h('div', { style: 'display:grid;gap:10px;text-align:center' },
      h('div', { class: 'big', style: 'font-size:30px' }, r.code), left,
      h('p', { class: 'small muted' }, 'Trên máy mới: mở app Clinic → nhập mã này. Mã chỉ dùng được một lần.')));
  }).catch(() => {});
  el.replaceChildren(h('div', { class: 'card' },
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => code('staff') }, '+ Ghép máy nhân viên'), h('button', { class: 'btn ghost', onclick: () => code('customer') }, '+ Ghép máy khách'),
      h('button', { class: 'btn ghost', onclick: installQR }, '🔳 QR cài app')),
    h('div', { class: 'list' }, rows.map(d => h('div', { class: 'item', onclick: () => deviceSheet(d) },
      h('div', { class: 'l' }, h('span', { class: 'dot ' + (d.revoked ? 'none' : d.online ? (d.online.lan ? 'lan' : d.online.p2p ? 'p2p' : 'channel') : '') })),
      h('div', { class: 't' }, d.name, d.this ? ' (máy này)' : ''),
      h('div', { class: 'r small' }, d.revoked ? h('span', { class: 'chip cancelled' }, 'Đã thu hồi') : d.online ? (d.online.lan ? 'Nội bộ' : d.online.p2p ? 'P2P' : d.online.via) : d.last_seen ? dmy(d.last_seen) : '—'),
      h('div', { class: 's' }, `${d.user || 'chưa đăng nhập'} · ${d.id}`))))));
}
function deviceSheet(d) {
  const name = h('input', { value: d.name });
  let close;
  close = sheet(d.name, h('div', { style: 'display:grid;gap:10px' },
    h('dl', { class: 'kv' }, h('dt', {}, 'Mã máy'), h('dd', { class: 'mono' }, d.id), h('dt', {}, 'Ghép lúc'), h('dd', {}, d.created_at ? `${dmy(d.created_at)} ${hm(d.created_at)}` : '—'),
      h('dt', {}, 'Người dùng'), h('dd', {}, d.user || '—'), h('dt', {}, 'Lần cuối'), h('dd', {}, d.last_seen ? `${dmy(d.last_seen)} ${hm(d.last_seen)}` : '—')),
    field('Tên máy', name)),
    [h('button', { class: 'btn', onclick: () => api('devices.rename', { id: d.id, name: name.value.trim() }).then(() => { close(); go('devices'); }).catch(() => {}) }, 'Đổi tên'),
     !d.this && !d.revoked && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T(`Thu hồi "${d.name}"? Máy này sẽ không kết nối được nữa.`))) api('devices.revoke', { id: d.id }).then(() => { toast('Đã thu hồi'); close(); go('devices'); }).catch(() => {}); } }, 'Thu hồi')]);
}

// ---------- báo cáo ----------
let repRange = 'today';
async function vReports(el) {
  const [from, to] = rangeOf(repRange);
  const r = await api('reports.summary', { from, to });
  const ap = Object.fromEntries((r.appointments || []).map(x => [x.status, x.n]));
  el.replaceChildren(h('div', { class: 'card' }, rangeSel(repRange, v => { repRange = v; go('reports'); }),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, 'Doanh thu', h('b', {}, money(r.revenue.revenue))),
      h('div', { class: 'stat' }, 'Hóa đơn', h('b', {}, r.revenue.invoices || 0)),
      h('div', { class: 'stat' }, 'Lịch xong', h('b', {}, ap.done || 0)),
      h('div', { class: 'stat' }, 'Hủy / không đến', h('b', {}, (ap.cancelled || 0) + (ap.no_show || 0)))),
    h('h3', {}, 'Dịch vụ bán chạy'),
    h('div', { class: 'list' }, (r.top_services || []).length ? r.top_services.map(s => h('div', { class: 'item' }, h('div', { class: 'l' }, `${s.qty}×`), h('div', { class: 't' }, s.name), h('div', { class: 'r' }, money(s.amount)), h('div', { class: 's' }))) : h('div', { class: 'empty' }, 'Chưa có')),
    h('h3', {}, 'Theo nhân viên (lịch đã xong)'),
    h('div', { class: 'list' }, (r.by_staff || []).length ? r.by_staff.map(s => h('div', { class: 'item' }, h('div', { class: 'l' }, s.n), h('div', { class: 't' }, s.staff), h('div', { class: 'r' }), h('div', { class: 's' }))) : h('div', { class: 'empty' }, 'Chưa có')),
    h('p', { class: 'small muted' }, 'Khung báo cáo cơ bản — sẽ bổ sung dần (theo tháng, công nợ, hoa hồng nhân viên…).')));
}

// ---------- phần khách hàng ----------
async function vMy(el) {
  const rows = await api('my.appointments');
  el.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Lịch hẹn của tôi'),
    h('div', { class: 'list' }, rows.length ? rows.map(a => {
      const future = a.start_at > Date.now();
      const cancel = e => { e.stopPropagation(); if (window.confirm(T('Hủy lịch này?'))) api('my.cancel', { id: a.id }).then(() => go('my')).catch(() => {}); };
      const proposed = a.status === 'proposed' && future;
      return h('div', { class: 'item', style: proposed ? 'border:2px solid #7c3aed;border-radius:10px' : '' },
        h('div', { class: 'l' }, hm(a.start_at)), h('div', { class: 't' }, a.service_name || 'Dịch vụ'), h('div', { class: 'r' }, chip(a.status),
          future && ['requested', 'booked'].includes(a.status) ? [h('br'), h('button', { class: 'btn bad small', onclick: cancel }, 'Hủy')] : ''),
        h('div', { class: 's', style: 'white-space:normal' }, dayLabel(a.start_at),
          proposed ? h('div', { class: 'reply' }, h('b', {}, `Clinic đề nghị đổi sang ${hm(a.start_at)} ${dayLabel(a.start_at)}`),
            a.reply ? [h('br'), '💬 ', a.reply] : '',
            h('div', { class: 'row', style: 'margin-top:6px' },
              h('button', { class: 'btn small', onclick: e => { e.stopPropagation(); api('my.accept', { id: a.id }).then(() => { toast('Đã đồng ý giờ mới'); go('my'); }).catch(() => {}); } }, '✓ Đồng ý giờ mới'),
              h('button', { class: 'btn bad small', onclick: cancel }, 'Hủy lịch')))
          : a.reply ? h('div', { class: 'reply' }, '💬 ', a.reply) : null));
    }) : h('div', { class: 'empty' }, 'Chưa có lịch hẹn'))));
}
// Khách đặt lịch: chỉ chọn được giờ trong giờ mở cửa, đủ thời gian làm dịch vụ, đặt trước ít nhất 2 giờ, trong 60 ngày tới
async function vBook(el) {
  const biz = S.biz || (S.biz = await api('spa.info', {}, true).catch(() => ({})));
  const from = +biz.open_from || 9, to = +biz.open_to > from ? +biz.open_to : 20;
  const sv = h('select', {}, S.services.map(s => h('option', { value: s.id }, `${s.name} · ${money(s.price)}`)));
  const d = h('input', { type: 'date', value: dateVal(Date.now() + 86400000), min: dateVal(Date.now()), max: dateVal(Date.now() + 60 * 86400000) });
  const t = h('select', {});
  const hint = h('p', { class: 'small muted', style: 'margin:0' });
  const slots = () => {
    const s = S.services.find(x => x.id === sv.value), dur = (s && s.duration_min) || 60;
    const day = fromInputs(d.value, '00:00'), keep = t.value, earliest = Date.now() + 2 * 3600000, opts = [];
    if (day) for (let m = from * 60; m + dur <= to * 60; m += 15) {
      const at = day + m * 60000;
      if (at >= earliest) opts.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    }
    t.replaceChildren(...opts.map(v => h('option', { value: v, selected: v === keep }, v)));
    btn.disabled = !opts.length;
    hint.textContent = T(opts.length ? `Giờ mở cửa ${from}:00–${to}:00 mọi ngày. Dịch vụ này khoảng ${dur} phút.` : 'Ngày này không còn giờ đặt được - hãy chọn ngày khác (đặt trước ít nhất 2 giờ).');
  };
  const note = h('textarea', { placeholder: 'Yêu cầu thêm (nếu có)' });
  const btn = h('button', { class: 'btn' }, 'Gửi yêu cầu đặt lịch');
  btn.onclick = () => busy(btn, api('my.book', { service_id: sv.value, start_at: fromInputs(d.value, t.value), note: note.value }).then(() => { toast('Đã gửi. Clinic sẽ xác nhận sớm.'); go('my'); }).catch(() => {}));
  sv.onchange = slots; d.onchange = slots;
  el.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Đặt lịch'), field('Dịch vụ', sv),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Ngày', d)), h('div', { class: 'grow' }, field('Giờ', t))), hint, field('Ghi chú', note), btn));
  slots();
}
async function vProfile(el) {
  const p = await api('my.profile');
  el.replaceChildren(h('div', { class: 'card' }, h('h2', {}, p.name),
    p.code && h('div', { class: 'qr' }, qrImg(p.code), h('div', { class: 'big' }, p.code), h('p', { class: 'small muted' }, 'Đưa mã này cho lễ tân quét khi đến Clinic')),
    h('div', { class: 'stats' }, h('div', { class: 'stat' }, 'Điểm tích lũy', h('b', {}, p.points || 0))),
    h('dl', { class: 'kv' }, h('dt', {}, 'Điện thoại'), h('dd', {}, p.phone || '—'), h('dt', {}, 'Email'), h('dd', {}, p.email || '—'))));
}

// ---------- kho ----------
const MOVE = { in: 'Nhập kho', sale: 'Xuất bán', treatment: 'Xuất trị liệu', gift: 'Xuất tặng', internal: 'Xuất nội bộ', adjust: 'Kiểm kê (±)' };
let stockQ = '';
async function vStock(el) {
  const owner = myRole() === 'owner';
  const q = h('input', { type: 'search', placeholder: 'Tìm sản phẩm theo tên hoặc mã…', value: stockQ });
  const box = h('div', { class: 'list' });
  const load = () => api('products.list', { q: stockQ, all: owner }).then(rows => box.replaceChildren(...(rows.length ? rows.map(p => {
    const low = p.min_stock != null && p.stock <= p.min_stock;
    return h('div', { class: 'item', onclick: () => productSheet(p) }, h('div', { class: 'l' }, '📦'), h('div', { class: 't' }, p.name),
      h('div', { class: 'r' }, h('b', { style: low || p.stock <= 0 ? 'color:var(--bad)' : '' }, `${+(+p.stock).toFixed(2)} ${p.unit || ''}`), p.active === 0 ? [h('br'), h('span', { class: 'chip' }, 'Ngừng')] : ''),
      h('div', { class: 's' }, [p.code, p.price ? money(p.price) : ''].filter(Boolean).join(' · ')));
  }) : [h('div', { class: 'empty' }, 'Chưa có sản phẩm')])));
  let t;
  q.addEventListener('input', () => { stockQ = q.value.trim(); clearTimeout(t); t = setTimeout(load, 250); });
  el.replaceChildren(h('div', { class: 'card' }, q,
    h('div', { class: 'row' }, owner && h('button', { class: 'btn', onclick: () => productEdit({}) }, '+ Thêm sản phẩm'),
      h('button', { class: 'btn ghost', onclick: stockHistory }, 'Lịch sử nhập xuất')), box));
  await load();
}
function productSheet(p) {
  const kind = h('select', {}, Object.entries(MOVE).map(([v, l]) => h('option', { value: v }, l)));
  const qty = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: 'Số lượng' });
  const note = h('input', { placeholder: 'Ghi chú (nhà cung cấp, khách…)' });
  const btn = h('button', { class: 'btn' }, 'Ghi phiếu');
  let close;
  btn.onclick = () => busy(btn, api('stock.move', { product_id: p.id, kind: kind.value, qty: +qty.value, note: note.value.trim() || null })
    .then(r => { toast(`Đã ghi. Tồn: ${+(+r.stock_after).toFixed(2)} ${p.unit || ''}`); close(); go('stock'); }).catch(() => {}));
  close = sheet(p.name, h('div', { style: 'display:grid;gap:10px' },
    h('div', { class: 'stats' }, h('div', { class: 'stat' }, 'Tồn hiện tại', h('b', {}, `${+(+p.stock).toFixed(2)} ${p.unit || ''}`)),
      p.price != null && h('div', { class: 'stat' }, 'Giá bán', h('b', {}, money(p.price)))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Loại phiếu', kind)), h('div', { class: 'grow' }, field('Số lượng', qty))),
    field('Ghi chú', note), h('p', { class: 'small muted' }, 'Kiểm kê: nhập số âm hoặc dương để chỉnh lệch tồn.')),
    [btn, myRole() === 'owner' && h('button', { class: 'btn ghost', onclick: () => { close(); productEdit(p); } }, 'Sửa sản phẩm')]);
}
function productEdit(p) {
  const f = { code: h('input', { value: p.code || '' }), name: h('input', { value: p.name || '' }), unit: h('input', { value: p.unit || '', placeholder: 'Ống, Lọ, Miếng…' }),
    price: h('input', { type: 'number', min: 0, step: 1000, value: p.price || 0 }), cost: h('input', { type: 'number', min: 0, step: 1000, value: p.cost || 0 }),
    min_stock: h('input', { type: 'number', step: 'any', value: p.min_stock ?? '' }), stock: h('input', { type: 'number', step: 'any', value: p.stock || 0 }),
    active: h('select', {}, h('option', { value: 1, selected: p.active !== 0 }, 'Đang dùng'), h('option', { value: 0, selected: p.active === 0 }, 'Ngừng')) };
  const btn = h('button', { class: 'btn' }, 'Lưu');
  let close;
  btn.onclick = () => {
    const a = { code: f.code.value.trim() || null, name: f.name.value.trim(), unit: f.unit.value.trim() || null, price: +f.price.value || 0, cost: +f.cost.value || 0,
      min_stock: f.min_stock.value === '' ? null : +f.min_stock.value, active: +f.active.value };
    if (p.id) a.id = p.id; else a.stock = +f.stock.value || 0;
    busy(btn, api('products.save', a).then(() => { toast('Đã lưu'); close(); go('stock'); }).catch(() => {}));
  };
  close = sheet(p.id ? 'Sửa sản phẩm' : 'Sản phẩm mới', h('div', { style: 'display:grid;gap:10px' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Mã', f.code)), h('div', { class: 'grow' }, field('Đơn vị', f.unit))), field('Tên', f.name),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Giá bán', f.price)), h('div', { class: 'grow' }, field('Giá nhập', f.cost))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Báo khi tồn dưới', f.min_stock)), !p.id && h('div', { class: 'grow' }, field('Tồn ban đầu', f.stock))),
    field('Trạng thái', f.active)),
    [btn, p.id && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T('Xóa sản phẩm này?'))) api('products.delete', { id: p.id }).then(() => { close(); go('stock'); }).catch(() => {}); } }, 'Xóa')]);
}
let stockRange = 'month';
async function stockHistory() {
  const box = h('div', { class: 'list' }, h('div', { class: 'empty' }, 'Đang tải…'));
  const load = () => { const [from, to] = rangeOf(stockRange); api('stock.list', { from, to }).then(rows => box.replaceChildren(...(rows.length ? rows.map(m =>
    h('div', { class: 'item' }, h('div', { class: 'l' }, dmy(m.at).slice(0, 5)), h('div', { class: 't' }, m.product_name || '?'),
      h('div', { class: 'r' }, h('b', { style: `color:var(--${m.qty < 0 ? 'bad' : 'ok'})` }, `${m.qty > 0 ? '+' : ''}${+(+m.qty).toFixed(2)}`)),
      h('div', { class: 's' }, [MOVE[m.kind] || m.kind, m.customer_name, m.note].filter(Boolean).join(' · ')))) : [h('div', { class: 'empty' }, 'Không có phiếu')]))).catch(() => {}); };
  sheet('Lịch sử nhập xuất', h('div', { style: 'display:grid;gap:10px' }, rangeSel(stockRange, v => { stockRange = v; load(); }), box));
  load();
}

// ---------- thu chi ----------
let cashRange = 'month';
async function vCash(el) {
  const [from, to] = rangeOf(cashRange);
  const [rows, sum] = await Promise.all([api('cash.list', { from, to }), api('cash.summary', { from, to })]);
  const tot = Object.fromEntries((sum.totals || []).map(t => [t.kind, t.amount]));
  el.replaceChildren(h('div', { class: 'card' },
    rangeSel(cashRange, v => { cashRange = v; go('cash'); }),
    h('div', { class: 'stats' }, h('div', { class: 'stat' }, I18N.label('Thu'), h('b', { style: 'color:var(--ok)' }, money(tot.in || 0))),
      h('div', { class: 'stat' }, I18N.label('Chi'), h('b', { style: 'color:var(--bad)' }, money(tot.out || 0))),
      h('div', { class: 'stat' }, 'Chênh lệch', h('b', {}, money((tot.in || 0) - (tot.out || 0))))),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => cashEdit({ kind: 'out' }) }, '− Phiếu chi'), h('button', { class: 'btn ghost', onclick: () => cashEdit({ kind: 'in' }) }, '+ Phiếu thu')),
    h('div', { class: 'list' }, rows.length ? rows.map(c => h('div', { class: 'item', onclick: () => cashEdit(c) },
      h('div', { class: 'l' }, dmy(c.at).slice(0, 5)), h('div', { class: 't' }, c.content || ''),
      h('div', { class: 'r' }, h('b', { style: `color:var(--${c.kind === 'in' ? 'ok' : 'bad'})` }, `${c.kind === 'in' ? '+' : '−'}${money(c.amount)}`)),
      h('div', { class: 's' }, [c.fund, c.category, c.person].filter(Boolean).join(' · ')))) : h('div', { class: 'empty' }, 'Không có khoản nào'))));
}
function cashEdit(c) {
  const isNew = !c.id;
  const f = { kind: h('select', {}, h('option', { value: 'out', selected: c.kind === 'out' }, I18N.label('Chi')), h('option', { value: 'in', selected: c.kind === 'in' }, I18N.label('Thu'))),
    amount: h('input', { type: 'number', min: 0, step: 1000, inputmode: 'numeric', value: c.amount || '' }), content: h('input', { value: c.content || '' }),
    category: h('input', { value: c.category || '', placeholder: 'Điện, nước, vật tư, lương, thắp hương…' }), person: h('input', { value: c.person || '' }),
    fund: h('input', { value: c.fund || 'Quỹ tiền mặt' }), date: h('input', { type: 'date', value: dateVal(c.at || Date.now()) }), note: h('input', { value: c.note || '' }) };
  const btn = h('button', { class: 'btn' }, 'Lưu');
  let close;
  btn.onclick = () => {
    const a = { kind: f.kind.value, amount: +f.amount.value, content: f.content.value.trim(), category: f.category.value.trim() || null, person: f.person.value.trim() || null,
      fund: f.fund.value.trim() || null, at: fromInputs(f.date.value, '12:00'), note: f.note.value.trim() || null };
    if (!isNew) a.id = c.id;
    busy(btn, api('cash.save', a).then(() => { toast('Đã lưu'); close(); go('cash'); }).catch(() => {}));
  };
  close = sheet(isNew ? (c.kind === 'in' ? 'Phiếu thu' : 'Phiếu chi') : 'Sửa khoản thu chi', h('div', { style: 'display:grid;gap:10px' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Loại', f.kind)), h('div', { class: 'grow' }, field('Số tiền (đ)', f.amount))),
    field('Nội dung', f.content), h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Nhóm', f.category)), h('div', { class: 'grow' }, field('Ngày', f.date))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Người thực hiện', f.person)), h('div', { class: 'grow' }, field('Quỹ', f.fund))), field('Ghi chú', f.note)),
    [btn, !isNew && h('button', { class: 'btn bad', onclick: () => { if (window.confirm(T('Xóa khoản này?'))) api('cash.delete', { id: c.id }).then(() => { close(); go('cash'); }).catch(() => {}); } }, 'Xóa')]);
}

// ---------- thưởng trị liệu ----------
let bonusRange = 'month';
async function vBonus(el, mine) {
  const [from, to] = rangeOf(bonusRange);
  const sum = await api('bonuses.summary', { from, to });
  const total = sum.reduce((s, r) => s + (r.amount || 0), 0);
  el.replaceChildren(h('div', { class: 'card' },
    rangeSel(bonusRange, v => { bonusRange = v; go(S.view); }),
    h('div', { class: 'stats' }, h('div', { class: 'stat' }, mine ? 'Thưởng của tôi' : 'Tổng thưởng', h('b', {}, money(total))),
      h('div', { class: 'stat' }, 'Số lượt', h('b', {}, sum.reduce((s, r) => s + (r.n || 0), 0)))),
    !mine && h('div', { class: 'row' }, h('button', { class: 'btn', onclick: bonusAdd }, '+ Ghi thưởng'), h('button', { class: 'btn ghost', onclick: bonusRates }, 'Bảng mức thưởng')),
    h('div', { class: 'list' }, sum.length ? sum.map(r => h('div', { class: 'item', onclick: () => bonusDetail(r, from, to) },
      h('div', { class: 'l' }, r.staff_code || '👤'), h('div', { class: 't' }, r.staff_name || '?'), h('div', { class: 'r' }, h('b', {}, money(r.amount))),
      h('div', { class: 's' }, `${r.n} lượt · ${+(+r.qty).toFixed(1)} đơn vị`))) : h('div', { class: 'empty' }, 'Chưa có thưởng trong kỳ'))));
}
async function bonusDetail(r, from, to) {
  const rows = await api('bonuses.list', { from, to, staff_id: r.staff_id });
  sheet(`Thưởng: ${r.staff_name}`, h('div', { class: 'list' }, rows.map(b => h('div', { class: 'item' },
    h('div', { class: 'l' }, dmy(b.at).slice(0, 5)), h('div', { class: 't', style: 'white-space:normal' }, b.detail || b.rate_code || ''),
    h('div', { class: 'r' }, money(b.amount)), h('div', { class: 's' }, [b.customer_name, b.qty !== 1 ? `SL ${b.qty}` : ''].filter(Boolean).join(' · '))))));
}
async function bonusRates() {
  const rows = await api('bonus_rates.list');
  let close;
  close = sheet('Bảng mức thưởng', h('div', { style: 'display:grid;gap:10px' },
    h('button', { class: 'btn ghost small', onclick: () => { close(); rateEdit({}); } }, '+ Thêm mức'),
    h('div', { class: 'list' }, rows.map(x => h('div', { class: 'item', onclick: () => { close(); rateEdit(x); } },
      h('div', { class: 'l' }, x.role === 'doctor' ? 'BS' : 'NV'), h('div', { class: 't', style: 'white-space:normal' }, x.name), h('div', { class: 'r' }, money(x.amount)), h('div', { class: 's' }, x.code || ''))))));
}
function rateEdit(x) {
  const f = { code: h('input', { value: x.code || '' }), name: h('input', { value: x.name || '' }), amount: h('input', { type: 'number', min: 0, step: 1000, value: x.amount || 0 }),
    role: h('select', {}, h('option', { value: 'staff', selected: x.role !== 'doctor' }, 'Nhân viên / KTV'), h('option', { value: 'doctor', selected: x.role === 'doctor' }, 'Bác sĩ')) };
  const btn = h('button', { class: 'btn' }, 'Lưu');
  let close;
  btn.onclick = () => busy(btn, api('bonus_rates.save', { ...(x.id ? { id: x.id } : {}), code: f.code.value.trim(), name: f.name.value.trim(), amount: +f.amount.value, role: f.role.value })
    .then(() => { close(); bonusRates(); }).catch(() => {}));
  close = sheet(x.id ? 'Sửa mức thưởng' : 'Mức thưởng mới', h('div', { style: 'display:grid;gap:10px' }, field('Mã', f.code), field('Dịch vụ', f.name),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Tiền thưởng / lượt', f.amount)), h('div', { class: 'grow' }, field('Áp dụng cho', f.role)))),
    [btn, x.id && h('button', { class: 'btn bad', onclick: () => api('bonus_rates.delete', { id: x.id }).then(() => { close(); bonusRates(); }).catch(() => {}) }, 'Xóa')]);
}
async function bonusAdd() {
  const rates = await api('bonus_rates.list');
  const st = combo(S.staff.filter(u => u.role !== 'customer'), u => `${u.display_name || u.username}${u.staff_code ? ' · ' + u.staff_code : ''}`, null, 'Gõ tên nhân viên…');
  const rt = combo(rates, x => `${x.name} (${money(x.amount)})`, null, 'Gõ tên dịch vụ thưởng…');
  const qty = h('input', { type: 'number', min: 0, step: 'any', value: 1 }), amount = h('input', { type: 'number', min: 0, step: 1000, placeholder: 'Để trống: tính theo bảng' });
  let cust = null;
  const btn = h('button', { class: 'btn' }, 'Ghi thưởng');
  let close;
  btn.onclick = () => {
    const r = rates.find(x => x.id === rt.value);
    busy(btn, api('bonuses.add', { staff_id: st.value, rate_code: r ? r.code : null, qty: +qty.value || 1, amount: amount.value === '' ? undefined : +amount.value,
      customer_id: cust && cust.id }).then(() => { toast('Đã ghi thưởng'); close(); go('bonus'); }).catch(() => {}));
  };
  close = sheet('Ghi thưởng trị liệu', h('div', { style: 'display:grid;gap:10px' }, field('Nhân viên', st), field('Mức thưởng', rt),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Số lượng', qty)), h('div', { class: 'grow' }, field('Hoặc số tiền (đ)', amount))),
    field('Khách (không bắt buộc)', customerPicker(null, c => { cust = c; }))), btn);
}

// ---------- quét mã (camera / máy quét) ----------
async function handleScan(raw) {
  const code = String(raw || '').trim();
  if (!code) return;
  document.querySelectorAll('.scrim').forEach(s => s.remove());
  if (/^SPAKHACH:/i.test(code)) return toast('Đây là mã kết nối app của khách: mở hồ sơ khách rồi bấm "Kết nối app".', true);
  if (/[?&]ghep=/.test(code)) return toast('Đây là mã ghép máy: quét bằng máy cần ghép.', true);
  try {
    const r = await api('scan.lookup', { code });
    if (r.kind === 'customer') { toast(`Khách: ${r.name}`); customerDetail(r.id); }
    else if (r.kind === 'invoice') invoiceDetail(r.id);
  } catch {}
}
// Camera: đọc QR bằng jsQR (chạy trong trình duyệt, cần trang https)
function scanSheet() {
  const manual = h('input', { placeholder: 'Hoặc gõ mã: KH-… / HD-…', autocapitalize: 'characters' });
  manual.addEventListener('keydown', e => { if (e.key === 'Enter') handleScan(manual.value); });
  return qrCamera('Quét mã', handleScan, manual);
}
// Bảng camera dùng chung: đọc được mã -> đóng bảng, gọi onText(chuỗi)
async function qrCamera(title, onText, extra) {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (!extra) return toast('Quét bằng camera cần bản app https (app cài từ GitHub, hoặc https://IP:8443)', true);
    return sheet(title, h('div', { style: 'display:grid;gap:8px' }, h('p', { class: 'small muted' }, 'Quét bằng camera cần bản app https (app cài từ GitHub, hoặc https://IP:8443)'), extra));
  }
  const video = h('video', { playsinline: true, muted: true, autoplay: true, style: 'width:100%;max-height:60vh;border-radius:10px;background:#000;object-fit:cover' });
  const st = h('p', { class: 'small muted' }, 'Đang mở camera…');
  const close = sheet(title, h('div', { style: 'display:grid;gap:8px' }, video, st, extra || null));
  const handleScan = txt => { close(); onText(txt); };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
  catch (e) { st.textContent = T('Không mở được camera: ') + T(e.message) + T('. Kiểm tra quyền camera trong Cài đặt.'); return; }
  video.srcObject = stream;
  try { await video.play(); } catch {}
  st.textContent = T('Đưa mã QR vào khung hình…');
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const stopAll = () => stream.getTracks().forEach(t => t.stop());
  const tick = () => {
    if (!video.isConnected) return stopAll();          // đóng bảng -> tắt camera
    if (video.readyState >= 2 && video.videoWidth) {
      const sc = Math.min(1, 640 / video.videoWidth);
      cv.width = Math.round(video.videoWidth * sc); cv.height = Math.round(video.videoHeight * sc);
      ctx.drawImage(video, 0, 0, cv.width, cv.height);
      const img = ctx.getImageData(0, 0, cv.width, cv.height);
      const res = jsQR(img.data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
      if (res && res.data) { stopAll(); if (navigator.vibrate) navigator.vibrate(60); handleScan(res.data); return; }
    }
    requestAnimationFrame(tick);
  };
  tick();
}
// Máy quét USB/Bluetooth: "gõ" mã rất nhanh rồi Enter -> nhận ra dù con trỏ đang ở đâu
let kbBuf = '', kbLast = 0, kbStart = 0;
document.addEventListener('keydown', e => {
  if (!S.me || myRole() === 'customer') return;
  const now = performance.now();
  if (e.key === 'Enter') {
    const buf = kbBuf; kbBuf = '';
    // mã khách KH-…, mã số cũ (30366, NB015), số hóa đơn HD-… / T0001488
    if (buf.length >= 5 && now - kbStart < buf.length * 35 + 120 && /^(KH-|HD-|NB\d|T\d{5,}|\d{5,}$)/i.test(buf)) {
      const ae = document.activeElement;
      if (ae && typeof ae.value === 'string' && ae.value.endsWith(buf)) ae.value = ae.value.slice(0, -buf.length);
      e.preventDefault(); e.stopPropagation();
      handleScan(buf);
    }
    return;
  }
  if (e.key.length !== 1) return;
  if (now - kbLast > 60) { kbBuf = ''; kbStart = now; }    // người gõ tay chậm hơn nhiều -> bắt đầu lại
  kbBuf += e.key; kbLast = now;
}, true);

// ---------- tìm nhanh trên mọi mục ----------
function quickSearch() {
  const q = h('input', { type: 'search', placeholder: 'Tên khách, SĐT, mã KH-…, dịch vụ, nhân viên, số hóa đơn…', autocomplete: 'off' });
  const box = h('div', { style: 'display:grid;gap:6px' });
  let t, close;
  const item = (icon, title, sub, onclick) => h('div', { class: 'item', onclick: () => { close(); onclick(); } }, h('div', { class: 'l' }, icon), h('div', { class: 't' }, title), h('div', { class: 'r' }), h('div', { class: 's' }, sub || ''));
  const run = () => {
    const v = q.value.trim();
    if (!v) return box.replaceChildren();
    api('search.all', { q: v }, true).then(r => {
      const g = [];
      if ((r.customers || []).length) g.push(h('div', { class: 'grp' }, 'Khách hàng'), h('div', { class: 'list' }, r.customers.map(c => item('👤', c.name, [c.phone, c.code].filter(Boolean).join(' · '), () => customerDetail(c.id)))));
      if ((r.services || []).length) g.push(h('div', { class: 'grp' }, 'Dịch vụ'), h('div', { class: 'list' }, r.services.map(s => item('💆', s.name, `${s.duration_min} phút · ${money(s.price)}`, () => myRole() === 'owner' ? serviceEdit(s) : toast(`${s.name}: ${money(s.price)}`)))));
      if ((r.staff || []).length) g.push(h('div', { class: 'grp' }, 'Nhân viên'), h('div', { class: 'list' }, r.staff.map(u => item('👥', u.display_name || u.username, ROLE[u.role], () => myRole() === 'owner' ? staffEdit(u) : toast(u.display_name)))));
      if ((r.invoices || []).length) g.push(h('div', { class: 'grp' }, 'Hóa đơn'), h('div', { class: 'list' }, r.invoices.map(i => item('🧾', `${i.number} · ${money(i.total)}`, `${i.customer_name || 'Khách lẻ'} · ${dmy(i.created_at)}`, () => invoiceDetail(i.id)))));
      box.replaceChildren(...(g.length ? g : [h('div', { class: 'empty' }, 'Không tìm thấy')]));
    }).catch(() => {});
  };
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 200); });
  close = sheet('Tìm nhanh', h('div', { style: 'display:grid;gap:10px' }, q, box));
}

// ---------- hệ thống / chẩn đoán ----------
function diagPanel() {
  const box = h('div', { style: 'display:grid;gap:10px' });
  const draw = () => {
    const d = Conn.diag();
    const row = (name, dotc, state, rtt) => h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 'l' }, h('span', { class: 'dot ' + dotc })), h('div', { class: 't' }, name), h('div', { class: 'r mono' }, rtt != null ? rtt + ' ms' : '–'), h('div', { class: 's' }, state));
    box.replaceChildren(
      h('div', { class: 'row between' }, h('b', {}, d.pathName), h('span', { class: 'mono' }, d.rtt != null ? d.rtt + ' ms' : '')),
      d.detail && h('p', { class: 'small muted mono' }, d.detail),
      h('div', { class: 'list' },
        row('Nội bộ', d.lan.ok ? 'lan' : d.lan.busy ? 'channel' : 'none', d.lan.state, d.lan.rtt),
        row('P2P', d.p2p.state === 'open' ? 'p2p' : d.p2p.state === 'trying' ? 'channel' : '', d.p2p.note, d.p2p.rtt),
        d.channels.map(c => row(`${c.name} (${c.kind})${c.active ? ' ★' : ''}`, c.welcomed ? 'lan' : c.up ? 'channel' : c.failed ? 'none' : '', c.state, c.rtt)),
        !d.internetStarted && h('div', { class: 'empty small' }, 'Kênh Internet chưa dùng (đang ưu tiên nội bộ)')),
      h('p', { class: 'small muted' }, `Đổi đường ${d.switches} lần · mã hóa ${d.crypto} · ${APP_VERSION}`));
  };
  draw();
  const t = setInterval(() => { if (!box.isConnected) clearInterval(t); else draw(); }, 1000);
  return box;
}
// Thùng rác: chỉ quản trị hệ thống. Dữ liệu xóa chỉ được đánh dấu (kể cả trên Google Drive), khôi phục được.
const TRASH_T = { customers: 'Khách', appointments: 'Lịch hẹn', invoices: 'Hóa đơn', services: 'Dịch vụ', products: 'Sản phẩm',
  users: 'Tài khoản', packages: 'Gói', notes: 'Ghi chú', cash_entries: 'Thu chi', bonuses: 'Thưởng', bonus_rates: 'Mức thưởng',
  stock_moves: 'Phiếu kho', package_moves: 'Cộng/trừ gói' };
async function trashSheet() {
  const box = h('div', { class: 'list' }, h('div', { class: 'empty' }, 'Đang tải…'));
  const load = () => api('trash.list', {}).then(rows => box.replaceChildren(...(rows.length ? rows.map(x => h('div', { class: 'item' },
    h('div', { class: 'l' }, '🗑'), h('div', { class: 't' }, x.label || x.id),
    h('div', { class: 'r' }, h('button', { class: 'btn ghost small', onclick: e => {
      e.stopPropagation();
      api('trash.restore', { table: x.tbl, id: x.id }).then(() => { toast('Đã khôi phục'); load(); }).catch(() => {});
    } }, 'Khôi phục')),
    h('div', { class: 's' }, `${TRASH_T[x.tbl] || x.tbl} · xóa ${dmy(x.updated_at)} ${hm(x.updated_at)}${x.by_name ? ' · ' + x.by_name : ''}`)))
    : [h('div', { class: 'empty' }, 'Thùng rác trống')]))).catch(() => {});
  sheet('Thùng rác', h('div', { style: 'display:grid;gap:10px' },
    h('p', { class: 'small muted' }, 'Dữ liệu bị xóa không mất: chỉ đánh dấu xóa trên mọi máy chủ và Google Drive. Khôi phục sẽ đồng bộ tới mọi máy.'), box));
  load();
}
async function vSystem(el) {
  const owner = myRole() === 'owner';
  const id = Conn.identity() || {};
  const lanIn = h('input', { placeholder: '192.168.1.125', inputmode: 'decimal' });
  const knownLan = (Conn.diag().lanAddrs || []);
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua), isWin = /Windows/.test(ua), isMac = /Macintosh/.test(ua) && !isIOS;
  // Tải chứng chỉ: mỗi địa chỉ 1 dòng + trạng thái "máy này đã tin chưa" (thử mở https của máy chủ)
  const certRows = knownLan.map(ip => {
    const st = h('span', { class: 'small muted' }, ' …');
    try {   // thử đúng kiểu kết nối app dùng: mở được wss = máy này đã tin chứng chỉ
      const ws = new WebSocket(`wss://${ip}:${Conn.LAN_HTTPS || 8443}/ws`);
      const done = (ok) => { st.textContent = T(ok ? ' ✅ máy này đã tin chứng chỉ' : ' ⚠ chưa tin (hoặc không cùng mạng)'); if (ok) st.style.color = 'green'; try { ws.close(); } catch (e) {} };
      const t = setTimeout(() => done(false), 5000);
      ws.onopen = () => { clearTimeout(t); done(true); };
      ws.onerror = () => { clearTimeout(t); done(false); };
    } catch (e) { st.textContent = T(' ⚠ không kiểm tra được'); }
    return h('div', { class: 'small' }, `Máy chủ ${ip}:`, st,
      isIOS ? [' · ', h('a', { href: `http://${ip}:${Conn.LAN_HTTP}/ca.crt`, target: '_blank', rel: 'noopener' }, 'tải qua Safari')] : null);
  });
  // Tải chứng chỉ ngay trong app (xin máy chủ qua kết nối mã hóa, tạo file tại chỗ): Chrome không chặn như tải qua http
  const certBtn = h('button', { class: 'btn ghost small', onclick: () => busy(certBtn, api('spa.ca', {}).then(r => {
    const url = URL.createObjectURL(new Blob([r.pem], { type: 'application/x-x509-ca-cert' }));
    const a = h('a', { href: url, download: 'spa-noi-bo.crt' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Đã tải spa-noi-bo.crt (thư mục Tải xuống) - mở file để cài');
  }).catch(() => {})) }, '⬇ Tải chứng chỉ của Clinic');
  const certSteps = isIOS ? 'iPhone/iPad: bấm "tải qua Safari" → Cho phép → Cài đặt → "Đã tải về hồ sơ" → Cài đặt → rồi Cài đặt chung → Giới thiệu → Cài đặt tin cậy chứng nhận → bật "Spa - chung chi goc…".'
    : isAndroid ? 'Android: bấm "Tải chứng chỉ của Clinic" → Cài đặt → Bảo mật → Mã hóa & thông tin xác thực → Cài đặt chứng chỉ → Chứng chỉ CA → chọn file spa-noi-bo.crt (trong Tải xuống) → Vẫn cài đặt.'
    : isWin ? 'Windows: bấm "Tải chứng chỉ của Clinic" (file spa-noi-bo.crt vào thư mục Tải xuống, hoặc trên chính máy chủ mở data\\certs\\ca.crt) → mở file → "Install Certificate" (Cài đặt chứng chỉ) → Current User → KHÔNG để "Automatically select…", chọn "Place all certificates in the following store" (Đặt tất cả chứng chỉ vào kho sau) → Browse → chọn đúng "Trusted Root Certification Authorities" (Tổ chức cấp chứng chỉ GỐC đáng tin cậy — không phải "trung gian") → OK → Next → Finish → Windows hỏi "Do you want to install this certificate?" → Yes. Rồi đóng hẳn app / trình duyệt và mở lại.'
    : isMac ? 'Mac: bấm "Tải chứng chỉ của Clinic" → mở file (Keychain Access, chọn "login") → bấm đúp "Spa - chung chi goc" → Trust → "When using this certificate": Always Trust → đóng, nhập mật khẩu máy. Rồi mở lại trình duyệt.'
    : 'Tải file chứng chỉ rồi cài vào mục "chứng chỉ gốc tin cậy" của máy.';
  // 2 mục kỹ thuật: thu gọn (bấm tam giác mới mở), đặt dưới mục Máy chủ
  const techCards = [
    h('details', { class: 'card' }, h('summary', {}, T('Kết nối')), diagPanel(),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost small', onclick: () => Conn.cutLan() }, 'Thử cắt / bật nội bộ'),
        h('button', { class: 'btn ghost small', onclick: () => Conn.cutP2P() }, 'Thử cắt P2P'),
        h('button', { class: 'btn ghost small', onclick: () => Conn.killChannel() }, 'Thử hỏng kênh'),
        h('button', { class: 'btn ghost small', onclick: () => Conn.reviveChannel() }, 'Bật lại kênh'))),
    h('details', { class: 'card' }, h('summary', {}, T('Mạng nội bộ của Clinic')),
      h('p', { class: 'small muted' }, knownLan.length ? `Địa chỉ đã biết: ${knownLan.join(', ')}` : 'Chưa biết địa chỉ máy chủ nội bộ.'),
      h('div', { class: 'row' }, h('div', { class: 'grow' }, lanIn), h('button', { class: 'btn ghost small', onclick: () => { if (Conn.addLan(lanIn.value.trim())) { toast('Đã thêm'); go('system'); } else toast('Địa chỉ nội bộ dạng 192.168.x.x', true); } }, 'Thêm'),
        h('button', { class: 'btn ghost small', onclick: () => { Conn.findLan(); toast('Đang tìm…'); } }, 'Tìm ngay')),
      h('p', { class: 'small muted' }, 'Lần đầu dùng mạng nội bộ, mỗi máy cần cài chứng chỉ của Clinic một lần (ở Clinic, cùng mạng với máy chủ). Chưa cài thì app vẫn chạy qua Internet.'),
      !isIOS && h('div', { class: 'row' }, certBtn),
      h('div', { style: 'display:grid;gap:6px' }, certRows.length ? certRows : h('div', { class: 'small' }, 'Chưa biết địa chỉ máy chủ nội bộ.')),
      h('p', { class: 'small muted' }, 'Mọi máy chủ của Clinic (máy PC, máy Pi…) dùng chung một chứng chỉ gốc: cài một lần trên mỗi thiết bị là tin được tất cả máy chủ, không cần cài riêng cho từng máy.'),
      h('details', { class: 'typed' }, h('summary', {}, T('Hướng dẫn cài chứng chỉ trên máy này')), h('p', { class: 'small muted' }, certSteps))),
  ];
  // Giao diện (theme) + ngôn ngữ: lưu riêng trên máy này
  let curTheme = 'auto';
  try { curTheme = localStorage.getItem('theme') || 'auto'; } catch (e) {}
  const themeSel = h('select', { onchange: e => applyTheme(e.target.value) },
    Object.entries(THEMES).map(([v, l]) => h('option', { value: v, selected: v === curTheme }, I18N.lang === 'en' ? l[1] : l[0])));
  const langSel = h('select', { onchange: e => { I18N.set(e.target.value); screenMain(); } },
    h('option', { value: 'vi', selected: I18N.lang === 'vi' }, 'Tiếng Việt'), h('option', { value: 'en', selected: I18N.lang === 'en' }, 'English'));
  const cards = [
    h('div', { class: 'card' }, h('h2', {}, 'Tài khoản'),
      h('dl', { class: 'kv' }, h('dt', {}, 'Người dùng'), h('dd', {}, `${S.me.display_name} (${S.me.username})`), h('dt', {}, 'Vai trò'), h('dd', {}, ROLE[S.me.role]),
        h('dt', {}, 'Máy này'), h('dd', {}, `${(S.welcome || {}).dev_name || ''} · ${id.dev || ''}`)),
      h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px' }, field('Giao diện', themeSel), field('Ngôn ngữ', langSel)),
      // khách kết nối bằng QR: không có mật khẩu -> không đổi mật khẩu / đăng xuất (chỉ gỡ ghép máy)
      h('div', { class: 'row' }, myRole() !== 'customer' && h('button', { class: 'btn ghost', onclick: changePassword }, 'Đổi mật khẩu'),
        myRole() !== 'customer' && h('button', { class: 'btn ghost', onclick: () => api('auth.logout').then(() => { S.me = null; screenLogin(); }).catch(() => {}) }, 'Đăng xuất'),
        h('button', { class: 'btn bad', onclick: unpair }, 'Gỡ ghép máy này'))),
  ];
  // Doanh nghiệp: ảnh biển hiệu + thông tin pháp lý (ai cũng xem được, quản trị sửa được)
  const biz = S.biz = await api('spa.info').catch(() => S.biz || null);
  if (biz) {
    const hourSel = (v, def) => h('select', {}, Array.from({ length: 25 }, (_, i) => h('option', { value: String(i), selected: String(i) === String(v || def) }, `${i}:00`)));
    const f = { biz_name: h('input', { value: biz.biz_name }), biz_tax: h('input', { value: biz.biz_tax }),
                biz_addr: h('input', { value: biz.biz_addr }), biz_phone: h('input', { value: biz.biz_phone, type: 'tel' }),
                open_from: hourSel(biz.open_from, 9), open_to: hourSel(biz.open_to, 20) };
    cards.splice(0, 0, h('div', { class: 'card' }, h('h2', {}, 'Doanh nghiệp'),
      h('img', { src: 'bien-hieu.webp', alt: 'Biển hiệu ' + (biz.biz_name || ''), class: 'signboard' }),
      owner ? h('div', { style: 'display:grid;gap:8px' }, field('Tên doanh nghiệp', f.biz_name), field('Mã số thuế', f.biz_tax),
          field('Địa chỉ', f.biz_addr), field('Điện thoại', f.biz_phone),
          h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Mở cửa từ', f.open_from)), h('div', { class: 'grow' }, field('Đến', f.open_to))),
          h('p', { class: 'small muted', style: 'margin:0' }, 'Khách chỉ đặt được trong giờ mở cửa (mọi ngày). Lễ tân đặt ngoài giờ thì app hỏi lại.'),
          h('button', { class: 'btn ghost', onclick: () => {
            const v = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()]));
            if (+v.open_to <= +v.open_from) return toast('Giờ đóng cửa phải sau giờ mở cửa', true);
            api('settings.save', v).then(() => { S.biz = { ...S.biz, ...v }; toast('Đã lưu thông tin doanh nghiệp'); }).catch(() => {});
          } }, 'Lưu thông tin doanh nghiệp'))
        : h('dl', { class: 'kv' }, h('dt', {}, 'Tên'), h('dd', {}, biz.biz_name), h('dt', {}, I18N.label('MST')), h('dd', {}, biz.biz_tax),
          h('dt', {}, 'Địa chỉ'), h('dd', {}, biz.biz_addr), h('dt', {}, 'Điện thoại'), h('dd', {}, biz.biz_phone),
          h('dt', {}, 'Giờ mở cửa'), h('dd', {}, `${biz.open_from || 9}:00 – ${biz.open_to || 20}:00, mọi ngày`))));
  }
  if (owner) {
    const st = await api('system.status').catch(() => null);
    if (st) {
      const name = h('input', { value: st.spa_name });
      cards.push(h('div', { class: 'card' }, h('h2', {}, 'Máy chủ'),
        h('dl', { class: 'kv' }, h('dt', {}, 'Mã Clinic'), h('dd', { class: 'mono' }, st.spa_code), h('dt', {}, 'Máy chủ'), h('dd', {}, st.server_name),
          h('dt', {}, 'Chạy được'), h('dd', {}, `${Math.floor(st.uptime_s / 3600)} giờ ${Math.floor(st.uptime_s % 3600 / 60)} phút`),
          h('dt', {}, 'Địa chỉ nội bộ'), h('dd', {}, (st.lan || []).join(', ') || '—'),
          h('dt', {}, 'Kênh Internet'), h('dd', {}, st.channels.map(c => `${c.name}${c.up ? '' : '✕'}`).join(', ')),
          h('dt', {}, 'Dữ liệu'), h('dd', {}, `${st.counts.customers} khách · ${st.counts.appointments} lịch · ${st.counts.invoices} hóa đơn · ${st.counts.users} tài khoản · ${st.counts.devices} máy`),
          h('dt', {}, 'Máy đang kết nối'), h('dd', {}, st.sessions.map(s => `${s.dev_name}${s.user ? ' (' + s.user + ')' : ''}: ${s.lan ? 'nội bộ' : s.p2p ? 'P2P' : s.via}`).join('; ') || '—')),
        field('Tên Clinic', name),
        h('button', { class: 'btn ghost', onclick: () => api('settings.save', { spa_name: name.value.trim() }).then(() => { toast('Đã lưu'); if (S.welcome) S.welcome.spa_name = name.value.trim(); }).catch(() => {}) }, 'Lưu tên Clinic')));
    }
    // Nhiều máy chủ + sao lưu Google Drive
    // Ghi chú tình trạng máy chủ tự báo (Pi: chạy bằng RAM / thẻ nhớ / tạm dừng vì RAM gần đầy). "!" đầu = cảnh báo đỏ
    // nhiều dòng: dòng 1 thẻ nhớ / RAM, dòng 2 tình trạng tự cập nhật (máy quầy)
    const srvNote = n => n ? n.split('\n').filter(Boolean).map(l => h('div', { class: 'small', style: l.startsWith('!') ? 'color:var(--bad);font-weight:600' : 'color:var(--muted)' },
      (l.startsWith('!') ? '⚠ ' : '') + l.replace(/^!\s*/, ''))) : null;
    const verOf = v => v ? h('div', { class: 'small muted' }, `Phiên bản máy chủ: ${v}`) : null;
    const sy = await api('sync.status').catch(() => null);
    if (sy) {
      const g = sy.google || {};
      const ago = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `${m} phút trước` : m < 2880 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`; };
      cards.push(h('div', { class: 'card' }, h('h2', {}, 'Máy chủ & sao lưu'),
        h('dl', { class: 'kv' },
          h('dt', {}, 'Máy này'), h('dd', {}, `${sy.server_name}${sy.leader ? ' · đang trực' : ''}`, verOf(sy.verl), srvNote(sy.note)),
          h('dt', {}, 'Máy chủ khác'), h('dd', {}, sy.peers.length ? sy.peers.map(p => h('div', {},
            `${p.alive ? '🟢' : '⚪'} ${p.name || p.id.slice(0, 8)} — ${p.alive ? 'đồng bộ qua ' + p.via : 'mất liên lạc ' + p.seen_s + ' giây'}`, verOf(p.verl), srvNote(p.note))) : 'Chưa có (1 máy chủ)'),
          h('dt', {}, 'Google Drive'), h('dd', {}, !g.configured ? 'Chưa cài (chạy google-drive.bat trên máy chủ)'
            : !g.enabled ? 'Đang tắt' : [
              h('div', {}, `Nhật ký: ${g.journal_up ? 'đưa lên ' + ago(g.journal_up) : 'chưa đưa lên'}${g.pending ? ` · còn ${g.pending} thay đổi chờ` : ' · đã đủ'}`),
              h('div', {}, `Ảnh chụp toàn bộ: mỗi ${g.every_h} giờ · lần cuối ${g.last ? ago(g.last) : 'chưa có'}`),
              g.error && h('div', { style: 'color:var(--bad)' }, '⚠ ' + g.error)])),
        h('p', { class: 'small muted' }, 'Thêm máy chủ: cài bản đóng gói trên máy mới bằng dữ liệu sao lưu của Clinic — các máy tự tìm nhau (cùng mạng nội bộ hoặc qua Internet) và đồng bộ liên tục. Một máy hỏng, máy còn lại vẫn phục vụ đầy đủ.'),
        h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: screensSheet }, '🖥 Màn hình phụ'),
          S.me.role === 'sysadmin' && h('button', { class: 'btn ghost', onclick: trashSheet }, '🗑 Thùng rác (dữ liệu đã xóa)'))));
    }
  }
  if (myRole() !== 'customer') {   // khách hàng: không cần các mục kỹ thuật
    cards.push(...techCards);
    cards.push(h('details', { class: 'card' }, h('summary', {}, T('Nhật ký kỹ thuật')), h('pre', { class: 'log' }, S.log.slice(-120).map(T).join('\n'))));
  }
  el.replaceChildren(...cards);
}
// ---------- Màn hình thông tin (chạy toàn màn hình trên máy chủ phụ) ----------
// board_on = danh sách mã máy chủ được bật màn hình (đồng bộ giữa các máy chủ); place = "Tên|vĩ độ|kinh độ" (thời tiết)
// Bảng "Màn hình phụ" (Hệ thống → Máy chủ & sao lưu): mỗi máy chủ 1 dòng: tình trạng, bật/tắt, chụp màn hình
async function screensSheet() {
  const list = h('div', { style: 'display:grid;gap:10px' }, h('div', { class: 'small muted' }, 'Đang tải…'));
  const extra = h('div', { style: 'display:grid;gap:10px' });
  const refreshBtn = h('button', { class: 'btn ghost' }, '↻ Làm mới');
  sheet('Màn hình phụ', h('div', { style: 'display:grid;gap:12px' },
    h('p', { class: 'small muted', style: 'margin:0' }, 'Màn hình thông tin treo tại các điểm: khách đang làm / đang chờ / sắp tới, bác sĩ & nhân viên, mã QR cài app, thời tiết, nhân viên được thưởng hôm qua. Bật thì máy đó tự mở toàn màn hình (khoảng 15 giây), tắt thì tự đóng.'),
    list, extra), [refreshBtn, h('button', { class: 'btn ghost', onclick: boardView }, '🖥 Xem màn hình tại đây')]);
  const shots = {};   // giữ ảnh đã chụp khi bấm Làm mới
  async function load() {
    const [sy, b] = await Promise.all([api('sync.status'), api('board.get')]);
    const on = new Set(String(b.board_on || '').split(',').filter(Boolean));
    const servers = [{ id: sy.server_id, name: sy.server_name, scr: sy.scr, bri: sy.bri, alive: true, here: true },
      ...sy.peers.map(p => ({ id: p.id, name: p.name || p.id.slice(0, 8), scr: p.scr, bri: p.bri, alive: p.alive }))]
      .sort((x, y) => (y.scr ? 1 : 0) - (x.scr ? 1 : 0));
    list.replaceChildren(...servers.map(s => screenRow(s, on, shots)));
    if (!extra.childElementCount) extra.append(themeField(b), placeField(b));
  }
  refreshBtn.onclick = () => busy(refreshBtn, load().catch(() => {}));
  load().catch(() => list.replaceChildren(h('div', { class: 'small', style: 'color:var(--bad)' }, 'Không tải được danh sách máy chủ')));
}
function screenRow(s, on, shots) {
  const st = !s.alive ? '⚪ Mất liên lạc' : s.scr === 'mo' ? '🟢 Đang hiện màn hình thông tin' : s.scr === 'tat' ? '⚫ Có màn hình phụ - đang tắt' : '— Chưa thấy màn hình phụ ở máy này';
  const cb = h('input', { type: 'checkbox', checked: on.has(s.id), style: 'width:22px;height:22px;flex:none;margin:0' });
  cb.onchange = () => {
    if (cb.checked) on.add(s.id); else on.delete(s.id);
    api('board.save', { board_on: [...on].join(',') }).then(() => toast(cb.checked ? `Đã bật màn hình trên ${s.name} (khoảng 15 giây)` : `Đã tắt màn hình trên ${s.name}`))
      .catch(() => { cb.checked = !cb.checked; if (cb.checked) on.add(s.id); else on.delete(s.id); });
  };
  const pic = h('div');
  const show = r => pic.replaceChildren(h('div', { class: 'small muted' }, `Chụp lúc ${new Date(r.at).toLocaleTimeString('vi-VN')}`),
    h('img', { src: r.img, alt: 'Màn hình ' + s.name, style: 'width:100%;border:1px solid var(--line);border-radius:8px;margin-top:4px' }));
  if (shots[s.id]) show(shots[s.id]);
  const shotBtn = h('button', { class: 'btn ghost small', disabled: !s.alive || !s.scr }, '📷 Chụp màn hình');
  shotBtn.onclick = () => busy(shotBtn, api('screen.shot', { server_id: s.id }).then(r => { shots[s.id] = r; show(r); }).catch(() => {}));
  // Độ sáng màn hình phụ (chỉ máy có đèn nền chỉnh được, vd màn hình cảm ứng của Pi). Thả tay ra mới gửi.
  let bright = null;
  if (s.alive && s.bri != null && s.bri >= 0) {
    const lbl = h('span', { style: 'min-width:3.5em;text-align:right' }, `${s.bri}%`);
    const rg = h('input', { type: 'range', min: 5, max: 100, step: 5, value: s.bri, style: 'flex:1;min-width:0' });
    rg.oninput = () => { lbl.textContent = rg.value + '%'; };
    rg.onchange = () => { rg.disabled = true; api('screen.bright', { server_id: s.id, pct: +rg.value })
      .then(r => { lbl.textContent = r.bri + '%'; s.bri = r.bri; toast(`Độ sáng ${s.name}: ${r.bri}%`); })
      .catch(() => { rg.value = s.bri; lbl.textContent = s.bri + '%'; }).finally(() => { rg.disabled = false; }); };
    bright = h('div', { style: 'display:flex;gap:10px;align-items:center' }, h('span', {}, '☀ Độ sáng'), rg, lbl);
  }
  return h('div', { class: 'card', style: 'margin:0;display:grid;gap:8px' },
    h('div', {}, h('b', {}, s.name), s.here ? h('span', { class: 'small muted' }, ' (máy đang kết nối)') : null, h('div', { class: 'small' }, st)),
    h('div', { class: 'row', style: 'align-items:center;gap:12px' },
      h('label', { style: 'display:flex;gap:8px;align-items:center;cursor:pointer' }, cb, h('span', {}, 'Bật màn hình thông tin')), shotBtn),
    bright, pic);
}
// Giao diện màn hình phụ (chung cho mọi màn hình): đổi là các màn hình tự đổi trong khoảng 15 giây
function themeField(b) {
  const cur = b.theme || 'kem';
  const sel = h('select', {}, Object.entries(Bang.THEMES).map(([k, t]) => h('option', { value: k, selected: k === cur }, t.name)));
  sel.onchange = () => api('board.save', { theme: sel.value })
    .then(() => toast(`Đã đổi giao diện: ${Bang.THEMES[sel.value].name} (màn hình tự đổi trong khoảng 15 giây)`))
    .catch(() => { sel.value = cur; });
  return field('Giao diện màn hình (chung cho mọi màn hình)', sel);
}
function placeField(b) {
  const [pName] = String(b.place || '').split('|');
  const placeIn = h('input', { value: pName || '', placeholder: 'VD: Hà Nội, Đà Nẵng, Thủ Đức…' });
  const found = h('div', { style: 'display:grid;gap:6px' });
  const findBtn = h('button', { class: 'btn ghost small' }, 'Tìm');
  findBtn.onclick = () => {
    const q = placeIn.value.trim();
    if (!q) return toast('Nhập tên tỉnh / thành phố / quận', true);
    busy(findBtn, fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=vi&format=json`)
      .then(r => r.json()).then(j => {
        const rs = j.results || [];
        found.replaceChildren(...(rs.length ? rs.map(x => {
          const label = [x.name, x.admin1, x.country].filter(Boolean).join(', ');
          return h('button', { class: 'btn ghost small', style: 'text-align:left', onclick: () => {
            const place = `${x.name}|${x.latitude.toFixed(4)}|${x.longitude.toFixed(4)}`;
            api('board.save', { place }).then(() => { toast('Đã chọn ' + label); placeIn.value = x.name; found.replaceChildren(); }).catch(() => {});
          } }, label);
        }) : [h('div', { class: 'small muted' }, 'Không tìm thấy - thử tên khác (không dấu cũng được)')]));
      }).catch(() => toast('Không tìm được (cần Internet)', true)));
  };
  return h('div', { style: 'display:grid;gap:6px' },
    field('Nơi xem thời tiết (chung cho mọi màn hình)', h('div', { class: 'row' }, h('div', { class: 'grow' }, placeIn), findBtn)), found);
}
function boardView() {
  let m = null;
  const close = () => { if (m) m.stop(); m = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  m = Bang.mount(document.body, { load: () => api('board.get'), every: 20000, onClose: close });
  try { document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
}
// Giao diện hiển thị: [tên tiếng Việt, tên tiếng Anh, màu thanh trạng thái]
const THEMES = {
  auto: ['Tự động (theo máy)', 'Automatic (device)', null], light: ['Sáng — vàng MND', 'Light — MND gold', '#8a6d24'],
  dark: ['Tối — vàng MND', 'Dark — MND gold', '#1c1a17'], rose: ['Hồng phấn', 'Rose', '#b4506a'], jade: ['Xanh ngọc', 'Jade', '#21806a'],
  ocean: ['Xanh biển', 'Ocean blue', '#2557a7'], lavender: ['Tím oải hương', 'Lavender', '#7650a8'], night: ['Đêm xanh', 'Night blue', '#161b22'],
  contrast: ['Tương phản cao (dễ đọc)', 'High contrast', '#000000'],
};
function applyTheme(t) {
  if (!THEMES[t]) t = 'auto';
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('theme', t); } catch (e) {}
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', THEMES[t][2] || '#8a6d24');
}
function changePassword() {
  const o = h('input', { type: 'password', autocomplete: 'current-password' }), n = h('input', { type: 'password', autocomplete: 'new-password' });
  const btn = h('button', { class: 'btn' }, 'Đổi mật khẩu');
  let close;
  btn.onclick = () => busy(btn, api('auth.change_password', { old: o.value, new: n.value }).then(() => { toast('Đã đổi mật khẩu'); close(); }).catch(() => {}));
  close = sheet('Đổi mật khẩu', h('div', { style: 'display:grid;gap:10px' }, field('Mật khẩu hiện tại', o), field('Mật khẩu mới', n)), btn);
}
function unpair() {
  if (!window.confirm(T('Gỡ ghép máy này? Muốn dùng lại phải xin mã ghép máy mới từ quản trị.'))) return;
  Conn.forget(); S.me = null; S.welcome = null; screenPair('Đã gỡ ghép máy.');
}

const VIEWS = { stock: vStock, cash: vCash, bonus: el => vBonus(el, false), mybonus: el => vBonus(el, true),
  appts: el => vAppts(el, false), mine: el => vAppts(el, true), customers: vCustomers, invoices: vInvoices, services: vServices,
  staff: vStaff, devices: vDevices, reports: vReports, system: vSystem, my: vMy, book: vBook, profile: vProfile };

// ---------- khởi động ----------
Conn.on('welcome', m => {
  const prevUser = S.me && S.me.id;
  S.welcome = m;
  if (m.need_owner) { if (!document.querySelector('.center h1') || !/Chào mừng/.test($('.center h1').textContent)) screenSetup(); return; }
  if (!m.user) { if (S.me || !$('#app input[autocomplete="current-password"]')) { S.me = null; screenLogin(); } return; }
  S.me = m.user;
  if (!$('nav.tabs') || prevUser !== m.user.id) screenMain();
});
Conn.on('state', d => {
  const b = $('#cbadge');
  if (b) b.replaceWith(connBadge());
  const cs = $('#cstate'); if (cs) cs.textContent = T(`Nội bộ: ${d.lan.state}` + (d.internetStarted ? ` · Internet: ${d.channels.filter(c => c.up).length}/${d.channels.length} kênh` : ''));
  const ban = $('#banner');
  if (ban) ban.replaceChildren(...(d.path ? [] : [h('div', { class: 'wrap', style: 'padding-bottom:0' }, h('div', { class: 'banner' }, 'Mất kết nối tới máy chủ, đang tự nối lại…'))]));
});
function boot() {
  if (!Conn.hasIdentity()) return screenPair();
  screenConnecting();
  Conn.start().catch(e => screenPair(e.message));
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    // quay lại app (hoặc mỗi 30 phút) -> hỏi GitHub có bản mới không
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 30 * 60000);
  }).catch(() => {});
  // bản mới vừa cài xong -> mời tải lại (không tự tải lại để không mất chữ đang gõ)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || document.getElementById('upd')) return;
    const b = h('div', { id: 'upd', style: 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:99;' +
      'background:var(--accent,#8a6d24);color:#fff;padding:10px 16px;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center;font-size:14px' },
      'Đã có bản mới của app', h('button', { class: 'btn small', style: 'background:#fff;color:#000;padding:6px 12px', onclick: () => location.reload() }, 'Tải lại'));
    document.body.appendChild(b);
  });
}
})();

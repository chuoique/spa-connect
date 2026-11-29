// MÀN HÌNH THÔNG TIN (treo ở quầy / phòng chờ): đang phục vụ, đang chờ, sắp tới, đội ngũ,
// QR cài app, thời tiết hôm nay + 3 ngày tới, nhân viên được thưởng hôm qua.
// Dùng chung cho: bang.html (trình duyệt toàn màn hình trên máy chủ phụ) và app của quản trị (nút "Xem màn hình").
window.Bang = (function () {
  'use strict';
  const APP_URL = 'https://chuoique.github.io/spa-connect/';
  const CSS = `
.bang{--bg:#f7f2e8;--card:#fffdf8;--card2:#fbf8f0;--ink:#2b2418;--muted:#7d7262;--gold:#8a6d24;--gold2:#b8973f;--line:#e6dcc6;--live:#2f7d5b;--wait:#b7791f;--rain:#2b6cb0;--on:#fff;
  position:fixed;inset:0;background:var(--bg);color:var(--ink);font-family:"Segoe UI",system-ui,-apple-system,Roboto,"Noto Sans",sans-serif;
  font-size:clamp(13px,2.25vh,34px);display:grid;grid-template-rows:auto 1fr;overflow:hidden;z-index:9000}
.bang *{box-sizing:border-box}
.bang .b-top{display:flex;align-items:center;gap:1.4em;padding:.7em 1.6em;border-bottom:2px solid var(--gold2);background:var(--card)}
.bang .b-logo{height:3.6em;width:auto}
.bang .b-name{font-size:1.5em;font-weight:600;color:var(--gold);letter-spacing:.02em;line-height:1.2}
.bang .b-name small{display:block;font-size:.55em;color:var(--muted);font-weight:400;letter-spacing:.08em;text-transform:uppercase}
.bang .b-clock{margin-left:auto;text-align:right;line-height:1.1}
.bang .b-time{font-size:2.6em;font-weight:300;font-variant-numeric:tabular-nums;color:var(--ink)}
.bang .b-date{color:var(--muted);font-size:.95em}
.bang .b-off{color:#b3261e;font-size:.8em}
.bang .b-main{display:grid;grid-template-columns:2.1fr 1fr 1fr;gap:1.1em;padding:1.1em 1.4em;min-height:0}
.bang .b-col{display:flex;flex-direction:column;gap:1.1em;min-height:0;min-width:0}
.bang .b-card{background:var(--card);border:1px solid var(--line);border-radius:.8em;padding:.8em 1em;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.bang .b-grow{flex:1 1 0}
.bang h3{margin:0 0 .5em;font-size:.85em;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);display:flex;align-items:center;gap:.5em}
.bang h3 .n{margin-left:auto;background:var(--gold);color:var(--on);border-radius:1em;padding:.05em .6em;font-size:.95em;letter-spacing:0}
.bang .dot{width:.6em;height:.6em;border-radius:50%;display:inline-block;background:var(--live);box-shadow:0 0 0 .25em rgba(47,125,91,.15)}
.bang .dot.w{background:var(--wait);box-shadow:0 0 0 .25em rgba(183,121,31,.15)}
.bang .b-serve{display:grid;grid-template-columns:repeat(auto-fill,minmax(14em,1fr));gap:.7em;align-content:start;overflow:hidden}
.bang .b-s{border:1px solid var(--line);border-left:.3em solid var(--live);border-radius:.6em;padding:.55em .8em;background:var(--card2)}
.bang .b-s .c{font-size:1.25em;font-weight:600}
.bang .b-s .sv{color:var(--ink);margin:.1em 0 .25em}
.bang .b-s .who{color:var(--muted);font-size:.9em}
.bang .b-s .t{float:right;color:var(--live);font-weight:600;font-variant-numeric:tabular-nums}
.bang .b-two{display:grid;grid-template-columns:1fr 1fr;gap:1.1em;min-height:0;flex:1 1 0}
.bang ul{list-style:none;margin:0;padding:0;overflow:hidden;flex:1 1 0;min-height:0}
.bang .b-serve{flex:1 1 0;min-height:0}
.bang li{display:flex;gap:.7em;align-items:baseline;padding:.42em 0;border-bottom:1px dashed var(--line)}
.bang li:last-child{border-bottom:0}
.bang li .tm{font-variant-numeric:tabular-nums;color:var(--gold);font-weight:600;min-width:3em}
.bang li .bd{min-width:0;flex:1}
.bang li .bd b{font-weight:600}
.bang li .bd div{color:var(--muted);font-size:.88em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bang .empty{color:var(--muted);font-style:italic;padding:.4em 0}
.bang .more{color:var(--muted);font-size:.85em;padding-top:.3em}
.bang .b-staff li .st{margin-left:auto;font-size:.8em;border-radius:1em;padding:.1em .6em;white-space:nowrap}
.bang .b-staff .st.busy{background:rgba(47,125,91,.12);color:var(--live)}
.bang .b-staff .st.prep{background:rgba(183,121,31,.14);color:var(--wait)}
.bang .b-qr{align-items:center;text-align:center}
.bang .b-qr img{width:min(100%,13em);height:auto;image-rendering:pixelated;margin:.2em auto .4em;display:block}
.bang .b-qr p{margin:0;color:var(--muted);font-size:.9em;line-height:1.35}
.bang .b-qr p b{color:var(--ink)}
.bang .b-wnow{display:flex;align-items:center;gap:.6em}
.bang .b-wnow .ic{font-size:2.6em;line-height:1}
.bang .b-wnow .tp{font-size:2.2em;font-weight:300}
.bang .b-wnow .ds{color:var(--muted);font-size:.9em;line-height:1.3}
.bang .b-wdays{display:grid;grid-template-columns:repeat(3,1fr);gap:.4em;margin-top:.6em;text-align:center}
.bang .b-wdays div{background:var(--card2);border-radius:.5em;padding:.35em .2em;font-size:.88em}
.bang .b-wdays .ic{font-size:1.6em;display:block;line-height:1.3}
.bang .b-wdays .rn{color:var(--rain);font-size:.85em}
.bang .b-qr img{border-radius:.4em}
.bang .b-bonus li .star{color:var(--gold2)}
.bang .b-bonus li .k{margin-left:auto;color:var(--muted);font-size:.85em;white-space:nowrap}
.bang .b-x{position:absolute;bottom:.5em;right:.5em;border:0;background:var(--line);color:var(--ink);border-radius:50%;width:2.2em;height:2.2em;font-size:1em;cursor:pointer}
@media (max-aspect-ratio:1/1){.bang{font-size:clamp(11px,1.3vh,26px)}.bang .b-main{grid-template-columns:1fr 1fr}.bang .b-col.main{grid-column:1/-1}}
`;
  // Giao diện màn hình phụ (quản trị chọn trong app: Màn hình phụ → Giao diện). dark: dùng logo chữ MND nền trong suốt.
  // thứ tự biến: bg, card, card2, ink, muted, gold, gold2, line, live, wait, rain, on
  const VARS = ['bg', 'card', 'card2', 'ink', 'muted', 'gold', 'gold2', 'line', 'live', 'wait', 'rain', 'on'];
  const THEMES = {
    kem:  { name: 'Kem — vàng MND (sáng)', c: ['#f7f2e8', '#fffdf8', '#fbf8f0', '#2b2418', '#7d7262', '#8a6d24', '#b8973f', '#e6dcc6', '#2f7d5b', '#b7791f', '#2b6cb0', '#fff'] },
    toi:  { name: 'Tối — vàng MND', dark: 1, c: ['#14120f', '#1d1a16', '#24201b', '#f3ece0', '#a89d8b', '#d4b05a', '#b8973f', '#3a332a', '#4fb286', '#e0a33c', '#7fb3e8', '#14120f'] },
    ngoc: { name: 'Xanh ngọc', c: ['#eef6f3', '#ffffff', '#f5faf8', '#18302a', '#5d7a72', '#21806a', '#3aa58b', '#cfe4dd', '#21806a', '#b7791f', '#2b6cb0', '#fff'] },
    hong: { name: 'Hồng phấn', c: ['#fbf1f3', '#ffffff', '#fdf6f7', '#3a2128', '#8a6670', '#b4506a', '#d27a91', '#f0d5dc', '#2f7d5b', '#b7791f', '#2b6cb0', '#fff'] },
    bien: { name: 'Xanh biển', c: ['#eef3fb', '#ffffff', '#f5f8fd', '#17243a', '#5b6b85', '#2557a7', '#4f7fd0', '#d4def0', '#2f7d5b', '#b7791f', '#2557a7', '#fff'] },
    dem:  { name: 'Đêm xanh (tối)', dark: 1, c: ['#0d1117', '#161b22', '#1c232c', '#e6edf3', '#8b98a5', '#e3b341', '#c69026', '#30363d', '#3fb950', '#d29922', '#79c0ff', '#0d1117'] },
    tp:   { name: 'Tương phản cao (dễ đọc xa)', dark: 1, c: ['#000000', '#000000', '#111111', '#ffffff', '#dddddd', '#ffd400', '#ffd400', '#777777', '#3dff7a', '#ffb000', '#8fd0ff', '#000'] },
  };
  const applyTheme = (box, logo, key) => {
    const t = THEMES[key] || THEMES.kem;
    VARS.forEach((v, i) => box.style.setProperty('--' + v, t.c[i]));
    const src = t.dark ? 'logo-mnd.png' : 'logo.png';
    if (logo.getAttribute('src') !== src) logo.setAttribute('src', src);
  };
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else el.setAttribute(k, v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  };
  // Tên khách trên màn hình chung: chỉ hiện đủ tên gọi, họ + tên đệm viết tắt ("Nguyễn Thị Lan" -> "N. T. Lan")
  const mask = n => {
    const w = String(n || '').trim().split(/\s+/).filter(Boolean);
    if (!w.length) return 'Khách';
    return w.length === 1 ? w[0] : w.slice(0, -1).map(x => x[0].toLocaleUpperCase('vi') + '.').join(' ') + ' ' + w[w.length - 1];
  };
  const hm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const DOW = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const DOW3 = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const who = (staff, title) => staff ? (title ? `${title} ${staff}` : staff) : '';

  // ---------- thời tiết (Open-Meteo, miễn phí, không cần khóa) ----------
  const WX = [[0, '☀️', 'Trời quang'], [1, '🌤️', 'Ít mây'], [2, '⛅', 'Có mây'], [3, '☁️', 'Nhiều mây'], [48, '🌫️', 'Sương mù'],
    [57, '🌦️', 'Mưa phùn'], [61, '🌦️', 'Mưa nhỏ'], [63, '🌧️', 'Mưa vừa'], [67, '🌧️', 'Mưa to'], [77, '❄️', 'Tuyết'],
    [80, '🌦️', 'Mưa rào nhẹ'], [82, '🌧️', 'Mưa rào'], [86, '❄️', 'Mưa tuyết'], [99, '⛈️', 'Dông']];
  const wx = c => { for (const w of WX) if (c <= w[0]) return w; return WX[WX.length - 1]; };
  // place = "Tên|vĩ độ|kinh độ"
  async function weather(place) {
    const [name, lat, lon] = String(place || '').split('|');
    if (!lat || !lon) return null;
    const key = 'bang-thoi-tiet';
    let c = null;
    try { c = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    if (c && c.place === place && Date.now() - c.at < 30 * 60000) return c;
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
        '&current=temperature_2m,relative_humidity_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
        '&timezone=auto&forecast_days=4';
      const r = await fetch(u);
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      c = { place, name, at: Date.now(), cur: j.current, daily: j.daily };
      try { localStorage.setItem(key, JSON.stringify(c)); } catch (e) {}
      return c;
    } catch (e) { return c && c.place === place ? c : null; }   // mất Internet: dùng bản cũ (nếu có)
  }

  function mount(root, opt) {
    if (!document.getElementById('bang-css')) document.head.append(h('style', { id: 'bang-css' }, CSS));
    const time = h('div', { class: 'b-time' }), date = h('div', { class: 'b-date' }), off = h('div', { class: 'b-off' });
    const name = h('div', { class: 'b-name' });
    const logo = h('img', { class: 'b-logo', src: 'logo.png', alt: '' });
    const serve =h('div', { class: 'b-serve' }), nServe = h('span', { class: 'n' });
    const waitL = h('ul'), nWait = h('span', { class: 'n' }), upL = h('ul'), nUp = h('span', { class: 'n' });
    const staffL = h('ul'), bonusL = h('ul'), qr = h('div', { class: 'b-card b-qr' }), wxBox = h('div');
    const box = h('div', { class: 'bang' },
      h('div', { class: 'b-top' }, logo, name,
        h('div', { class: 'b-clock' }, time, date, off)),
      h('div', { class: 'b-main' },
        h('div', { class: 'b-col main' },
          h('div', { class: 'b-card b-grow' }, h('h3', {}, h('span', { class: 'dot' }), 'Đang phục vụ', nServe), serve),
          h('div', { class: 'b-two' },
            h('div', { class: 'b-card' }, h('h3', {}, h('span', { class: 'dot w' }), 'Đang chờ', nWait), waitL),
            h('div', { class: 'b-card' }, h('h3', {}, 'Sắp tới', nUp), upL))),
        h('div', { class: 'b-col' },
          h('div', { class: 'b-card b-grow b-staff', style: 'flex-grow:1.8' },h('h3', {}, 'Bác sĩ & nhân viên'), staffL),
          h('div', { class: 'b-card b-grow b-bonus' }, h('h3', {}, '★ Được thưởng hôm qua'), bonusL)),
        h('div', { class: 'b-col' }, qr, h('div', { class: 'b-card b-grow' }, h('h3', {}, 'Thời tiết'), wxBox))),
      opt.onClose && h('button', { class: 'b-x', title: 'Đóng', onclick: () => opt.onClose() }, '✕'));
    root.append(box);

    const tick = () => {
      const d = new Date();
      time.textContent = hm(d.getTime());
      date.textContent = `${DOW[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    };
    // vẽ danh sách rồi bỏ bớt dòng cuối cho tới khi vừa khung (không có dòng bị cắt ngang), thay bằng "+N nữa"
    const fit = (box, total, moreTag) => {
      let shown = box.children.length;
      const over = () => box.clientHeight && box.lastElementChild.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom + 1;
      if (shown >= total && !over()) return;
      const more = h(moreTag, { class: 'more' }, `+ ${total - shown} nữa`);
      box.append(more);
      while (shown > 0 && over()) { box.children[shown - 1].remove(); shown--; more.textContent = `+ ${total - shown} nữa`; }
    };
    const list = (ul, rows, max, fn, emptyText) => {
      ul.replaceChildren(...(rows.length ? rows.slice(0, max).map(fn) : [h('li', { class: 'empty' }, emptyText)]));
      if (rows.length) fit(ul, rows.length, 'li');
    };
    let last = null, qrFor = null, place = null, verSeen = null;
    function render(d) {
      // màn hình trên máy chủ phụ: máy chủ lên bản mới -> tải lại trang để dùng giao diện / mã mới
      if (opt.reloadOnUpdate && d.ver) { if (verSeen && verSeen !== d.ver) { location.reload(); return; } verSeen = d.ver; }
      last = d;
      applyTheme(box, logo, opt.theme || d.theme);
      name.replaceChildren('Chào mừng quý khách', h('small', {}, 'Welcome'));
      const now = Date.now();
      nServe.textContent = d.serving.length; nWait.textContent = d.waiting.length; nUp.textContent = d.upcoming.length;
      serve.replaceChildren(...(d.serving.length ? d.serving.slice(0, 12).map(a => {
        const left = a.end_at ? Math.round((a.end_at - now) / 60000) : null;
        const t = left != null && left > 0 ? `còn ${left}′` : `${Math.max(0, Math.round((now - a.start_at) / 60000))}′`;
        return h('div', { class: 'b-s' }, h('span', { class: 't' }, t), h('div', { class: 'c' }, mask(a.customer)),
          h('div', { class: 'sv' }, a.service || 'Dịch vụ'),
          h('div', { class: 'who' }, [who(a.staff, a.staff_title), a.doctor && `BS ${a.doctor}`].filter(Boolean).join(' · ') || '—'));
      }) : [h('div', { class: 'empty' }, 'Chưa có khách đang làm dịch vụ')]));
      if (d.serving.length) fit(serve, d.serving.length, 'div');
      const row = a => h('li', {}, h('span', { class: 'tm' }, hm(a.start_at)),
        h('div', { class: 'bd' }, h('b', {}, mask(a.customer)), h('div', {}, [a.service, a.staff].filter(Boolean).join(' · '))));
      list(waitL, d.waiting, 7, row, 'Không có khách chờ');
      list(upL, d.upcoming, 7, row, 'Chưa có lịch trong 2 giờ tới');
      // đội ngũ: đang làm (có khách đang phục vụ) / chuẩn bị (khách đã đến hoặc hẹn trong 30 phút)
      const ppl = new Map();
      const add = (n, title, st, what) => { if (n && (!ppl.has(n) || st === 'busy')) ppl.set(n, { title, st, what }); };
      for (const a of d.serving) { add(a.staff, a.staff_title, 'busy', a.service); add(a.doctor, 'BS', 'busy', a.service); }
      for (const a of d.waiting.concat(d.upcoming.filter(a => a.start_at - now < 30 * 60000))) add(a.staff, a.staff_title, 'prep', a.service);
      const staff = [...ppl.entries()].sort((x, y) => (x[1].st > y[1].st ? 1 : -1));
      list(staffL, staff, 9, ([n, p]) => h('li', {}, h('div', { class: 'bd', title: p.what || '' }, h('b', {}, who(n, p.title))),
        h('span', { class: 'st ' + p.st }, p.st === 'busy' ? 'Đang làm' : 'Chuẩn bị')), 'Chưa có ca đang làm');
      list(bonusL, d.bonus_yesterday, 8, b => h('li', {}, h('span', { class: 'star' }, '★'), h('div', { class: 'bd' }, h('b', {}, who(b.name, b.title))),
        h('span', { class: 'k' }, `${b.n} lượt`)), 'Chưa có');
      off.textContent = opt.showOff && !d.on ? 'Màn hình đang tắt trong cài đặt' : '';
      if (qrFor !== d.spa_code && window.qrcode) {
        qrFor = d.spa_code;
        const q = qrcode(0, 'M'); q.addData(APP_URL + '?spa=' + encodeURIComponent(d.spa_code)); q.make();
        qr.replaceChildren(h('h3', {}, 'Ứng dụng khách hàng'), h('img', { src: q.createDataURL(8, 2), alt: 'Mã QR cài app' }),
          h('p', {}, h('b', {}, 'Quét bằng camera điện thoại'), h('br'), 'để cài app: xem lịch hẹn, đặt lịch, gói dịch vụ'));
      }
      if (place !== d.place) { place = d.place; loadWx(); }
    }
    async function loadWx() {
      if (!place) { wxBox.replaceChildren(h('div', { class: 'empty' }, 'Chưa chọn nơi xem thời tiết (quản trị: Hệ thống → Màn hình thông tin)')); return; }
      const w = await weather(place);
      if (!w) { wxBox.replaceChildren(h('div', { class: 'empty' }, 'Chưa lấy được thời tiết (cần Internet)')); return; }
      const c = w.cur || {}, dl = w.daily || {}, [, ic, ds] = wx(c.weather_code);
      const days = [1, 2, 3].filter(i => dl.time && dl.time[i]).map(i => {
        const dd = new Date(dl.time[i] + 'T00:00:00'), x = wx(dl.weather_code[i]);
        return h('div', {}, h('b', {}, DOW3[dd.getDay()]), h('span', { class: 'ic', title: x[2] }, x[1]),
          `${Math.round(dl.temperature_2m_min[i])}–${Math.round(dl.temperature_2m_max[i])}°`,
          dl.precipitation_probability_max && dl.precipitation_probability_max[i] != null ? h('div', { class: 'rn' }, `💧${dl.precipitation_probability_max[i]}%`) : null);
      });
      wxBox.replaceChildren(
        h('div', { class: 'b-wnow' }, h('span', { class: 'ic' }, ic), h('span', { class: 'tp' }, `${Math.round(c.temperature_2m)}°`),
          h('div', { class: 'ds' }, h('b', {}, w.name || ''), h('br'), ds,
            dl.temperature_2m_min ? ` · ${Math.round(dl.temperature_2m_min[0])}–${Math.round(dl.temperature_2m_max[0])}°` : '',
            c.relative_humidity_2m != null ? ` · ẩm ${c.relative_humidity_2m}%` : '')),
        h('div', { class: 'b-wdays' }, days));
    }
    let failed = 0;
    async function refresh() {
      try { render(await opt.load()); failed = 0; } catch (e) {
        failed++;
        if (failed > 1) off.textContent = 'Mất kết nối máy chủ - đang thử lại…';
      }
    }
    applyTheme(box, logo, opt.theme);
    tick(); refresh();
    const t1 = setInterval(tick, 1000), t2 = setInterval(refresh, opt.every || 15000), t3 = setInterval(() => { if (place) loadWx(); }, 30 * 60000);
    return { stop() { clearInterval(t1); clearInterval(t2); clearInterval(t3); box.remove(); }, get data() { return last; },
      setTheme(k) { opt.theme = k; applyTheme(box, logo, k); } };
  }
  return { mount, weather, mask, THEMES };
})();

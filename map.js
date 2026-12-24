/* 環球科學巡禮：台南地圖、6 個在地角色、沿路線走路動畫（學生端、教師端共用）
   地圖是程式畫的簡化示意圖（不是精確地圖）；地點座標用經緯度換算：x＝(經度−120)×600、y＝(23.45−緯度)×600。
   關卡 id → 地點在 LEVEL_LOC；老師勾的關卡照順序走，連續同一地點的關卡合成一站（站內顯示 1/2、2/2）。 */
(function () {
  const P = (lon, lat) => [Math.round((lon - 120) * 600), Math.round((23.45 - lat) * 600)];
  const W = 400, H = 340;

  /** 地點。soon＝即將開放（還沒有關卡，等闖關系統補題） */
  const LOCS = {
    start:       { name: '台南車站', area: '東區', at: P(120.213, 22.997), icon: '🚉' },
    saltfield:   { name: '井仔腳瓦盤鹽田', area: '北門', at: P(120.115, 23.272), icon: '🧂' },
    solar:       { name: '漁電共生光電場', area: '將軍', at: P(120.18, 23.2), icon: '☀️' },
    saltmount:   { name: '七股鹽山', area: '七股', at: P(120.11, 23.152), icon: '⛰️' },
    lighthouse:  { name: '國聖港燈塔', area: '七股', at: P(120.035, 23.105), icon: '🗼' },
    sciencepark: { name: '南科晶圓廠', area: '新市', at: P(120.275, 23.1), icon: '🏭' },
    observatory: { name: '南瀛天文館', area: '大內', at: P(120.375, 23.162), icon: '🔭' },
    reservoir:   { name: '曾文水庫發電廠', area: '大內', at: P(120.53, 23.235), icon: '💧' },
    hotspring:   { name: '關子嶺溫泉', area: '白河', at: P(120.505, 23.335), icon: '♨️' },
    chimei:      { name: '奇美博物館', area: '仁德', at: P(120.232, 22.93), icon: '🏛️' },
    heidi:       { name: '黑面琵鷺保護區', area: '七股', at: P(120.07, 23.045), icon: '🦢', soon: '生態系' },
    anping:      { name: '安平港', area: '安平', at: P(120.152, 22.99), icon: '⚓' },
    zuozhen:     { name: '左鎮化石園區', area: '左鎮', at: P(120.41, 23.058), icon: '🦴', soon: '化石' },
    hill308:     { name: '308 高地', area: '左鎮', at: P(120.475, 22.99), icon: '🪨', soon: '岩石與礦物' },
  };
  /** 關卡庫 id（後端 levels.ts）→ 地點 */
  const LEVEL_LOC = {
    'static-quiz': 'sciencepark', 'elec-quiz': 'sciencepark', 'elec-circuit': 'solar', 'magnet-physical': 'reservoir',
    'matter-quiz': 'saltfield', 'electrolyte-physical': 'saltmount', 'heat-quiz': 'hotspring', 'sky-quiz': 'observatory',
    'rgb-physical': 'lighthouse', 'light-optics': 'lighthouse', 'custom-physical': 'chimei', 'tide-quiz': 'anping', 'buoyancy-quiz': 'anping',
  };
  /** 關卡的地點：伺服器有給 loc 就用（關卡王也有），舊資料再查對照表。可以傳關卡物件或 id */
  const locOf = L => (L && typeof L === 'object' ? L.loc || LEVEL_LOC[L.id] : LEVEL_LOC[L]) || 'chimei';

  /** 台南市簡化輪廓（順時針，從北門海邊開始） */
  const OUTLINE = [
    [120.135, 23.36], [120.25, 23.39], [120.38, 23.41], [120.5, 23.415], [120.6, 23.38], [120.655, 23.3], [120.63, 23.2],
    [120.6, 23.1], [120.55, 23.0], [120.49, 22.93], [120.4, 22.9], [120.3, 22.885], [120.205, 22.89], [120.17, 22.93],
    [120.15, 22.975], [120.12, 23.01], [120.07, 23.03], [120.03, 23.07], [120.025, 23.11], [120.06, 23.15], [120.085, 23.2],
    [120.095, 23.26], [120.11, 23.31],
  ].map(([a, b]) => P(a, b));
  const ZENGWEN = [[120.6, 23.28], [120.55, 23.245], [120.47, 23.19], [120.4, 23.16], [120.33, 23.13], [120.24, 23.115], [120.16, 23.075], [120.08, 23.045]].map(([a, b]) => P(a, b));
  /** 折線 → 平滑曲線（Catmull-Rom 轉貝茲） */
  function smooth(pts, closed) {
    const n = pts.length, g = i => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    let d = 'M' + pts[0].join(' ');
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
      d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0]} ${p2[1]}`;
    }
    return closed ? d + 'Z' : d;
  }

  /** 路線：起點＋各站。levels＝[{id}…]（照老師勾的順序）→ [{loc, from, to}]：第 from～to 關都在這一站 */
  function stations(levels) {
    const out = [];
    (levels || []).forEach((L, i) => {
      const loc = locOf(L), last = out[out.length - 1];
      if (last && last.loc === loc) last.to = i; else out.push({ loc, from: i, to: i });
    });
    return out;
  }
  /** 第 li 關在第幾站（li 超過＝已破關，停在最後一站） */
  function stationOf(st, li) {
    const k = st.findIndex(s => li >= s.from && li <= s.to);
    return k >= 0 ? k : st.length - 1;
  }
  /** 兩點之間的彎曲路段（往左右交錯拱） */
  function segPath(a, b, k) {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], s = (k % 2 ? 1 : -1) * 0.22;
    return `M${a[0]} ${a[1]} Q${(mx - dy * s).toFixed(1)} ${(my + dx * s).toFixed(1)} ${b[0]} ${b[1]}`;
  }
  /** 第 k 段＝第 k−1 站（k＝0 時是起點）走到第 k 站 */
  const pointOf = (st, k) => (k < 0 ? LOCS.start : LOCS[st[k].loc]).at;

  /* ---------- 角色（原創扁平卡通，腳底在 (0,0)，高約 40） ---------- */
  const face = (y, s = 1, x = 0, ink = '#222', glint = '#fff') => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="-5" cy="0" r="2.4" fill="${ink}"/><circle cx="5" cy="0" r="2.4" fill="${ink}"/>
    <circle cx="-4.2" cy="-0.9" r="0.8" fill="${glint}"/><circle cx="5.8" cy="-0.9" r="0.8" fill="${glint}"/>
    <ellipse cx="-8.5" cy="4" rx="2.6" ry="1.6" fill="#ff8fa3" opacity=".7"/><ellipse cx="8.5" cy="4" rx="2.6" ry="1.6" fill="#ff8fa3" opacity=".7"/>
    <path d="M-2.5 3.5 Q0 6 2.5 3.5" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/></g>`;
  const AVATARS = {
    spoonbill: { name: '黑面琵鷺', desc: '七股溼地的冬季嬌客', draw: () => `
      <path d="M-4 -2 L-5 0 M4 -2 L5 0" stroke="#333" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="0" cy="-14" rx="13" ry="12" fill="#fff" stroke="#d6dbe2" stroke-width="1.2"/>
      <path d="M8 -22 Q20 -30 18 -16" fill="#f2f4f7" stroke="#d6dbe2"/>
      <ellipse cx="0" cy="-28" rx="9" ry="8.5" fill="#fff" stroke="#d6dbe2" stroke-width="1.2"/>
      <path d="M-7 -31 Q0 -35 7 -31 L7 -26 Q0 -24 -7 -26 Z" fill="#222"/>
      <path d="M6 -28 Q14 -28 17 -24 Q21 -20 17 -19 Q13 -19 12 -23 Q9 -25 6 -25 Z" fill="#222"/>
      <circle cx="-3" cy="-29" r="1.8" fill="#fff"/><circle cx="-3" cy="-29" r="1" fill="#222"/>
      <ellipse cx="-6" cy="-23" rx="2.2" ry="1.3" fill="#ff8fa3" opacity=".7"/>
      <path d="M-4 -36 Q-8 -42 -2 -40 M0 -36 Q0 -43 3 -39" stroke="#f3d36b" stroke-width="2" fill="none" stroke-linecap="round"/>` },
    salt: { name: '鹽粒', desc: '北門鹽田曬出來的結晶', draw: () => `
      <path d="M-13 -24 L0 -31 L13 -24 L0 -17 Z" fill="#ffffff" stroke="#c9d3df" stroke-width="1.2"/>
      <path d="M-13 -24 L0 -17 L0 -1 L-13 -8 Z" fill="#eef3f8" stroke="#c9d3df" stroke-width="1.2"/>
      <path d="M13 -24 L0 -17 L0 -1 L13 -8 Z" fill="#dbe4ee" stroke="#c9d3df" stroke-width="1.2"/>
      <path d="M-9 -24 L-4 -26.5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
      ${face(-11, 0.8)}` },
    caltrop: { name: '菱角', desc: '官田的菱角，兩隻角最有名', draw: () => `
      <path d="M-20 -24 Q-12 -20 -10 -14 Q-12 -3 0 -2 Q12 -3 10 -14 Q12 -20 20 -24 Q14 -27 8 -26 Q0 -32 -8 -26 Q-14 -27 -20 -24 Z" fill="#5b3a4a" stroke="#3b2430" stroke-width="1.2"/>
      <path d="M-6 -27 Q0 -30 6 -27" stroke="#8a6176" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M0 -31 L0 -36" stroke="#4a8a3c" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="3.5" cy="-36" rx="3.5" ry="2" fill="#6fbf5a"/>
      ${face(-15, 1, 0, '#fff', '#222')}` },
    lighthouse: { name: '小燈塔', desc: '國聖港燈塔，台灣本島最西', draw: () => `
      <path d="M-10 0 L-7 -24 L7 -24 L10 0 Z" fill="#fff" stroke="#c9d3df" stroke-width="1.2"/>
      <path d="M-9.2 -6 L9.2 -6 L8.5 -12 L-8.5 -12 Z M-7.9 -18 L7.9 -18 L7.4 -22 L-7.4 -22 Z" fill="#e2483d"/>
      <rect x="-9" y="-27" width="18" height="3.5" rx="1.5" fill="#333"/>
      <rect x="-5.5" y="-34" width="11" height="7" rx="2" fill="#ffe27a" stroke="#333" stroke-width="1"/>
      <path d="M-5 -38 Q0 -43 5 -38 Z" fill="#e2483d" stroke="#333" stroke-width="1"/>
      <path d="M7 -31 L18 -35 L18 -27 Z M-7 -31 L-18 -35 L-18 -27 Z" fill="#ffe27a" opacity=".55"/>
      ${face(-15, 0.8)}` },
    mango: { name: '芒果', desc: '玉井的愛文芒果', draw: () => `
      <path d="M-3 -1 Q-15 -2 -14 -16 Q-13 -30 0 -32 Q13 -32 14 -20 Q15 -6 5 -2 Q1 -0.5 -3 -1 Z" fill="#ffb627" stroke="#e08a12" stroke-width="1.2"/>
      <path d="M-10 -14 Q-9 -24 -1 -27" stroke="#ffd36e" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>
      <path d="M5 -29 Q9 -33 6 -38" stroke="#6b4a2a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M6 -35 Q16 -40 19 -33 Q12 -29 6 -35 Z" fill="#4caf50" stroke="#2e7d32" stroke-width="1"/>
      ${face(-15)}` },
    milkfish: { name: '虱目魚', desc: '台南人早餐的好朋友', draw: () => `
      <path d="M-14 -12 L-22 -20 L-20 -12 L-22 -4 Z" fill="#7fa7c9" stroke="#5a7fa3" stroke-width="1.1"/>
      <ellipse cx="0" cy="-12" rx="15" ry="10" fill="#b9d3ea" stroke="#5a7fa3" stroke-width="1.2"/>
      <path d="M-14 -11 Q0 -3 14 -11 Q8 -3 0 -2.5 Q-8 -3 -14 -11 Z" fill="#eef5fb"/>
      <path d="M-3 -22 L2 -27 L5 -21 Z" fill="#7fa7c9"/>
      <path d="M-4 -2 L-5 0 M4 -2 L5 0" stroke="#5a7fa3" stroke-width="2" stroke-linecap="round"/>
      ${face(-13, 0.85, 4)}` },
  };
  /** 隊伍顏色（依隊伍 id 固定）：同一個角色可以重複選，靠顏色分辨 */
  const COLORS = ['#e2483d', '#2f80ed', '#27ae60', '#f2994a', '#9b51e0', '#00a3a3', '#d6336c', '#8d6e63'];
  function colorOf(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; }
  /** 角色 SVG 片段（腳底在原點）。color＝隊伍顏色（腳下的圓盤＋小旗子） */
  function avatar(id, color, opt = {}) {
    const A = AVATARS[id] || AVATARS.salt;
    return `<ellipse cx="0" cy="1" rx="14" ry="4.5" fill="${color || '#888'}" opacity=".85"/>
      ${opt.flag ? `<path d="M-16 -2 L-16 -30" stroke="#555" stroke-width="1.5"/><path d="M-16 -30 L-4 -26 L-16 -22 Z" fill="${color}"/>` : ''}
      <g class="fu-body">${A.draw()}</g>`;
  }
  /** 單獨一個角色的小圖（選角色畫面用） */
  function avatarIcon(id, color, size = 72) {
    return `<svg viewBox="-24 -46 48 50" width="${size}" height="${size}" style="background:none;overflow:visible">${avatar(id, color)}</svg>`;
  }

  /* ---------- 地圖 ---------- */
  /** opt：levels、done（目前關卡 li）、teams [{id,avatar,name,li,qi,size,status}]、me（學生端自己這隊 id）、labels（教師端顯示隊名） */
  function svg(opt) {
    const st = stations(opt.levels), used = new Set(st.map(s => s.loc));
    const curK = opt.done == null ? -1 : (opt.done >= (opt.levels || []).length ? st.length : stationOf(st, opt.done));
    const halo = 'paint-order="stroke" stroke="#fffdf5" stroke-width="3.2" stroke-linejoin="round"';
    let s = `<svg class="fu-map" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="background:#a9dcf0;border-radius:14px;display:block;width:100%;height:auto">
      <defs><pattern id="fuWave" width="26" height="14" patternUnits="userSpaceOnUse"><path d="M2 8 Q8 3 14 8" stroke="#d4effa" stroke-width="1.4" fill="none"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="url(#fuWave)"/>
      <path d="${smooth(OUTLINE, true)}" fill="#cfe9b0" stroke="#fffdf5" stroke-width="5"/>
      <path d="${smooth(OUTLINE, true)}" fill="none" stroke="#9cc47a" stroke-width="1.5"/>
      ${[[120.6, 23.34], [120.585, 23.16], [120.56, 23.07], [120.62, 23.26], [120.44, 23.38]].map(([a, b]) => { const [x, y] = P(a, b);
        return `<path d="M${x - 12} ${y + 6} L${x - 3} ${y - 8} L${x + 2} ${y - 2} L${x + 6} ${y - 6} L${x + 13} ${y + 6} Z" fill="#a9cf86" stroke="#8fbb6a" stroke-width="1"/><path d="M${x - 5} ${y - 5} L${x - 3} ${y - 8} L${x - 1} ${y - 5}" fill="#fffdf5"/>`; }).join('')}
      <path d="${smooth(ZENGWEN)}" fill="none" stroke="#6cc3ea" stroke-width="5" stroke-linecap="round"/>
      <text x="${P(120.43, 23.192)[0]}" y="${P(120.43, 23.192)[1]}" font-size="9" fill="#2a86b5" transform="rotate(20 ${P(120.43, 23.192).join(' ')})" ${halo}>曾文溪</text>
      <text x="14" y="${H - 16}" font-size="11" fill="#3f8fb5" letter-spacing="3">台灣海峽</text>
      <text x="${W - 12}" y="22" font-size="15" font-weight="800" fill="#2c5f2d" text-anchor="end" ${halo}>環球科學巡禮・台南篇</text>`;
    // 路線
    st.forEach((x, k) => {
      const d = segPath(pointOf(st, k - 1), pointOf(st, k), k), done = k < curK || (k === curK && opt.done != null);
      s += `<path id="fuSeg${k}" d="${d}" fill="none" stroke="${done ? '#ff7a1a' : '#fff'}" stroke-width="${done ? 4 : 3}" stroke-dasharray="${done ? '' : '2 6'}" stroke-linecap="round" opacity="${done ? .95 : .9}"/>`;
    });
    // 沒用到的地點、即將開放
    Object.entries(LOCS).forEach(([key, L]) => {
      if (used.has(key) || key === 'start') return;
      const [x, y] = L.at;
      s += `<g opacity="${L.soon ? .75 : .45}"><circle cx="${x}" cy="${y}" r="9" fill="#e9eef2" stroke="#9aa8b5" stroke-width="1.5" stroke-dasharray="${L.soon ? '3 2' : ''}"/>
        <text x="${x}" y="${y + 3.5}" font-size="9" text-anchor="middle" style="filter:grayscale(1)">${L.icon}</text>
        <text x="${x}" y="${y + 19}" font-size="7.5" fill="#56606b" text-anchor="middle" ${halo}>${L.name}${L.soon ? '・即將開放' : ''}</text></g>`;
    });
    // 起點
    { const [x, y] = LOCS.start.at; s += `<circle cx="${x}" cy="${y}" r="7" fill="#fff" stroke="#ff7a1a" stroke-width="2"/><text x="${x}" y="${y + 3}" font-size="8" text-anchor="middle">🚉</text>
      <text x="${x + 10}" y="${y + 3}" font-size="8" fill="#a04a00" ${halo}>出發</text>`; }
    // 各站
    st.forEach((x, k) => {
      const L = LOCS[x.loc], [cx, cy] = L.at, state = k < curK ? 'done' : k === curK ? 'now' : 'next';
      const ring = state === 'done' ? '#27ae60' : state === 'now' ? '#ffb000' : '#9aa8b5';
      s += `<g class="fu-st fu-${state}">${state === 'now' ? `<circle cx="${cx}" cy="${cy}" r="15" fill="none" stroke="#ffb000" stroke-width="3"><animate attributeName="r" values="14;21;14" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0;.9" dur="1.8s" repeatCount="indefinite"/></circle>` : ''}
        <circle cx="${cx}" cy="${cy}" r="14" fill="#fff" stroke="${ring}" stroke-width="3"/>
        <text x="${cx}" y="${cy + 5}" font-size="14" text-anchor="middle">${L.icon}</text>
        <circle cx="${cx + 11}" cy="${cy - 11}" r="6.5" fill="${ring}"/><text x="${cx + 11}" y="${cy - 8.2}" font-size="8.5" font-weight="700" fill="#fff" text-anchor="middle">${state === 'done' ? '✓' : k + 1}</text>
        <text x="${cx}" y="${cy + 26}" font-size="9" font-weight="700" fill="#2b2b2b" text-anchor="middle" ${halo}>${L.name}</text></g>`;
    });
    // 角色：同一站的隊伍排開
    const at = {};
    (opt.teams || []).forEach(t => { const k = t.li >= (opt.levels || []).length ? st.length - 1 : stationOf(st, t.li); (at[k] ||= []).push(t); });
    Object.entries(at).forEach(([k, list]) => {
      const [cx, cy] = pointOf(st, +k);
      list.forEach((t, i) => {
        const n = list.length, ox = (i - (n - 1) / 2) * Math.min(22, 120 / n), oy = -15 - (n > 4 ? (i % 2) * 6 : 0), sc = opt.labels ? 0.62 : 0.78;
        const x = st[+k], sub = x && x.to > x.from && t.status === 'playing' ? `${t.li - x.from + 1}/${x.to - x.from + 1}` : '';
        s += `<g class="fu-team" data-team="${t.id}" data-x="${cx + ox}" data-y="${cy + oy}" transform="translate(${cx + ox} ${cy + oy})">
          <g class="fu-hop"><g transform="scale(${sc})">${avatar(t.avatar, colorOf(t.id), { flag: !!opt.labels })}</g></g>
          ${opt.labels ? `<text y="10" font-size="7.5" font-weight="700" fill="${colorOf(t.id)}" text-anchor="middle" ${halo}>${esc(t.name)}${t.status === 'finish' ? ' 🏁' : ''}</text>` : ''}
          ${sub ? `<g transform="translate(13 -30)"><rect x="-9" y="-7" width="18" height="11" rx="5.5" fill="#2b2b2b"/><text y="1.5" font-size="7.5" fill="#fff" text-anchor="middle" font-weight="700">${sub}</text></g>` : ''}</g>`;
      });
    });
    return s + '</svg>';
  }
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** 走路動畫：把某隊角色從 from 站沿路線走到 to 站（相鄰才沿曲線，跨多站就一段段走）。回傳 Promise */
  function walk(root, teamId, levels, fromLi, toLi, msPerSeg = 1600) {
    const mapEl = root.querySelector('svg.fu-map'), g = root.querySelector(`.fu-team[data-team="${teamId}"]`);
    if (!mapEl || !g) return Promise.resolve();
    const st = stations(levels), a = fromLi < 0 ? -1 : stationOf(st, fromLi), b = toLi >= levels.length ? st.length - 1 : stationOf(st, toLi);
    if (b <= a) return Promise.resolve();
    const hop = g.querySelector('.fu-hop'), endX = +g.dataset.x, endY = +g.dataset.y, [tx, ty] = pointOf(st, b), ox = endX - tx, oy = endY - ty;
    const segs = [];
    for (let k = a + 1; k <= b; k++) { const p = mapEl.querySelector('#fuSeg' + k); if (p) segs.push(p); }
    return segs.reduce((pr, p, i) => pr.then(() => new Promise(res => {
      const len = p.getTotalLength(), t0 = performance.now(), last = i === segs.length - 1;
      p.setAttribute('stroke', '#ff7a1a'); p.setAttribute('stroke-dasharray', ''); p.setAttribute('stroke-width', '4');
      const step = now => {
        const u = Math.min(1, (now - t0) / msPerSeg), e = u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        const pt = p.getPointAtLength(e * len), ahead = p.getPointAtLength(Math.min(len, e * len + 1));
        const k = last ? e : 0;
        g.setAttribute('transform', `translate(${pt.x + ox * k} ${pt.y + oy * k})`);
        const flip = ahead.x < pt.x - 0.01 ? -1 : 1;
        hop.setAttribute('transform', `translate(0 ${(-Math.abs(Math.sin(u * Math.PI * 7)) * 5 * (1 - u * u)).toFixed(2)}) scale(${flip} 1)`);
        if (u < 1) requestAnimationFrame(step); else { hop.setAttribute('transform', ''); res(); }
      };
      requestAnimationFrame(step);
    })), Promise.resolve());
  }
  /** 把角色先放在 li 那一站（走路動畫開始前） */
  function placeAt(root, teamId, levels, li) {
    const g = root.querySelector(`.fu-team[data-team="${teamId}"]`); if (!g) return;
    const st = stations(levels), [x, y] = pointOf(st, li < 0 ? -1 : stationOf(st, li));
    g.setAttribute('transform', `translate(${x} ${y - 15})`);
  }

  window.FuMap = { LOCS, LEVEL_LOC, AVATARS, locOf, stations, stationOf, colorOf, avatar, avatarIcon, svg, walk, placeAt };
})();

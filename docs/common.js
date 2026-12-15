// 前端共用工具：跳脫 HTML、網址/電話自動連結、輕量 Markdown 渲染、串流預覽清理
window.APP_UI = (() => {
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function linkify(s) {
    const saved = [];
    const step1 = s.replace(/\[([^\]]{1,80})\]\((https?:\/\/[^\s<>)"']+)\)/g, (_, label, url) => {
      saved.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
      return `\u0000L${saved.length - 1}\u0000`;
    });
    return step1
      .replace(/(https?:\/\/[^\s<>）)】，。、；！？]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/(^|[^\d\/\-a-zA-Z])(0\d-\d{3,4}-?\d{3,4})/g, (_, pre, tel) => `${pre}<a href="tel:${tel.replace(/-/g, '')}">${tel}</a>`)
      .replace(/\u0000L(\d+)\u0000/g, (_, i) => saved[Number(i)]);
  }
  // 已查證之東華官方常用系統網址白名單：AI 回答提到對應系統時自動附上可點擊的「快速前往網站」膠囊（避免 AI 亂編網址）
  const OFFICIAL_PORTALS = [
    ['網路註冊系統', 'https://sys.ndhu.edu.tw/aa/reg/register/', /網路註冊系統|網路報到|學籍資料登錄|上傳畢業證書/],
    ['臺灣銀行學雜費入口網', 'https://school.bot.com.tw/', /臺灣銀行學雜費|台灣銀行學雜費|下載.*繳費單|繳費單下載|111332/],
    ['臺灣銀行就學貸款入口網', 'https://sloan.bot.com.tw/', /就學貸款入口網|臺灣銀行對保|台灣銀行對保|就學貸款/],
    ['宿舍申請系統', 'https://sys.ndhu.edu.tw/SA/dorm/Login.aspx', /宿舍申請系統|申請宿舍|綁定室友|登記室友|床位公告/],
    ['學生轉系所申請系統', 'https://sys.ndhu.edu.tw/AA/REG/TransferDep/student/login.aspx', /轉系所申請系統|線上.*轉系|115-2.*轉系/],
    ['東華校務行事曆', 'https://sys.ndhu.edu.tw/AA/calendar/?yd=115', /校務行事曆|行事曆/],
    ['課規查詢系統', 'https://sys.ndhu.edu.tw/aa/class/RuleSearch/', /課規查詢系統|課程規劃表|專業選修學程/],
    ['學校信箱密碼重設（gms）', 'https://gms.ndhu.edu.tw/passwd', /gms\.ndhu\.edu\.tw|學校.*(E-?mail|信箱).*密碼|忘記密碼/i],
    ['東華教務處網站', 'https://aa.ndhu.edu.tw/', /教務處網頁|教務處網站|教務資訊系統|課務組|註冊組/],
    ['東華新生專區', 'https://rc135.ndhu.edu.tw/', /新生專區/],
    ['學務處生活輔導組', 'https://osa.ndhu.edu.tw/', /生活輔導組|生輔組|學生請假/],
    ['圖書資訊處網站', 'https://lic.ndhu.edu.tw/', /圖書資訊處|圖資處|宿舍網路|宿網/],
    ['東華招生資訊網', 'https://exam.ndhu.edu.tw/', /招生資訊網|招生網|寒假轉學|申請入學簡章/],
    ['東華校園公告系統', 'https://announce.ndhu.edu.tw/', /校園公告系統/],
  ];
  function renderQuickLinks(answer) {
    const text = String(answer ?? '');
    if (!text) return '';
    const hits = OFFICIAL_PORTALS.filter(([, url, re]) => re.test(text) && !text.includes(url)).slice(0, 4);
    if (!hits.length) return '';
    return `<div class="sources"><span>${ICON('link')}快速前往網站：</span>${hits.map(([name, url]) =>
      `<a class="src-pill src-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ${ICON('external', 'trail')}</a>`
    ).join('')}</div>`;
  }
  function renderInlineCites(html, citations) {
    const map = new Map((Array.isArray(citations) ? citations : []).map(c => [Number(c.n), c]));
    return html.replace(/\[(\d+(?:\s*[,、]\s*\d+)*)\](?!\()/g, (_, nums) =>
      nums.split(/[,、]/).map(s => Number(s.trim())).filter(n => n >= 1 && n <= 20).map(n => {
        const hit = map.get(n);
        if (hit) {
          return `<button type="button" class="cite-badge" data-cn="${n}" title="來源 ${n}：${esc(hit.source)}" aria-label="查看來源 ${n}：${esc(hit.source)}">${n}</button>`;
        }
        return `<span class="cite-badge is-pending" aria-hidden="true">${n}</span>`;
      }).join('')
    );
  }
  function openCitationModal(c) {
    if (!c) return;
    let m = document.getElementById('ndhu-cite-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ndhu-cite-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card cite-card">
          <div class="sheet-head">
            <h3 id="citeModalHead">${ICON('doc')}資料來源</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <div class="cite-modal-body" id="citeModalBody"></div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    const head = m.querySelector('#citeModalHead');
    const body = m.querySelector('#citeModalBody');
    const tag = c.staff ? `<span class="badge-int">${ICON('lock')}內部</span>` : `<span class="cite-num-pill">來源 ${esc(c.n)}</span>`;
    head.innerHTML = `${ICON('doc')}段落出處核對`;
    body.innerHTML = `
      <div class="cite-src-title">${tag}<b>${esc(c.source)}</b></div>
      ${c.excerpt ? `<blockquote class="cite-excerpt">${esc(c.excerpt)}${c.excerpt.length >= 215 ? '…' : ''}</blockquote>` : ''}
      <div class="cite-actions">
        ${c.url ? `<a class="gmap-btn primary" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${ICON('link')}開啟官方原始網頁 ${ICON('external', 'trail')}</a>` : '<span class="status">此資料為知識庫內部整理／無外部連結</span>'}
      </div>`;
    m.hidden = false;
  }
  function bindCitations(el, citations) {
    if (!el || !Array.isArray(citations) || !citations.length) return;
    const map = new Map(citations.map(c => [Number(c.n), c]));
    el.querySelectorAll('.cite-badge[data-cn]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        haptic(8);
        const c = map.get(Number(btn.dataset.cn));
        if (c) openCitationModal(c);
      };
    });
  }
  function md(text, citations) {
    const lines = renderInlineCites(linkify(esc(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')), citations).split('\n');
    let html = '', list = null;
    for (const raw of lines) {
      const line = raw.trim();
      const h = line.match(/^#{1,6}\s+(.*)/);
      if (h) { if (list) { html += `</${list}>`; list = null; } html += `<p><strong>${h[1]}</strong></p>`; continue; }
      const ul = line.match(/^[-*•]\s+(.*)/), ol = line.match(/^\d+[.、)]\s*(.*)/);
      const type = ul ? 'ul' : ol ? 'ol' : null;
      if (type) {
        if (list !== type) { if (list) html += `</${list}>`; html += `<${type}>`; list = type; }
        html += `<li>${(ul || ol)[1]}</li>`;
      } else {
        if (list) { html += `</${list}>`; list = null; }
        if (line) html += `<p>${line}</p>`;
      }
    }
    if (list) html += `</${list}>`;
    return html;
  }
  function cleanPreview(t) {
    return String(t ?? '').replace(/\s*[【\[]\s*(?:完|完整|部|部分|無|無資|無資料)?(?:\s*[|｜:：]\s*[\d,\s、]*)?\s*[】\]]?\s*$/, '').trim();
  }
  function readImage(file, maxDim = 1600) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const s = maxDim / Math.max(w, h);
          w = Math.round(w * s); h = Math.round(h * s);
        }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const mimeType = file.type === 'image/png' && file.size < 1.5 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
        const dataUrl = c.toDataURL(mimeType, 0.85);
        resolve({ mimeType, data: dataUrl.split(',')[1], previewUrl: dataUrl });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('圖片讀取失敗')); };
      img.src = url;
    });
  }
  function startSearchAnim(bubble, opts = {}) {
    const steps = opts.isStaff
      ? (opts.hasImage
          ? ['正在判讀圖片並比對內部知識…', '正在查詢相關作業流程與規定…', '正在為你整理處理步驟與依據…']
          : ['正在搜尋內部作業知識與公開規定…', '正在比對處理流程與相關案例…', '正在為你整理結論與依據…'])
      : (opts.hasImage
          ? ['正在讀取圖片並比對入學規定…', '正在核對最新簡章與公告條文…', '正在為你整理貼心重點回覆…']
          : ['正在搜尋東華入學知識庫…', '正在比對最新簡章與公告條文…', '正在為你整理重點回覆…']);
    let idx = 0;
    bubble.classList.add('searching');
    bubble.innerHTML = `
      <div class="search-loader" role="status" aria-live="polite">
        <div class="search-head">
          <span class="search-orbit" aria-hidden="true"><span></span></span>
          <span class="search-label">${esc(steps[0])}</span>
        </div>
        <div class="search-bars" aria-hidden="true">
          <span class="sbar w1"></span>
          <span class="sbar w2"></span>
          <span class="sbar w3"></span>
        </div>
      </div>`;
    const timer = setInterval(() => {
      idx = Math.min(idx + 1, steps.length - 1);
      const label = bubble.querySelector('.search-label');
      if (!label) { clearInterval(timer); return; }
      label.classList.add('fade');
      setTimeout(() => {
        if (!bubble.contains(label)) return;
        label.textContent = steps[idx];
        label.classList.remove('fade');
      }, 180);
      if (idx >= steps.length - 1) clearInterval(timer);
    }, 1500);
    return () => {
      clearInterval(timer);
      bubble.classList.remove('searching');
    };
  }
  function openLightbox(url, caption, pins, route) {
    let lb = document.getElementById('ndhu-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'ndhu-lightbox';
      lb.className = 'lightbox';
      lb.innerHTML = `
        <div class="lightbox-box">
          <div class="lightbox-bar">
            <span class="lightbox-title"></span>
            <span class="lightbox-zoom">
              <button type="button" data-z="out" aria-label="縮小">−</button>
              <button type="button" data-z="reset" title="重設大小">100%</button>
              <button type="button" data-z="in" aria-label="放大">＋</button>
            </span>
            <a class="lightbox-open" target="_blank" rel="noopener noreferrer">原圖 ${ICON('external', 'trail')}</a>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <div class="lightbox-body"><div class="lightbox-stage"><img alt="" draggable="false"><div class="lightbox-pins"></div></div></div>
          <div class="lightbox-hint">雙指縮放／滾輪縮放・拖曳移動・點兩下快速放大（不會縮放整個網頁）</div>
        </div>`;
      const body = lb.querySelector('.lightbox-body');
      const stage = body.querySelector('.lightbox-stage');
      const img = stage.querySelector('img');
      const resetBtn = lb.querySelector('[data-z="reset"]');
      let scale = 1, tx = 0, ty = 0;
      const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
      const apply = () => {
        scale = clamp(scale, 1, 4.5);
        if (scale <= 1.01) { scale = 1; tx = 0; ty = 0; }
        else {
          const maxX = (img.clientWidth * (scale - 1)) / 2 + 40;
          const maxY = (img.clientHeight * (scale - 1)) / 2 + 40;
          tx = clamp(tx, -maxX, maxX);
          ty = clamp(ty, -maxY, maxY);
        }
        stage.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
        stage.style.setProperty('--pin-scale', String(clamp(1 / Math.pow(scale, 0.55), 0.45, 1)));
        body.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
        if (resetBtn) resetBtn.textContent = `${Math.round(scale * 100)}%`;
      };
      const reset = () => { scale = 1; tx = 0; ty = 0; apply(); };
      const close = () => { lb.hidden = true; document.documentElement.style.overflow = ''; reset(); };
      lb._resetZoom = reset;

      lb.addEventListener('click', e => { if (e.target === lb) close(); });
      lb.querySelector('.lightbox-close').onclick = close;
      lb.querySelector('[data-z="in"]').onclick = () => { scale += 0.5; apply(); };
      lb.querySelector('[data-z="out"]').onclick = () => { scale -= 0.5; apply(); };
      resetBtn.onclick = reset;
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) close(); });

      // 電腦滾輪縮放與滑鼠拖曳
      body.addEventListener('wheel', e => {
        e.preventDefault();
        scale += e.deltaY < 0 ? 0.25 : -0.25;
        apply();
      }, { passive: false });
      let dragging = false, sx = 0, sy = 0;
      body.addEventListener('mousedown', e => {
        if (scale <= 1) return;
        dragging = true; sx = e.clientX - tx; sy = e.clientY - ty;
        body.style.cursor = 'grabbing';
      });
      window.addEventListener('mousemove', e => {
        if (!dragging) return;
        tx = e.clientX - sx; ty = e.clientY - sy; apply();
      });
      window.addEventListener('mouseup', () => { if (dragging) { dragging = false; apply(); } });
      body.addEventListener('dblclick', () => { scale = scale > 1.2 ? 1 : 2.5; apply(); });

      // 手機雙指縮放與單指拖曳（攔截瀏覽器預設縮放，整個網站不會跟著放大）
      let pinchDist = 0, pinchScale = 1, tDrag = false, tsx = 0, tsy = 0, lastTap = 0;
      const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      body.addEventListener('touchstart', e => {
        if (e.touches.length === 2) {
          e.preventDefault();
          tDrag = false;
          pinchDist = dist(e.touches) || 1;
          pinchScale = scale;
        } else if (e.touches.length === 1) {
          const now = Date.now();
          if (now - lastTap < 280) {
            e.preventDefault();
            scale = scale > 1.2 ? 1 : 2.5;
            apply();
            lastTap = 0;
            return;
          }
          lastTap = now;
          if (scale > 1) {
            e.preventDefault();
            tDrag = true;
            tsx = e.touches[0].clientX - tx;
            tsy = e.touches[0].clientY - ty;
          }
        }
      }, { passive: false });
      body.addEventListener('touchmove', e => {
        if (e.touches.length === 2) {
          e.preventDefault();
          scale = pinchScale * (dist(e.touches) / pinchDist);
          apply();
        } else if (e.touches.length === 1 && tDrag && scale > 1) {
          e.preventDefault();
          tx = e.touches[0].clientX - tsx;
          ty = e.touches[0].clientY - tsy;
          apply();
        }
      }, { passive: false });
      body.addEventListener('touchend', e => {
        if (e.touches.length < 2) pinchDist = 0;
        if (e.touches.length === 0) tDrag = false;
      });
      document.body.appendChild(lb);
    }
    lb.querySelector('.lightbox-title').textContent = caption || '圖片檢視';
    lb.querySelector('.lightbox-open').href = url;
    const img = lb.querySelector('.lightbox-stage img');
    const lbPins = lb.querySelector('.lightbox-stage .lightbox-pins');
    img.src = url;
    img.alt = caption || '圖片';
    if (lbPins) {
      const list = Array.isArray(pins) ? pins : (pins && typeof pins.x === 'number' ? [pins] : []);
      lbPins.innerHTML = (route ? renderRouteOverlay(route) : '') + list.map(renderPinHtml).join('');
    }
    if (lb._resetZoom) lb._resetZoom();
    document.documentElement.style.overflow = 'hidden';
    lb.hidden = false;
  }
  function renderPinHtml(pin) {
    if (!pin || typeof pin.x !== 'number' || typeof pin.y !== 'number') return '';
    const cls = pin.kind === 'start' ? 'map-pin map-pin-start' : 'map-pin';
    return `<span class="${cls}" style="left:${pin.x}%;top:${pin.y}%" aria-label="${esc(pin.label || '目標位置')}"><span class="map-pin-ring"></span><span class="map-pin-dot"></span><span class="map-pin-label">${esc(pin.label || '目標位置')}</span></span>`;
  }
  function renderRouteOverlay(route, compact = false) {
    if (!route || !Array.isArray(route.points) || route.points.length < 2) return '';
    const pts = route.points.map(p => `${p.x},${p.y}`).join(' ');
    const first = route.points[0];
    const last = route.points[route.points.length - 1];
    const mid = 'rta-' + Math.random().toString(36).slice(2, 7);
    const svg = `<svg class="route-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><marker id="${mid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0284c7"/></marker></defs>
      <polyline class="route-glow" points="${pts}" vector-effect="non-scaling-stroke"/>
      <polyline class="route-line" points="${pts}" vector-effect="non-scaling-stroke" marker-mid="url(#${mid})" marker-end="url(#${mid})"/>
    </svg>`;
    if (compact) {
      return svg
        + `<span class="route-dot is-start" style="left:${first.x}%;top:${first.y}%"></span>`
        + `<span class="route-dot is-end" style="left:${last.x}%;top:${last.y}%"></span>`;
    }
    return svg
      + renderPinHtml({ x: first.x, y: first.y, label: route.startLabel || '起點', kind: 'start' })
      + renderPinHtml({ x: last.x, y: last.y, label: route.endLabel || '目標', kind: 'end' });
  }
  // 給人看的直覺 3 步驟導航卡（取代堆疊多張重複卡片：一個大圖畫布＋步驟切換＋圖例＋Google Maps 一鍵導航＋可展開 2.5D）
  function renderNavGuide(guide, stack) {
    if (!guide || !Array.isArray(guide.steps) || !guide.steps.length) return '';
    const def = Math.max(0, Math.min(guide.steps.length - 1, Number(guide.defaultStep ?? guide.steps.length - 1)));
    const embedUrl = guide.gmap?.query
      ? `https://maps.google.com/maps?q=${encodeURIComponent(guide.gmap.query)}&t=&z=17&ie=UTF8&iwloc=&output=embed`
      : '';
    const gates = Array.isArray(guide.entrances) && guide.entrances.length >= 2 ? guide.entrances : null;
    return `<div class="nav-guide-card" data-step="${def}"${gates ? ` data-entrances="${esc(JSON.stringify(gates))}"` : ''}>
      <div class="nav-guide-head">
        <div class="nav-guide-title">
          <b>${ICON('map')}${esc(guide.title || '教室導航')}</b>
          <span>${esc(guide.subtitle || '')}${guide.exact ? '・真實走廊路線' : ''}</span>
        </div>
        ${stack ? `<button type="button" class="nav-toggle-3d" title="查看整棟 2.5D 立體樓層">2.5D 立體</button>` : ''}
      </div>
      <div class="nav-steps" role="tablist">${guide.steps.map((s, i) =>
        `<button type="button" class="nav-step-btn${i === def ? ' on' : ''}" data-i="${i}">${esc(s.tag)}</button>`).join('')}
      </div>
      ${gates ? `<div class="nav-gates" role="group" aria-label="選擇教學樓入口"><span class="nav-gates-lbl">入口：</span>${gates.map((g, i) =>
        `<button type="button" class="nav-gate-btn${i === 0 ? ' on' : ''}" data-g="${i}">${esc(g.label)}</button>`).join('')}</div>` : ''}
      <div class="nav-panels">${guide.steps.map((s, i) => {
        const pins = s.pin ? [s.pin] : [];
        const hasRoute = s.route && Array.isArray(s.route.points) && s.route.points.length >= 2;
        return `<div class="nav-panel${i === def ? ' on' : ''}" data-i="${i}">
          <div class="nav-canvas" data-url="${esc(s.url)}" data-cap="${esc(s.source || s.title)}"${pins.length ? ` data-pins="${esc(JSON.stringify(pins))}"` : ''}${hasRoute ? ` data-route="${esc(JSON.stringify(s.route))}"` : ''}>
            <div class="pin-stage">
              <img src="${esc(s.url)}" alt="${esc(s.source || s.title)}" loading="lazy" decoding="async">
              ${hasRoute ? renderRouteOverlay(s.route) : ''}${pins.map(renderPinHtml).join('')}
            </div>
          </div>
          ${hasRoute ? `<div class="nav-legend"><span><i class="lg-dot is-s"></i>綠點：起點</span><span><i class="lg-line"></i>箭頭線：最短路線</span><span><i class="lg-dot is-e"></i>紅點：目的地</span></div>` : ''}
          <div class="nav-tip"><b>${esc(s.title)}</b><span>${esc(s.tip)}</span></div>
        </div>`;
      }).join('')}</div>
      <div class="nav-actions">
        ${guide.gmap?.navUrl ? `<a class="gmap-btn primary" href="${esc(guide.gmap.navUrl)}" target="_blank" rel="noopener noreferrer">${ICON('arrow-right')}Google Maps 步行導航 ${ICON('external', 'trail')}</a>` : ''}
        <button type="button" class="gmap-btn nav-zoom-btn">${ICON('search')}放大看門牌</button>
        ${embedUrl ? `<button type="button" class="gmap-btn nav-gmap-toggle" data-src="${esc(embedUrl)}">${ICON('map')}實景地圖</button>` : ''}
      </div>
      <div class="nav-gmap-wrap" hidden></div>
      ${stack ? `<div class="nav-3d-wrap" hidden>${renderFloorStack(stack)}</div>` : ''}
    </div>`;
  }
  function bindNavGuide(root) {
    root.querySelectorAll('.nav-guide-card').forEach(card => {
      const btns = [...card.querySelectorAll('.nav-step-btn')];
      const panels = [...card.querySelectorAll('.nav-panel')];
      let cur = Number(card.dataset.step || 0);
      const show = (idx) => {
        cur = idx;
        card.dataset.step = String(idx);
        btns.forEach((b, i) => b.classList.toggle('on', i === idx));
        panels.forEach((p, i) => p.classList.toggle('on', i === idx));
      };
      btns.forEach((b, i) => b.onclick = () => { haptic(8); show(i); });
      // 多出入口即時切換：點選南門／北門／西門／東門，立即重畫 1F 與目標樓層的 Dijkstra 最短路徑
      if (card.dataset.entrances) {
        let gates = [];
        try { gates = JSON.parse(card.dataset.entrances); } catch {}
        const gateBtns = [...card.querySelectorAll('.nav-gate-btn')];
        const updatePanelRoute = (panel, route, tipText) => {
          if (!panel || !route) return;
          const cv = panel.querySelector('.nav-canvas');
          const stage = panel.querySelector('.pin-stage');
          const img = stage?.querySelector('img');
          if (cv) cv.dataset.route = JSON.stringify(route);
          if (stage && img) {
            [...stage.children].forEach(ch => { if (ch !== img) ch.remove(); });
            stage.insertAdjacentHTML('beforeend', renderRouteOverlay(route));
          }
          const tipSpan = panel.querySelector('.nav-tip span');
          if (tipSpan && tipText) tipSpan.textContent = tipText;
        };
        gateBtns.forEach((gb, gi) => gb.onclick = () => {
          const opt = gates[gi];
          if (!opt) return;
          haptic(8);
          gateBtns.forEach((x, xi) => x.classList.toggle('on', xi === gi));
          if (opt.entryRoute && panels.length >= 3) {
            updatePanelRoute(panels[1], opt.entryRoute, opt.entryTip);
            updatePanelRoute(panels[2], opt.targetRoute, opt.targetTip);
          } else {
            updatePanelRoute(panels[panels.length - 1], opt.targetRoute, opt.targetTip);
          }
          toast(`已切換為「${opt.label}」最短路線`);
        });
      }
      const openCur = () => {
        const cv = panels[cur]?.querySelector('.nav-canvas');
        if (!cv) return;
        let pins = [], route = null;
        if (cv.dataset.pins) { try { pins = JSON.parse(cv.dataset.pins); } catch {} }
        if (cv.dataset.route) { try { route = JSON.parse(cv.dataset.route); } catch {} }
        openLightbox(cv.dataset.url, cv.dataset.cap, pins, route);
      };
      card.querySelectorAll('.nav-canvas').forEach(cv => { cv.onclick = openCur; });
      const zBtn = card.querySelector('.nav-zoom-btn');
      if (zBtn) zBtn.onclick = openCur;
      const gBtn = card.querySelector('.nav-gmap-toggle');
      const gWrap = card.querySelector('.nav-gmap-wrap');
      if (gBtn && gWrap) {
        gBtn.onclick = () => {
          haptic(8);
          const opening = gWrap.hidden;
          if (opening && !gWrap.innerHTML) {
            gWrap.innerHTML = `<iframe class="gmap-frame" src="${esc(gBtn.dataset.src)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen title="Google Maps"></iframe>`;
          }
          gWrap.hidden = !opening;
          gBtn.classList.toggle('on', opening);
        };
      }
      const d3Btn = card.querySelector('.nav-toggle-3d');
      const d3Wrap = card.querySelector('.nav-3d-wrap');
      if (d3Btn && d3Wrap) {
        d3Btn.onclick = () => {
          haptic(8);
          const opening = d3Wrap.hidden;
          d3Wrap.hidden = !opening;
          d3Btn.textContent = opening ? '收起 2.5D' : '2.5D 立體';
        };
      }
    });
  }
  function renderImages(images) {
    if (!Array.isArray(images) || !images.length) return '';
    return `<div class="ans-images">${images.map(it => {
      const pins = Array.isArray(it.pins) && it.pins.length ? it.pins : (it.pin && typeof it.pin.x === 'number' && typeof it.pin.y === 'number' ? [it.pin] : []);
      const hasRoute = it.route && Array.isArray(it.route.points) && it.route.points.length >= 2;
      const pinAttr = pins.length ? ` data-pins="${esc(JSON.stringify(pins))}"` : '';
      const routeAttr = hasRoute ? ` data-route="${esc(JSON.stringify(it.route))}"` : '';
      return `<figure class="ans-img-card" data-url="${esc(it.url)}" data-cap="${esc(it.source || '平面圖')}"${pinAttr}${routeAttr}>
        <div class="ans-img-wrap"><div class="pin-stage"><img src="${esc(it.url)}" alt="${esc(it.source || '平面圖')}" loading="lazy" decoding="async">${hasRoute ? renderRouteOverlay(it.route) : ''}${pins.map(renderPinHtml).join('')}</div></div>
        <figcaption><span>${ICON('map')}${esc(it.source || '平面圖')}${hasRoute ? '<em class="route-pill">已畫路徑</em>' : ''}</span><span class="zoom-hint">${ICON('search')}點擊放大</span></figcaption>
      </figure>`;
    }).join('')}</div>`;
  }
  function renderGmapCard(gmap) {
    if (!gmap || !gmap.query || !gmap.navUrl) return '';
    const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(gmap.query)}&t=&z=17&ie=UTF8&iwloc=&output=embed`;
    return `<div class="gmap-card">
      <div class="gmap-head"><span>${ICON('map')}Google Maps 實景地圖（${esc(gmap.label || gmap.query)}）</span></div>
      <iframe class="gmap-frame" src="${esc(embedUrl)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen title="${esc(gmap.label || 'Google Maps')}"></iframe>
      <div class="gmap-actions">
        <a class="gmap-btn primary" href="${esc(gmap.navUrl)}" target="_blank" rel="noopener noreferrer">${ICON('arrow-right')}開啟 Google Maps 步行導航 ${ICON('external', 'trail')}</a>
        ${gmap.gpsUrl ? `<a class="gmap-btn" href="${esc(gmap.gpsUrl)}" target="_blank" rel="noopener noreferrer">${ICON('target')}從目前位置導航 ${ICON('external', 'trail')}</a>` : ''}
      </div>
    </div>`;
  }
  function renderFloorStack(stack) {
    if (!stack || !Array.isArray(stack.floors) || stack.floors.length < 2) return '';
    const act = Math.max(0, Math.min(stack.floors.length - 1, Number(stack.activeIdx || 0)));
    const entry = Math.max(0, Math.min(stack.floors.length - 1, Number(stack.entryIdx ?? 0)));
    const showPath = act !== entry || !!stack.targetRoom;
    const entryFl = stack.floors[entry]?.floor || '1F';
    const actFl = stack.floors[act]?.floor || '';
    const stageH = Math.min(340, 195 + stack.floors.length * 28);
    return `<div class="fstack-card" data-act="${act}" data-entry="${entry}">
      <div class="fstack-head">
        <span>${ICON('map')}${esc(stack.building)}・2.5D 立體樓層</span>
        <button type="button" class="fstack-mode" title="切換 2.5D 立體／2D 平面視角">2D 展開</button>
      </div>
      ${showPath ? `<div class="fstack-path">
        <span class="fstack-path-lbl">${ICON('arrow-right')}室內最短動線：</span>
        <button type="button" class="fstack-step is-entry" data-jump="${entry}">${esc(entryFl)} 入口</button>
        <span class="fstack-arrow">→ 樓梯／電梯 →</span>
        <button type="button" class="fstack-step is-target" data-jump="${act}">${esc(actFl)}${stack.targetRoom ? ' ' + esc(stack.targetRoom) : ' 目標'}</button>
      </div>` : ''}
      <div class="fstack-tabs" role="tablist">${stack.floors.map((f, i) =>
        `<button type="button" class="fstack-tab${i === act ? ' on' : ''}" data-i="${i}">${esc(f.floor)}${i === entry && act !== entry ? ' 入口' : ''}</button>`).join('')}
      </div>
      <div class="fstack-stage" style="height:${stageH}px">
        <div class="fstack-tower" style="--cnt:${stack.floors.length}">
          ${stack.floors.map((f, i) => `
            <button type="button" class="fstack-plate${i === act ? ' is-active' : ''}${i > act ? ' is-above' : ''}${i === entry && act !== entry ? ' is-entry' : ''}" data-i="${i}" data-url="${esc(f.url)}" data-cap="${esc(f.source)}"${f.route ? ` data-route="${esc(JSON.stringify(f.route))}"` : ''} style="--i:${i}" title="${esc(f.source)}">
              <img src="${esc(f.url)}" alt="${esc(f.source)}" loading="lazy" decoding="async">
              ${f.route ? renderRouteOverlay(f.route, true) : ''}
              <span class="fstack-badge">${esc(f.floor)}${i === entry && act !== entry ? ' 入口' : i === act && showPath ? ' 目標' : ''}</span>
            </button>`).join('')}
        </div>
      </div>
      <div class="fstack-foot">
        <span class="fstack-cur">${esc(stack.floors[act].source)}</span>
        <button type="button" class="fstack-zoom">${ICON('search')}放大看門牌</button>
      </div>
    </div>`;
  }
  function bindFloorStack(root) {
    root.querySelectorAll('.fstack-card').forEach(card => {
      const tabs = [...card.querySelectorAll('.fstack-tab')];
      const plates = [...card.querySelectorAll('.fstack-plate')];
      const curEl = card.querySelector('.fstack-cur');
      const zoomBtn = card.querySelector('.fstack-zoom');
      const modeBtn = card.querySelector('.fstack-mode');
      let act = Number(card.dataset.act || 0);
      const select = (idx) => {
        act = idx;
        card.dataset.act = String(idx);
        tabs.forEach((t, i) => t.classList.toggle('on', i === idx));
        plates.forEach((p, i) => {
          p.classList.toggle('is-active', i === idx);
          p.classList.toggle('is-above', i > idx);
        });
        if (curEl && plates[idx]) curEl.textContent = plates[idx].dataset.cap || '';
      };
      tabs.forEach((t, i) => t.onclick = () => { haptic(8); select(i); });
      card.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => {
        haptic(8);
        select(Number(b.dataset.jump || 0));
      });
      plates.forEach((p, i) => p.onclick = () => {
        haptic(8);
        if (i === act || card.classList.contains('is-flat')) {
          let rt = null;
          if (p.dataset.route) { try { rt = JSON.parse(p.dataset.route); } catch {} }
          openLightbox(p.dataset.url, p.dataset.cap, [], rt);
        } else {
          select(i);
        }
      });
      if (zoomBtn) zoomBtn.onclick = () => {
        const p = plates[act];
        if (!p) return;
        let rt = null;
        if (p.dataset.route) { try { rt = JSON.parse(p.dataset.route); } catch {} }
        openLightbox(p.dataset.url, p.dataset.cap, [], rt);
      };
      if (modeBtn) modeBtn.onclick = () => {
        haptic(8);
        const flat = card.classList.toggle('is-flat');
        modeBtn.textContent = flat ? '2.5D 立體' : '2D 展開';
      };
    });
  }
  function bindImageCards(root) {
    root.querySelectorAll('.ans-img-card').forEach(card => {
      card.onclick = () => {
        let pins = [], route = null;
        if (card.dataset.pins) { try { pins = JSON.parse(card.dataset.pins); } catch {} }
        if (card.dataset.route) { try { route = JSON.parse(card.dataset.route); } catch {} }
        openLightbox(card.dataset.url, card.dataset.cap, pins, route);
      };
    });
  }
  function bindVoice(btn, input, onSubmit) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      btn.title = '此瀏覽器不支援語音輸入（建議使用 Chrome / Edge）';
      btn.onclick = () => alert('此瀏覽器目前不支援語音辨識，建議使用 Chrome 或 Edge 瀏覽器體驗語音提問！');
      return;
    }
    let rec = null, listening = false;
    const origPlaceholder = input.placeholder;
    const stopUI = () => {
      listening = false;
      btn.classList.remove('listening');
      btn.innerHTML = ICON('mic');
      input.placeholder = origPlaceholder;
    };
    btn.onclick = () => {
      if (listening && rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = 'zh-TW';
      rec.interimResults = true;
      rec.continuous = false;
      let finalText = '';
      rec.onstart = () => {
        listening = true;
        btn.classList.add('listening');
        btn.innerHTML = ICON('stop');
        input.placeholder = '請開始說話，說完會自動送出…';
      };
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) finalText += t;
          else interim += t;
        }
        input.value = (finalText + interim).trim();
        input.style.height = 'auto';
        input.style.height = input.scrollHeight + 'px';
      };
      rec.onerror = e => {
        stopUI();
        if (e.error === 'not-allowed') alert('請允許瀏覽器使用麥克風權限，才能使用語音提問喔！');
      };
      rec.onend = () => {
        const text = (finalText || input.value).trim();
        stopUI();
        if (text && onSubmit) onSubmit(text);
      };
      try { rec.start(); } catch { stopUI(); }
    };
  }
  function suggestFollowups(question, sources = [], isStaff = false) {
    const ctx = `${question || ''} ${(sources || []).join(' ')}`;
    let pool;
    if (isStaff) {
      if (/平面圖|地圖|大樓|樓層/.test(ctx)) {
        pool = ['東華校園導覽平面圖', '行政大樓總務處平面圖', '人社一館平面圖'];
      } else if (/報到|補件|逾期|畢業證書/.test(ctx)) {
        pool = ['延誤繳費的處理流程？', '新生最常打電話問什麼？', '學生忘記單一簽入密碼怎麼處理？'];
      } else {
        pool = ['學生錯過報到資料上傳期限怎麼處理？', '新生最常打電話問什麼？', '延誤繳費的處理流程？'];
      }
    } else if (/平面圖|地圖|配置圖|管院|管理學院|理工|人社|圖書館|資訊中心|行政大樓/.test(ctx)) {
      pool = ['東華校園導覽平面圖', '管理學院平面圖', '人社一館平面圖', '理工二館三樓平面圖', '圖書館三樓平面圖'];
    } else if (/學雜費|繳費|學貸|貸款|減免|獎學金|補助/.test(ctx)) {
      pool = ['就學貸款怎麼申請？', '學雜費減免與獎學金資格？', '學雜費可以怎麼繳？', '新生宿舍怎麼申請與進住？'];
    } else if (/宿舍|住宿|體檢|健檢|兵役|交通|志學/.test(ctx)) {
      pool = ['新生體檢要注意什麼？', '怎麼從志學火車站到東華？', '東華校園導覽平面圖', '學雜費可以怎麼繳？'];
    } else {
      pool = ['新生報到要準備什麼？', '忘記上傳畢業證書怎麼辦？', '學雜費可以怎麼繳？', '東華校園導覽平面圖'];
    }
    const norm = s => String(s || '').replace(/[\s？?。！!]/g, '');
    const qNorm = norm(question);
    return pool.filter(x => norm(x) !== qNorm).slice(0, 3);
  }
  function trackHeaderHeight() {
    const h = document.querySelector('header');
    if (!h || !window.ResizeObserver) return;
    new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', h.offsetHeight + 'px')).observe(h);
  }
  document.addEventListener('DOMContentLoaded', trackHeaderHeight);

  function initTheme(btn) {
    const apply = t => {
      document.documentElement.dataset.theme = t;
      if (btn) {
        btn.innerHTML = t === 'dark' ? ICON('sun') + '<span>淺色</span>' : ICON('moon') + '<span>夜色</span>';
        btn.title = t === 'dark' ? '切換為淺色（晨光）' : '切換為夜色（霓虹粉）';
      }
    };
    let saved = '';
    try { saved = localStorage.getItem('ndhu_theme') || ''; } catch {}
    // 預設夜色主題（粉橘霓虹）；使用者按過太陽圖示切成淺色才會記住淺色
    apply(saved === 'light' ? 'light' : 'dark');
    if (btn) {
      btn.onclick = () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('ndhu_theme', next); } catch {}
        apply(next);
      };
    }
  }
  // 字體大小切換（標準 16px / 大字 18px / 特大 20px），同步三頁並記在瀏覽器，方便老師與長輩閱讀
  const FONT_MODES = [['md', '標準'], ['lg', '大字'], ['xl', '特大']];
  function setFontSize(mode, silent = false) {
    const m = FONT_MODES.some(([k]) => k === mode) ? mode : 'md';
    document.documentElement.dataset.font = m;
    try { localStorage.setItem('ndhu_font', m); } catch {}
    const label = FONT_MODES.find(([k]) => k === m)?.[1] || '標準';
    document.querySelectorAll('[data-font-btn]').forEach(b => {
      const sp = b.querySelector('span');
      if (sp) sp.textContent = m === 'md' ? '字級' : label;
      b.title = `目前字體：${label}（點擊切換標準／大字／特大）`;
    });
    document.querySelectorAll('[data-font-opt]').forEach(b => b.classList.toggle('on', b.dataset.fontOpt === m));
    if (!silent) { haptic(8); toast(`字體已切換為「${label}」`); }
  }
  function initFontSize(btn) {
    let saved = 'md';
    try { saved = localStorage.getItem('ndhu_font') || 'md'; } catch {}
    if (btn) btn.setAttribute('data-font-btn', '1');
    setFontSize(saved, true);
    if (btn) {
      btn.onclick = () => {
        const cur = document.documentElement.dataset.font || 'md';
        const idx = FONT_MODES.findIndex(([k]) => k === cur);
        setFontSize(FONT_MODES[(idx + 1) % FONT_MODES.length][0]);
      };
    }
  }
  function openQrModal(url = 'https://411332055.github.io/ndhu-admission-ai/') {
    let m = document.getElementById('ndhu-qr-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ndhu-qr-modal';
      m.className = 'lightbox';
      const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(url)}`;
      m.innerHTML = `
        <div class="qr-card">
          <h3>${ICON('qr')}手機掃碼開啟 AI 助理</h3>
          <p>免安裝 App、免登入，掃描即可直接提問與查平面圖</p>
          <img src="${qrImg}" alt="學生端 QR Code">
          <div class="qr-url">${esc(url)}</div>
          <div class="qr-actions">
            <button type="button" class="primary" id="qrCopy" style="min-height:38px;padding:0 14px;font-size:.85rem">${ICON('copy')}複製網址</button>
            <button type="button" class="ghost" id="qrClose">關閉</button>
          </div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('#qrClose').onclick = () => { m.hidden = true; };
      m.querySelector('#qrCopy').onclick = async e => {
        try {
          await navigator.clipboard.writeText(url);
          e.target.innerHTML = ICON('check') + '已複製';
          setTimeout(() => e.target.innerHTML = ICON('copy') + '複製網址', 1500);
        } catch {}
      };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    m.hidden = false;
  }
  // 把技術性的錯誤（Failed to fetch、逾時、伺服器回傳網頁）換成看得懂的中文
  function friendlyError(e) {
    const m = String((e && e.message) || e || '');
    if (!navigator.onLine) return '目前沒有網路，連上網路後再按「再問一次」。';
    if (e && e.name === 'AbortError') return '等太久沒有回應，可能是網路不穩或系統忙碌，請再問一次。';
    if (e instanceof TypeError && /fetch|load failed|network/i.test(m)) return '連不上系統，可能是網路不穩，請再問一次。';
    if (e instanceof SyntaxError) return '系統回覆的格式有問題，請再問一次。';
    return m || '發生未知的錯誤，請再問一次。';
  }
  // 在回答泡泡裡顯示錯誤和「再問一次」按鈕
  function showError(bubble, e, retry) {
    bubble.innerHTML = `<div class="err-msg">${ICON('alert')}${esc(friendlyError(e))}</div>`
      + (retry ? '<button type="button" class="retry-btn">' + ICON('refresh') + '再問一次</button>' : '')
      + '<div class="err-help">急需協助可洽東華大學教務處綜合業務組 <a href="tel:038906143">03-8906143</a></div>';
    const b = bubble.querySelector('.retry-btn');
    if (b) b.onclick = retry;
  }
  // 等待回覆的計時器：超過 ms 都沒收到新資料就中斷，避免一直轉圈；也支援手動停止
  function idleAbort(ms = 60000) {
    const ctl = new AbortController();
    let t = setTimeout(() => ctl.abort(), ms);
    return {
      signal: ctl.signal,
      poke(next = 45000) { clearTimeout(t); t = setTimeout(() => ctl.abort(), next); },
      stop() { clearTimeout(t); },
      abort() { clearTimeout(t); ctl.abort(); },
    };
  }
  // iOS / Android 原生分享（可一鍵分享到 LINE），電腦端自動改為複製
  async function shareAnswer(question, answer, btn) {
    const url = 'https://411332055.github.io/ndhu-admission-ai/';
    const text = (question ? `Q：${question}\n\n` : '') + `${answer}\n\n— 東華大學入學行政 AI 助理`;
    if (navigator.share) {
      try {
        await navigator.share({ title: '東華大學入學行政 AI 助理', text, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      if (btn) {
        const old = btn.textContent;
        btn.innerHTML = ICON('check') + '已複製分享';
        setTimeout(() => { btn.textContent = old; }, 1600);
      }
    } catch {}
  }
  // 常用處室一鍵撥號卡片（iOS 抽屜風格，不耗 AI 額度）
  function openContactsModal() {
    let m = document.getElementById('ndhu-contacts-modal');
    if (!m) {
      const items = [
        ['教務處 綜合業務組', '招生管道、入學總窗口', '03-8906143'],
        ['教務處 註冊組', '新生報到、學籍、在學證明', '03-8906112'],
        ['教務處 課務組', '新生選課、學分抵免', '03-8906122'],
        ['總務處 出納組', '學雜費繳費單、寄發與收據', '03-8906366'],
        ['學務處 生活輔導組（學貸）', '就學貸款辦理與對保', '03-8906221'],
        ['學務處 生活輔導組（減免）', '學雜費減免、弱勢助學', '03-8906218'],
        ['學務處 衛生保健組', '新生健康檢查、緊急傷病', '03-8906253'],
        ['學務處 課外活動組', '新生入學活動、學生社團', '03-8906232'],
      ];
      m = document.createElement('div');
      m.id = 'ndhu-contacts-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('phone')}東華常用處室電話</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub">點擊號碼即可直接撥號（上班時間週一至週五 08:30–17:00）</p>
          <div class="sheet-list">${items.map(([name, desc, tel]) =>
            `<div class="sheet-row">
              <div class="sheet-info"><b>${esc(name)}</b><span>${esc(desc)}</span></div>
              <a class="tel-pill" href="tel:${tel.replace(/-/g, '')}">${ICON('phone')}${esc(tel)}</a>
            </div>`).join('')}</div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    m.hidden = false;
  }
  // 期限提醒（綜合業務組 12/1 訪談：期限前約 1 週提醒最剛好，2 週太早會忘；分開提醒，不要一次全部）
  // 日期依 115 學年度校務行事曆（https://sys.ndhu.edu.tw/AA/calendar/?yd=115）與 115 寒假轉學招生簡章
  const DEADLINES = [
    { start: '2026-12-05', end: '2026-12-20', title: '115-2 學雜費減免（就學優待）申請', q: '115-2 學雜費減免什麼時候申請？' },
    { start: '2026-12-08', end: '2026-12-22', title: '寒假轉學考網路報名（下午 4 點截止）', q: '115 學年度寒假轉學考什麼時候報名？' },
    { start: '2026-12-14', end: '2026-12-24', title: '115-2 網路選課初選（中午 12:30 截止）', q: '115-2 網路選課（初選）是什麼時候？' },
    { start: '2026-12-24', end: '2026-12-24', title: '本學期申請休學截止', q: '這學期休學最晚什麼時候要申請？' },
    { start: '2026-12-07', end: '2026-12-31', title: '115-2 轉系（所）申請', q: '115-2 轉系申請時間是什麼時候？' },
    { start: '2027-01-04', end: '2027-01-04', title: '寒假開始，第 1 學期宿舍關閉（中午 12:00）', q: '寒假宿舍什麼時候關閉？' },
    { start: '2027-01-19', end: '2027-02-02', title: '學期成績公告及複查', q: '學期成績什麼時候公告？可以複查嗎？' },
    { start: '2027-01-25', end: '2027-02-22', title: '115-2 下載繳費單（代碼 111332）、就學貸款申請', q: '115-2 第 2 學期繳費單什麼時候可以下載？註冊須知有哪些重點？' },
    { start: '2027-02-15', end: '2027-02-17', title: '第 2 學期入學新生網路選課', q: '第 2 學期入學新生網路選課是什麼時候？' },
    { start: '2027-02-22', end: '2027-02-22', title: '115-2 全校註冊日（繳費＋網路註冊更新、9:00 起印在學證明）', q: '115-2 註冊日是什麼時候？要完成哪些手續、何時可印在學證明？' },
    { start: '2027-02-01', end: '2027-02-28', title: '兵役緩徵、儘後召集網路申請', q: '兵役緩徵要怎麼申請？' },
    { start: '2027-02-22', end: '2027-03-02', title: '第 2 學期網路加退選（中午 12:30 截止）', q: '第 2 學期加退選是什麼時候？' },
    { start: '2027-03-03', end: '2027-03-19', title: '學士班申請提前畢業', q: '學士班怎麼申請提前畢業？' },
  ];
  function taipeiToday(now = new Date()) {
    return new Date(now.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
  }
  // 回傳 days 天內（含今天）會截止、還沒過期的項目，最快到期的排前面
  function upcomingDeadlines(now = new Date(), days = 7) {
    const today = Date.parse(taipeiToday(now));
    return DEADLINES
      .map(d => ({ ...d, left: Math.round((Date.parse(d.end) - today) / 864e5), startIn: Math.round((Date.parse(d.start) - today) / 864e5) }))
      .filter(d => d.left >= 0 && d.left <= days)
      .sort((a, b) => a.left - b.left);
  }
  // 單日截止（開始＝截止）一律顯示「剩 N 天」；有申請期間但還沒開始的才顯示「N 天後開始」
  function deadlineLabel(d) {
    if (d.left === 0) return '今天截止';
    if (d.start !== d.end && d.startIn > 0) return `${d.startIn} 天後開始`;
    return `剩 ${d.left} 天`;
  }
  function renderDeadlineBanner(el, onAsk, now = new Date()) {
    if (!el) return;
    const list = upcomingDeadlines(now);
    const today = taipeiToday(now);
    let dismissed = '';
    try { dismissed = localStorage.getItem('ndhu_deadline_dismiss') || ''; } catch {}
    if (!list.length || dismissed === today) { el.hidden = true; return; }
    el.innerHTML = `
      <div class="deadline-head"><b>${ICON('clock')}7 天內到期</b><button type="button" class="deadline-close" aria-label="今天不再顯示">${ICON('x')}</button></div>
      ${list.map(d => `<button type="button" class="deadline-row" data-q="${esc(d.q)}"><span class="deadline-left${d.left <= 2 ? ' urgent' : ''}">${deadlineLabel(d)}</span><span>${esc(d.title)}（${esc(d.end.slice(5).replace('-', '/'))}）</span><span class="sheet-arrow">›</span></button>`).join('')}
      <p class="deadline-foot">日期依東華 115 學年度校務行事曆，正式以學校公告為準</p>`;
    el.hidden = false;
    el.querySelector('.deadline-close').onclick = () => { try { localStorage.setItem('ndhu_deadline_dismiss', today); } catch {} el.hidden = true; };
    el.querySelectorAll('.deadline-row').forEach(b => b.onclick = () => onAsk && onAsk(b.dataset.q));
  }
  // 115 學年度新生重要日程快速總覽（點擊任一項直接問 AI 詳細規定）
  // 主題總覽：對應知識庫裡依主題整理的文件（tools/kb_handbook_115.md、tools/kb_topics_115.md）。
  // 首頁分類（WELCOME_CATS）用同樣的分組；新增主題文件時在這裡加一列。
  const TOPIC_GROUPS = [
    { id: 'reg', icon: 'checklist', name: '報到註冊', items: [
      ['新生必辦事項與期限總表', '新生入學有哪些必辦事項？各自什麼時候截止？'],
      ['學號、學校信箱與密碼', '學校 E-mail 帳號是什麼？預設密碼是什麼？'],
      ['網路報到與上傳畢業證書', '網路報到要上傳哪些資料？'],
      ['網路註冊系統（新生與舊生）', '網路註冊系統要完成哪些步驟？收不到手機驗證碼怎麼辦？'],
      ['研究所與暑轉新生報到', '研究所新生報到要繳交什麼資料？'],
      ['保留入學資格與休學', '新生不能來讀可以保留入學資格嗎？'],
      ['復學、休學與退費比例', '休學的話學雜費可以退多少？'],
      ['115-2 轉系（所）申請', '115-2 學期轉系什麼時候申請？要怎麼辦理？'],
      ['115 學年度上下學期行事曆', '115 學年度第 1 學期和第 2 學期什麼時候開學、選課、放寒暑假？'],
      ['註冊須知承辦窗口', '註冊組各學院的承辦人電話是多少？'],
    ] },
    { id: 'fee', icon: 'coin', name: '學費補助', items: [
      ['繳費單下載與繳費方式', '學雜費繳費單怎麼下載？可以用什麼方式繳？'],
      ['研究所繳費項目與延誤註冊', '研究所要繳哪些費用？沒在期限內註冊會怎樣？'],
      ['就學貸款', '就學貸款怎麼申請？要準備什麼？'],
      ['學雜費減免與助學資源', '哪些人可以申請學雜費減免？什麼時候申請？'],
    ] },
    { id: 'dorm', icon: 'home', name: '宿舍', items: [
      ['宿舍申請、費用與住宿 Q&A', '新生宿舍怎麼申請？一學期多少錢？'],
      ['宿舍系統操作與綁定室友', '宿舍申請系統怎麼操作？怎麼跟同學綁定室友？'],
      ['研究所與舊生宿舍', '研究所新生宿舍什麼時候申請？什麼時候入住？'],
      ['宿舍地址與包裹收件', '寄包裹到宿舍地址要怎麼寫？'],
    ] },
    { id: 'course', icon: 'book', name: '選課學業', items: [
      ['選課時間與規定', '新生選課什麼時候？停修跟退選差在哪？'],
      ['選課預排、限修篩選與加簽', '選課預排會自動選上嗎？13 種限修篩選模式是什麼？怎麼加簽？'],
      ['學分抵免', '學分抵免怎麼申請？'],
      ['畢業學分與課程架構', '畢業要修幾學分？校核心課程有哪些？'],
      ['企管系畢業學分與學程課規', '企管系學士班畢業要修幾學分？有哪些必修與專業選修學程？'],
      ['英語分級與跨域自主學習', '英文分級要怎麼填？跨域自主學習要幾小時？'],
      ['英語能力畢業門檻（多益／英檢）', '東華英文畢業門檻多益要幾分？沒考過怎麼辦？'],
      ['體適能畢業門檻與免測規定', '體適能檢定標準是什麼？有辦法免測或修課補救嗎？'],
      ['雙主修、輔系與服務學習', '雙主修和輔系怎麼申請、各要多修幾學分？服務學習要修幾門？'],
      ['成績、GPA 與學習資源', '成績怎麼查？GPA 怎麼算？'],
      ['研究所選課、抵免、兵役', '研究所新生選課時間是什麼時候？'],
    ] },
    { id: 'life', icon: 'map', name: '生活交通', items: [
      ['找教室與教學樓平面圖', '管D203 在哪裡？在幾樓？'],
      ['校園導覽平面圖', '東華校園導覽平面圖'],
      ['入學活動與暑期先修', '新生入學活動有哪些？什麼時候？'],
      ['公車、火車與校內 ATM', '怎麼從花蓮火車站或志學車站到東華？'],
      ['車輛識別證與停車規則', '機車進校園要怎麼申請識別證？'],
      ['圖書館借書與討論室預約', '圖書館可以借幾本書、開到幾點？討論室怎麼預約？'],
      ['周邊美食與生活圈', '東華附近哪裡可以吃飯？'],
    ] },
    { id: 'rights', icon: 'shield', name: '權益電話', items: [
      ['兵役緩徵與儘後召集', '新生兵役緩徵要怎麼申請？'],
      ['健康檢查、團保、學生會費', '新生健康檢查要注意什麼？團保一定要繳嗎？'],
      ['學生權益與支持管道', '遇到霸凌或詐騙可以找誰？家長可以查成績嗎？'],
      ['學生請假規則與曠課規定', '學生請假怎麼請？心理調適假和生理假要證明嗎？曠課會怎樣？'],
      ['新生常用聯絡電話', '新生辦事常用的單位電話有哪些？'],
      ['學務處各組分機與 24H 校安專線', '學務處各組分機電話和承辦業務有哪些？'],
      ['各學院與學系電話', '我的系辦電話是多少？'],
    ] },
  ];
  function topicCount() { return TOPIC_GROUPS.reduce((n, g) => n + g.items.length, 0); }

  function openTopicsModal(onAsk) {
    let m = document.getElementById('ndhu-topics-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ndhu-topics-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('book')}新生主題總覽</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub">依《115 新生入學手冊》與註冊須知整理成 ${topicCount()} 個主題，點一下就幫你問 AI</p>
          <div class="topic-search-wrap">${ICON('search')}<input type="search" id="topicSearchInput" class="topic-search" placeholder="輸入關鍵字篩選（如：請假、宿舍、車證、企管）" aria-label="搜尋主題"></div>
          <div id="topicGroupsBody">${TOPIC_GROUPS.map(g => `
            <div class="topic-sec" data-g="${esc(g.id)}">
              <p class="sheet-sub topic-group">${ICON(g.icon)}<b>${esc(g.name)}</b></p>
              <div class="sheet-list">${g.items.map(([t, q]) =>
                `<button type="button" class="sheet-row sheet-btn" data-q="${esc(q)}" data-kw="${esc((g.name + ' ' + t + ' ' + q).toLowerCase())}">
                  <span class="sheet-info"><b>${esc(t)}</b><span>${esc(q)}</span></span>
                  <span class="sheet-arrow">›</span>
                </button>`).join('')}</div>
            </div>`).join('')}
            <p class="sheet-sub" id="topicEmptyHint" hidden style="text-align:center;padding:18px 0">找不到符合的主題，可以直接回首頁輸入問題問 AI</p>
          </div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      m.querySelectorAll('.sheet-btn').forEach(b => b.onclick = () => {
        m.hidden = true;
        if (onAsk) onAsk(b.dataset.q);
      });
      const inp = m.querySelector('#topicSearchInput');
      if (inp) inp.oninput = () => {
        const kw = inp.value.trim().toLowerCase();
        let vis = 0;
        m.querySelectorAll('.topic-sec').forEach(sec => {
          let secVis = 0;
          sec.querySelectorAll('.sheet-btn').forEach(btn => {
            const ok = !kw || (btn.dataset.kw || '').includes(kw);
            btn.hidden = !ok;
            if (ok) { secVis++; vis++; }
          });
          sec.hidden = secVis === 0;
        });
        const hint = m.querySelector('#topicEmptyHint');
        if (hint) hint.hidden = vis > 0;
      };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    m.hidden = false;
  }

  function openToolsModal(actions = {}) {
    let m = document.getElementById('ndhu-tools-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ndhu-tools-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('sliders')}新生工具與更多功能</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub">已為你分類收納常用工具，點一下就能打開</p>
          <p class="sheet-sub topic-group">${ICON('checklist')}<b>新生實用工具</b></p>
          <div class="sheet-list">
            <button type="button" class="sheet-row sheet-btn" data-act="classroom">
              <span class="sheet-info"><b>${ICON('map')}找教室與教學樓平面圖</b><span>輸入課表教室代碼（如 管D203、理二305）查大樓與樓層</span></span>
              <span class="sheet-arrow">›</span>
            </button>
            <button type="button" class="sheet-row sheet-btn" data-act="bulletins">
              <span class="sheet-info"><b>${ICON('bell')}最新校網公告</b><span>每日自動同步教務處、新生專區、生輔組與招生網</span></span>
              <span class="sheet-arrow">›</span>
            </button>
            <button type="button" class="sheet-row sheet-btn" data-act="checklist">
              <span class="sheet-info"><b>${ICON('checklist')}115 新生入學檢核表</b><span>勾選追蹤報到、繳費、宿舍與健檢進度</span></span>
              <span class="sheet-arrow">›</span>
            </button>
            <button type="button" class="sheet-row sheet-btn" data-act="schedule">
              <span class="sheet-info"><b>${ICON('calendar')}115 學年度重要日程</b><span>近期截止期限與上下學期關鍵日期</span></span>
              <span class="sheet-arrow">›</span>
            </button>
            <button type="button" class="sheet-row sheet-btn" data-act="contacts">
              <span class="sheet-info"><b>${ICON('phone')}常用處室一鍵撥號</b><span>註冊組、課務組、生輔組、出納組與衛保組</span></span>
              <span class="sheet-arrow">›</span>
            </button>
            <button type="button" class="sheet-row sheet-btn" data-act="topics">
              <span class="sheet-info"><b>${ICON('book')}瀏覽全部 ${topicCount()} 個主題</b><span>依 6 大主題快速點選發問</span></span>
              <span class="sheet-arrow">›</span>
            </button>
          </div>
          <p class="sheet-sub topic-group">${ICON('sliders')}<b>閱讀字體大小</b></p>
          <div class="font-seg" role="group" aria-label="字體大小切換">
            <button type="button" data-font-opt="md">標準</button>
            <button type="button" data-font-opt="lg">大字</button>
            <button type="button" data-font-opt="xl">特大</button>
          </div>
          <p class="sheet-sub topic-group">${ICON('person')}<b>分享與切換</b></p>
          <div class="sheet-list">
            <button type="button" class="sheet-row sheet-btn" data-act="qr">
              <span class="sheet-info"><b>${ICON('qr')}手機掃碼 QR Code</b><span>分享學生端網址給同學或家長</span></span>
              <span class="sheet-arrow">›</span>
            </button>
            <a class="sheet-row sheet-btn" href="staff.html" style="text-decoration:none;color:inherit">
              <span class="sheet-info"><b>${ICON('person')}前往行政人員端</b><span>教務處內部知識查詢、Top 10 與經驗筆記</span></span>
              <span class="sheet-arrow">›</span>
            </a>
          </div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      m.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
        m.hidden = true;
        actions[b.dataset.act]?.();
      });
      m.querySelectorAll('[data-font-opt]').forEach(b => b.onclick = () => setFontSize(b.dataset.fontOpt));
      setFontSize(document.documentElement.dataset.font || 'md', true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    m.hidden = false;
  }

  function openClassroomModal(onAsk) {
    let m = document.getElementById('ndhu-classroom-modal');
    if (!m) {
      const buildings = [
        ['國立東華大學全校校園導覽地圖', '找各學院大樓、宿舍、志學門相對位置', '東華校園導覽平面圖', '國立東華大學'],
        ['管理學院大樓（管A / 管B / 管C / 管D）', '管院各樓層教室、研討室與系辦', '管理學院平面圖', '國立東華大學 管理學院'],
        ['人社一館（文館・文A / 文B / 文C）', '人文社會科學學院一館教室配置', '人社一館平面圖', '國立東華大學 人社一館'],
        ['人社二館（共同教學大樓・共A / 共B）', '共同科目、通識與大講堂教室', '人社二館平面圖', '國立東華大學 人社二館'],
        ['人社三館（人三）', '人社三館教室與演講廳', '人社三館平面圖', '國立東華大學 人社三館'],
        ['理工一館（理一・1～4 樓）', '理工一館各樓層教室與實驗室', '理工一館平面圖', '國立東華大學 理工一館'],
        ['理工二館（理二・1～4 樓）', '理工二館各樓層教室與大講堂', '理工二館平面圖', '國立東華大學 理工二館'],
        ['理工三館（理三・1～4 樓）', '理工三館各樓層教室與實驗室', '理工三館平面圖', '國立東華大學 理工三館'],
        ['圖資大樓（A棟圖書館／B棟資訊中心）', '圖書館 1～6 樓與電腦教室 1～3 樓', '圖書館平面圖', '國立東華大學 圖書館'],
        ['行政大樓（教務處／總務處／學務處）', '辦理註冊、繳費、減免與各處室位置', '行政大樓平面圖', '國立東華大學 行政大樓'],
        ['花師教育學院（師範・教A / 教B / 教C / 教D）', '全校地圖紅點定位＋Google Maps 步行導航', '花師教育學院在哪裡？', '國立東華大學 花師教育學院'],
        ['原住民民族學院（民院・民A / 民B）', '全校地圖紅點定位＋Google Maps 步行導航', '原住民民族學院在哪裡？', '國立東華大學 原住民民族學院'],
        ['環境暨海洋學院（環院）', '全校地圖紅點定位＋Google Maps 步行導航', '環境暨海洋學院在哪裡？', '國立東華大學 環境暨海洋學院'],
        ['藝術學院（藝院）', '全校地圖紅點定位＋Google Maps 步行導航', '藝術學院在哪裡？', '國立東華大學 藝術學院'],
      ];
      const starts = ['迎曦莊', '沁月莊', '行雲莊', '向晴莊', '涵星莊', '仰山莊', '擷雲莊', '志學門', '東華大門', '多容館', '湖畔餐廳', '學活園區', '集賢館', '管理學院', '理工二館', '人社一館', '人社二館', '圖書館'];
      const ends = ['理工二館', '管理學院', '理工一館', '理工三館', '人社一館', '人社二館', '人社三館', '圖書館', '資訊中心', '行政大樓', '花師教育學院', '原住民民族學院', '環境暨海洋學院', '藝術學院', '湖畔餐廳', '多容館', '志學門', '迎曦莊'];
      m = document.createElement('div');
      m.id = 'ndhu-classroom-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('map')}找教室與 Google Maps 導航</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub">輸入課表上的教室代碼（前字＝大樓、首碼＝樓層，如 <b>管D203</b>＝管院 D 區 2 樓）</p>
          <form id="roomSearchForm" style="display:flex;gap:8px;margin-bottom:12px">
            <div class="topic-search-wrap" style="flex:1;margin:0">${ICON('search')}<input type="text" id="roomCodeInput" class="topic-search" placeholder="輸入教室代碼，例如：管D203、理二305、共B102" aria-label="教室代碼"></div>
            <button type="submit" class="primary" style="min-height:40px;padding:0 16px;border-radius:14px">查詢</button>
          </form>
          <p class="sheet-sub topic-group">${ICON('arrow-right')}<b>校內兩點步行導航（起點 → 終點）</b></p>
          <form id="campusRouteForm" class="route-form">
            <select id="routeFrom" aria-label="起點">${starts.map(s => `<option value="${esc(s)}">起：${esc(s)}</option>`).join('')}</select>
            <button type="button" id="routeSwap" class="route-swap-btn" title="起點與終點互換" aria-label="起點與終點互換">${ICON('refresh')}</button>
            <select id="routeTo" aria-label="終點">${ends.map(s => `<option value="${esc(s)}">終：${esc(s)}</option>`).join('')}</select>
            <button type="submit" class="primary" style="min-height:38px;padding:0 14px;border-radius:12px;font-size:.86rem">查路線</button>
          </form>
          <p class="sheet-sub topic-group">${ICON('map')}<b>各棟平面圖與 GPS 一鍵導航</b></p>
          <div class="sheet-list">${buildings.map(([name, desc, q, gq]) =>
            `<div class="sheet-row room-item">
              <button type="button" class="sheet-btn" data-q="${esc(q)}">
                <span class="sheet-info"><b>${esc(name)}</b><span>${esc(desc)}</span></span>
              </button>
              <a class="room-nav-link" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(gq)}&travelmode=walking" target="_blank" rel="noopener noreferrer" title="用 Google Maps 從目前位置步行導航">${ICON('target')}導航</a>
            </div>`).join('')}</div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      m.querySelector('#roomSearchForm').onsubmit = e => {
        e.preventDefault();
        const code = (m.querySelector('#roomCodeInput').value || '').trim();
        if (!code) return;
        m.hidden = true;
        if (onAsk) onAsk(`${code} 在哪裡？在幾樓？`);
      };
      m.querySelector('#routeSwap').onclick = () => {
        const fEl = m.querySelector('#routeFrom'), tEl = m.querySelector('#routeTo');
        const fv = fEl.value, tv = tEl.value;
        if (![...fEl.options].some(o => o.value === tv)) fEl.add(new Option(`起：${tv}`, tv));
        if (![...tEl.options].some(o => o.value === fv)) tEl.add(new Option(`終：${fv}`, fv));
        fEl.value = tv; tEl.value = fv;
        haptic(8);
      };
      m.querySelector('#campusRouteForm').onsubmit = e => {
        e.preventDefault();
        const from = m.querySelector('#routeFrom').value;
        const to = m.querySelector('#routeTo').value;
        if (!from || !to) return;
        if (from === to) { toast('起點和終點相同，請選兩個不同地點'); return; }
        m.hidden = true;
        haptic();
        if (onAsk) onAsk(`從${from}到${to}怎麼走？`);
      };
      m.querySelectorAll('.sheet-btn').forEach(b => b.onclick = () => {
        m.hidden = true;
        if (onAsk) onAsk(b.dataset.q);
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    m.hidden = false;
  }

  function openScheduleModal(onAsk) {
    let m = document.getElementById('ndhu-schedule-modal');
    if (!m) {
      const events = [
        ['8/01 – 9/07', '學雜費減免、兵役緩徵申請', '學雜費減免與獎學金資格？'],
        ['8/03 – 8/16', '研究所新生宿舍申請', '研究所新生宿舍申請時間是什麼時候？'],
        ['8/17 – 9/07', '下載繳費單、就學貸款申請', '學雜費繳費單什麼時候可以下載？去哪裡下載？'],
        ['8/17 – 9/18', '新生及轉學生學分抵免申請', '新生及轉學生抵免學分怎麼申請？'],
        ['8/27 截止', '新生報到資料上傳截止', '新生報到資料最晚什麼時候要上傳？'],
        ['9/01', '住校新生入宿報到', '新生宿舍怎麼申請與進住？'],
        ['9/02 – 9/05', '新生入學活動、網路選課（9/2–9/4）', '新生入學活動要問哪個單位？'],
        ['9/07', '註冊日（查註冊情形、列印在學證明）', '什麼時候可以查詢註冊情形、列印在學證明？'],
      ];
      m = document.createElement('div');
      m.id = 'ndhu-schedule-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('calendar')}115 學年度重要日程</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub">點任一項目即可問 AI 詳細規定（以學校行事曆為準）</p>
          <p class="sheet-sub"><b>接下來的重要期限</b></p>
          <div class="sheet-list">${DEADLINES.filter(d => d.end >= taipeiToday()).sort((a, b) => a.end.localeCompare(b.end)).map(d =>
            `<button type="button" class="sheet-row sheet-btn" data-q="${esc(d.q)}">
              <span class="date-pill">${esc(d.start === d.end ? d.end.slice(5).replace('-', '/') : d.start.slice(5).replace('-', '/') + ' – ' + d.end.slice(5).replace('-', '/'))}</span>
              <span class="sheet-info"><b>${esc(d.title)}</b></span>
              <span class="sheet-arrow">›</span>
            </button>`).join('')}</div>
          <p class="sheet-sub"><b>115-1 新生入學日程（已過）</b></p>
          <div class="sheet-list">${events.map(([date, title, q]) =>
            `<button type="button" class="sheet-row sheet-btn" data-q="${esc(q)}">
              <span class="date-pill">${esc(date)}</span>
              <span class="sheet-info"><b>${esc(title)}</b></span>
              <span class="sheet-arrow">›</span>
            </button>`).join('')}</div>
          <div class="sheet-foot">
            <a href="https://sys.ndhu.edu.tw/AA/calendar/?yd=115" target="_blank" rel="noopener noreferrer">開啟東華 115 學年度完整校務行事曆 ${ICON('external', 'trail')}</a>
          </div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      m.querySelectorAll('.sheet-btn').forEach(b => b.onclick = () => {
        m.hidden = true;
        if (onAsk) onAsk(b.dataset.q);
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    m.hidden = false;
  }

  function openBulletinsModal(url, onAsk) {
    let m = document.getElementById('ndhu-bulletins-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ndhu-bulletins-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('bell')}最新校網公告</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub" id="bulMeta">系統每天自動巡邏東華教務處、新生專區、生輔組與招生網，並同步更新知識庫。</p>
          <div class="sheet-list" id="bulList"><div class="status" style="padding:14px;text-align:center">載入最新公告中…</div></div>
          <div class="sheet-foot" id="bulBoards"></div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    const meta = m.querySelector('#bulMeta');
    const list = m.querySelector('#bulList');
    const boards = m.querySelector('#bulBoards');
    list.innerHTML = '<div class="status" style="padding:14px;text-align:center">載入最新公告中…</div>';
    m.hidden = false;

    const fmtDate = iso => {
      if (!iso) return '';
      try {
        return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit' }).format(new Date(iso));
      } catch { return ''; }
    };
    const fmtFull = iso => {
      if (!iso) return '尚未紀錄';
      try {
        return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
      } catch { return iso; }
    };
    const actBadge = a => ({ insert: '新增入庫', replace_old: '更新新版', supplement: '補充公告', keep_old: '已同步' }[a] || '已同步');

    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bulletin_latest' }),
    }).then(r => r.json()).then(d => {
      if (!d?.ok) throw new Error(d?.error || '載入失敗');
      meta.textContent = `系統每天自動巡邏四大公告板並同步知識庫・最後更新：${fmtFull(d.lastCheckedAt)}`;
      const items = Array.isArray(d.items) ? d.items : [];
      if (!items.length) {
        list.innerHTML = '<div class="status" style="padding:14px;text-align:center">目前尚無近期巡邏紀錄，請稍後再查看。</div>';
      } else {
        list.innerHTML = items.map(it => `
          <div class="sheet-row bul-row">
            <div class="bul-top">
              <span class="date-pill">${esc(fmtDate(it.at) || '最新')}</span>
              <span class="bul-tag">${esc(actBadge(it.action))}</span>
            </div>
            <div class="bul-title">${esc(it.title)}</div>
            <div class="bul-actions">
              ${onAsk ? `<button type="button" class="chk-ask bul-ask" data-title="${esc(it.title)}">問 AI 重點</button>` : ''}
              <a class="bul-link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">查看原文 ${ICON('external', 'trail')}</a>
            </div>
          </div>`).join('');
        if (onAsk) {
          list.querySelectorAll('.bul-ask').forEach(b => b.onclick = () => {
            m.hidden = true;
            onAsk(`請幫我整理「${b.dataset.title}」的重點內容與時間期限`);
          });
        }
      }
      if (Array.isArray(d.boards) && d.boards.length) {
        boards.innerHTML = d.boards.map(b =>
          `<a href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">${esc(b.unit)} ${ICON('external', 'trail')}</a>`
        ).join(' ・ ');
      }
    }).catch(() => {
      list.innerHTML = '<div class="status err" style="padding:14px;text-align:center">暫時無法讀取最新公告，請稍後再試或直接前往東華教務處網站。</div>';
    });
  }
  // 開啟網頁時在背景先喚醒後端（消滅冷啟動等待；同分頁 3 分鐘內只喚醒一次）
  function warmup(url) {
    if (!url || !navigator.onLine) return;
    try {
      const k = 'ndhu_warmup_at';
      const last = Number(sessionStorage.getItem(k) || 0);
      if (Date.now() - last < 180000) return;
      sessionStorage.setItem(k, String(Date.now()));
    } catch {}
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'health' }),
      keepalive: true,
    }).catch(() => {});
  }
  // 自動在右下角顯示目前前端版本號（直接讀 common.js?v= 的數字，方便確認手機有無吃到最新版）
  (() => {
    const src = document.currentScript?.src || [...document.scripts].map(s => s.src).find(u => /common\.js\?v=/.test(u)) || '';
    const v = (src.match(/[?&]v=(\d+)/) || [])[1];
    if (!v) return;
    const mount = () => {
      if (document.getElementById('app-ver-tag')) return;
      const el = document.createElement('div');
      el.id = 'app-ver-tag';
      el.className = 'ver-tag';
      el.textContent = `v${v}`;
      document.body.appendChild(el);
    };
    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });
  })();
  // AI 語音朗讀回覆（瀏覽器內建 TTS，支援中英文自動辨識，0 額度消耗）
  let speakingBtn = null;
  function speakAnswer(text, btn) {
    if (!('speechSynthesis' in window)) {
      alert('此瀏覽器不支援語音朗讀功能。');
      return;
    }
    const synth = window.speechSynthesis;
    if (speakingBtn === btn && synth.speaking) {
      synth.cancel();
      if (btn) btn.innerHTML = ICON('speaker') + '朗讀';
      speakingBtn = null;
      return;
    }
    synth.cancel();
    if (speakingBtn) speakingBtn.innerHTML = ICON('speaker') + '朗讀';
    const clean = String(text ?? '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*#_`~>\[\]]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200);
    if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = /[a-z]{3,}/i.test(clean) && !/[一-鿿]/.test(clean) ? 'en-US' : 'zh-TW';
    u.rate = 1.02;
    speakingBtn = btn;
    if (btn) btn.innerHTML = ICON('stop') + '停止朗讀';
    const done = () => {
      if (speakingBtn === btn) {
        if (btn) btn.innerHTML = ICON('speaker') + '朗讀';
        speakingBtn = null;
      }
    };
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  }
  // 行政人員端：把 AI 回答一鍵轉成禮貌正式的學生回覆範本（可直接貼 Email / LINE，0 額度）
  async function copyStudentReply(question, answer, btn) {
    const clean = String(answer ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').trim();
    const tpl = `同學您好：\n\n關於您詢問的「${question || '入學相關問題'}」，說明如下：\n\n${clean}\n\n若仍有疑問，歡迎於上班時間（週一至週五 08:30–17:00）致電國立東華大學教務處綜合業務組（03-8906143），我們將竭誠為您服務。\n\n國立東華大學教務處 敬上`;
    try {
      await navigator.clipboard.writeText(tpl);
      if (btn) {
        const old = btn.textContent;
        btn.innerHTML = ICON('check') + '已複製範本';
        setTimeout(() => { btn.textContent = old; }, 1700);
      }
    } catch {}
  }
  // 新生專屬入學檢核清單（依身分篩選、勾選進度存手機、點「問AI」查規定）
  function openChecklistModal(onAsk) {
    const STORE = 'ndhu_checklist_v1';
    const ITEMS = [
      { id: 'upload', tags: ['ugrad', 'grad'], date: '8/27 截止', title: '上傳新生報到資料（畢業證書、身分證）', q: '新生報到資料最晚什麼時候要上傳？' },
      { id: 'fee', tags: ['ugrad', 'grad'], date: '8/17 – 9/07', title: '下載註冊繳費單並完成繳費', q: '學雜費繳費單什麼時候可以下載？去哪裡下載？' },
      { id: 'waiver', tags: ['aid'], date: '8/01 – 9/07', title: '申請學雜費減免（若符合資格）', q: '學雜費減免審核通過之後要怎麼繳費？' },
      { id: 'loan', tags: ['aid'], date: '8/17 – 9/07', title: '辦理台灣銀行就學貸款與對保', q: '就學貸款怎麼申請？' },
      { id: 'dorm_grad', tags: ['grad', 'dorm'], date: '8/03 – 8/16', title: '研究所新生宿舍申請', q: '研究所新生宿舍申請時間是什麼時候？' },
      { id: 'dorm_in', tags: ['dorm'], date: '9/01', title: '住校新生入宿報到', q: '新生宿舍怎麼申請與進住？' },
      { id: 'health', tags: ['ugrad', 'grad'], date: '開學前', title: '完成新生健康檢查（體檢）', q: '新生體檢要注意什麼？' },
      { id: 'military', tags: ['ugrad', 'grad'], date: '8/01 起', title: '役男網路申請兵役緩徵／儘後召集', q: '新生兵役緩徵怎麼申請？' },
      { id: 'course', tags: ['ugrad'], date: '9/02 – 9/05', title: '新生網路選課與新生入學活動', q: '新生入學活動要問哪個單位？' },
      { id: 'reg', tags: ['ugrad', 'grad'], date: '9/07 起', title: '查詢註冊情形、列印在學證明', q: '什麼時候可以查詢註冊情形、列印在學證明？' },
    ];
    let done = {};
    try { done = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch {}
    const save = () => { try { localStorage.setItem(STORE, JSON.stringify(done)); } catch {} };

    let m = document.getElementById('ndhu-checklist-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ndhu-checklist-modal';
      m.className = 'lightbox';
      m.innerHTML = `
        <div class="sheet-card">
          <div class="sheet-head">
            <h3>${ICON('check')}115 新生入學檢核表</h3>
            <button type="button" class="lightbox-close" aria-label="關閉">${ICON('x')}</button>
          </div>
          <p class="sheet-sub">依身分篩選必辦事項，打勾會自動保存在你的手機裡</p>
          <div class="chk-tabs" id="chkTabs">
            <button type="button" class="on" data-f="all">全部</button>
            <button type="button" data-f="ugrad">大學部</button>
            <button type="button" data-f="grad">研究所</button>
            <button type="button" data-f="aid">減免學貸</button>
            <button type="button" data-f="dorm">住宿生</button>
          </div>
          <div class="chk-prog">
            <div class="chk-prog-text"><span id="chkStat">已完成 0 / 10</span><button type="button" class="chk-reset" id="chkReset">重設</button></div>
            <div class="kpi-bar"><span id="chkBar" style="width:0%"></span></div>
          </div>
          <div class="sheet-list" id="chkList"></div>
        </div>`;
      m.addEventListener('click', e => { if (e.target === m) m.hidden = true; });
      m.querySelector('.lightbox-close').onclick = () => { m.hidden = true; };
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) m.hidden = true; });
      document.body.appendChild(m);
    }
    let filter = 'all';
    const render = () => {
      const list = filter === 'all' ? ITEMS : ITEMS.filter(it => it.tags.includes(filter));
      const cnt = list.filter(it => done[it.id]).length;
      const pct = list.length ? Math.round((cnt * 100) / list.length) : 0;
      m.querySelector('#chkStat').innerHTML = `已完成 ${cnt} / ${list.length} 項（${pct}%）${pct === 100 ? ' ' + ICON('sparkle') : ''}`;
      m.querySelector('#chkBar').style.width = `${pct}%`;
      const box = m.querySelector('#chkList');
      box.innerHTML = list.map(it => `
        <div class="sheet-row chk-row ${done[it.id] ? 'is-done' : ''}">
          <label class="chk-label">
            <input type="checkbox" data-id="${esc(it.id)}" ${done[it.id] ? 'checked' : ''}>
            <span class="sheet-info"><b>${esc(it.title)}</b><span>${ICON('calendar')}${esc(it.date)}</span></span>
          </label>
          <button type="button" class="chk-ask" data-q="${esc(it.q)}">問 AI</button>
        </div>`).join('');
      box.querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => {
        done[cb.dataset.id] = cb.checked;
        save();
        render();
      });
      box.querySelectorAll('.chk-ask').forEach(b => b.onclick = () => {
        m.hidden = true;
        if (onAsk) onAsk(b.dataset.q);
      });
    };
    m.querySelectorAll('#chkTabs button').forEach(b => b.onclick = () => {
      filter = b.dataset.f;
      m.querySelectorAll('#chkTabs button').forEach(x => x.classList.toggle('on', x === b));
      render();
    });
    m.querySelector('#chkReset').onclick = () => { done = {}; save(); render(); };
    render();
    m.hidden = false;
  }
  // 共用來源標籤：有 https 原始網址就做成可點擊連結
  function srcPill(s, links, extra = '') {
    const u = links && links[s];
    return u && /^https:\/\//.test(u)
      ? `<a class="src-pill src-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="打開官方原始文件">${esc(s)} ${ICON('external', 'trail')}${extra}</a>`
      : `<span class="src-pill">${esc(s)}${extra}</span>`;
  }
  // 共用 SSE 串流讀取器（學生端與行政端共用，消除重複程式）
  async function readSse(r, wait, onDelta) {
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = '', acc = '', doneData = null, rafId = 0;
    const flush = () => { rafId = 0; if (onDelta && acc) onDelta(acc); };
    const schedule = () => { if (!rafId && onDelta) rafId = requestAnimationFrame(flush); };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      wait?.poke();
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const ev = JSON.parse(line.slice(5).trim());
        if (ev.type === 'delta') {
          acc += ev.text;
          schedule();
        } else if (ev.type === 'done') {
          doneData = ev;
        } else if (ev.type === 'error') {
          if (rafId) cancelAnimationFrame(rafId);
          throw new Error(ev.error);
        }
      }
    }
    if (rafId) { cancelAnimationFrame(rafId); flush(); }
    if (!doneData) throw new Error('連線中斷，請再試一次');
    return doneData;
  }
  function haptic(ms = 10) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch {}
  }
  let toastTimer = 0;
  function toast(msg) {
    if (!msg) return;
    let el = document.getElementById('ndhu-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ndhu-toast';
      el.className = 'app-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }
  function initScrollBottomBtn() {
    if (document.getElementById('ndhu-scroll-bottom')) return;
    const btn = document.createElement('button');
    btn.id = 'ndhu-scroll-bottom';
    btn.type = 'button';
    btn.className = 'scroll-bottom-btn';
    btn.title = '回到底部最新回答';
    btn.setAttribute('aria-label', '回到底部');
    btn.innerHTML = ICON('arrow-right');
    btn.onclick = () => {
      haptic(8);
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    };
    document.body.appendChild(btn);
    let raf = 0;
    const sync = () => {
      raf = 0;
      const dist = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      btn.classList.toggle('show', dist > 260);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(sync); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }
  function bindInputUX(inputEl, onAttachFile, getLastQ) {
    if (!inputEl) return;
    inputEl.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp' && !inputEl.value && getLastQ) {
        const last = getLastQ();
        if (last) {
          e.preventDefault();
          inputEl.value = last;
          inputEl.dispatchEvent(new Event('input'));
          inputEl.setSelectionRange(last.length, last.length);
        }
      }
    });
    if (!onAttachFile) return;
    let overlay = document.getElementById('ndhu-drop-zone');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'ndhu-drop-zone';
      overlay.className = 'drop-zone';
      overlay.hidden = true;
      overlay.innerHTML = `<div class="drop-zone-box">${ICON('image')}<b>放開即可附加圖片提問</b><span>支援 JPG、PNG、WebP 截圖或繳費單</span></div>`;
      document.body.appendChild(overlay);
    }
    let depth = 0;
    const hasFile = e => [...(e.dataTransfer?.types || [])].includes('Files');
    window.addEventListener('dragenter', e => {
      if (!hasFile(e)) return;
      e.preventDefault();
      depth++;
      overlay.hidden = false;
    });
    window.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
    window.addEventListener('dragleave', e => {
      if (!hasFile(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) overlay.hidden = true;
    });
    window.addEventListener('drop', e => {
      if (!hasFile(e)) return;
      e.preventDefault();
      depth = 0;
      overlay.hidden = true;
      const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/'));
      if (f) { onAttachFile(f); toast('已附加圖片，可直接送出提問'); haptic(); }
      else toast('請拖曳圖片檔案（JPG / PNG / WebP）');
    });
  }
  // 全站手機底部抽屜「往下滑動關閉」手勢（單一事件委派，自動套用所有 .sheet-card）
  (() => {
    let card = null, modal = null, startY = 0, dy = 0, active = false;
    document.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) return;
      const c = e.target.closest?.('.lightbox .sheet-card');
      if (!c) return;
      const m = c.closest('.lightbox');
      if (!m || m.hidden) return;
      const onHead = !!e.target.closest('.sheet-head');
      if (!onHead && c.scrollTop > 2) return;
      card = c; modal = m; startY = e.touches[0].clientY; dy = 0; active = true;
      card.style.transition = 'none';
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (!active || !card) return;
      dy = e.touches[0].clientY - startY;
      if (dy > 0) {
        if (dy > 8 && e.cancelable) e.preventDefault();
        card.style.transform = `translateY(${dy}px)`;
      } else {
        card.style.transform = '';
      }
    }, { passive: false });
    const end = () => {
      if (!active || !card) return;
      const c = card, m = modal, moved = dy;
      active = false; card = null; modal = null; dy = 0;
      c.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1)';
      if (moved > 85) {
        haptic(8);
        c.style.transform = 'translateY(105%)';
        setTimeout(() => { m.hidden = true; c.style.transform = ''; c.style.transition = ''; }, 210);
      } else {
        c.style.transform = '';
        setTimeout(() => { c.style.transition = ''; }, 220);
      }
    };
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', end, { passive: true });
  })();
  // 離開頁面時自動停止語音朗讀
  window.addEventListener('pagehide', () => { try { window.speechSynthesis?.cancel(); } catch {} });
  // 手機鍵盤彈出時（特別是 iOS Safari / Android Chrome），即時更新 --kb-h 避免輸入框被鍵盤蓋住
  if (window.visualViewport) {
    const syncKb = () => {
      const vv = window.visualViewport;
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty('--kb-h', (kb > 60 ? kb : 0) + 'px');
    };
    window.visualViewport.addEventListener('resize', syncKb);
    window.visualViewport.addEventListener('scroll', syncKb);
  }
  return { esc, linkify, md, bindCitations, openCitationModal, cleanPreview, readImage, startSearchAnim, renderImages, renderGmapCard, renderFloorStack, bindFloorStack, renderNavGuide, bindNavGuide, bindImageCards, bindVoice, suggestFollowups, initTheme, initFontSize, setFontSize, openQrModal, friendlyError, showError, idleAbort, warmup, shareAnswer, openContactsModal, openScheduleModal, openBulletinsModal, openTopicsModal, openToolsModal, openClassroomModal, TOPIC_GROUPS, speakAnswer, copyStudentReply, openChecklistModal, srcPill, renderQuickLinks, readSse, renderDeadlineBanner, upcomingDeadlines, haptic, toast, initScrollBottomBtn, bindInputUX };
})();

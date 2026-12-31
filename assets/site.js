/* 신소장 부동산 · 공통 동작 (config.js, data-*.js 다음에 불러옵니다) */
(function(){
  'use strict';
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ARROW = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M15 6l6 6-6 6"/></svg>';
  var pad2 = function(n){ return (n < 10 ? '0' : '') + n; };
  function load(k, d){ try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- 1) 주소: OFFICE_ADDRESS 하나로 화면과 JSON-LD를 함께 갱신 ---------- */
  $$('[data-address]').forEach(function(el){ el.textContent = OFFICE_ADDRESS; });
  $$('[data-map]').forEach(function(el){
    el.href = 'https://map.naver.com/p/search/' + encodeURIComponent(OFFICE_ADDRESS.replace(/\s*\(.*\)$/, ''));
  });
  function priceText(p){
    return p.kind === '월세' ? '보증금 ' + p.deposit + ' / 월 ' + p.monthly : p.kind + ' ' + p.deposit;
  }
  (function(){
    var node = $('#ld'); if (!node) return;
    try {
      var data = JSON.parse(node.textContent);
      var m = OFFICE_ADDRESS.match(/^(\S+[도시])\s+(\S+[시군])\s+(.+)$/);
      data['@graph'].forEach(function(g){
        if (g['@type'] !== 'RealEstateAgent') return;
        g.address = { '@type':'PostalAddress', streetAddress: m ? m[3] : OFFICE_ADDRESS, addressLocality: m ? m[2] : '하남시', addressRegion: m ? m[1] : '경기도', addressCountry:'KR' };
      });
      if (LISTINGS.length) data['@graph'].push({
        '@type':'ItemList', '@id': location.origin + location.pathname + '#listings', name: document.title, numberOfItems: LISTINGS.length,
        itemListElement: LISTINGS.map(function(it, i){
          return { '@type':'ListItem', position:i + 1, name:it.title, description:[it.type, priceText(it.price), it.area, it.note].join(' · ') };
        })
      });
      node.textContent = JSON.stringify(data);
    } catch (e) {}
  })();

  /* ---------- 2) 스크롤 프로그레스 + 리빌 ---------- */
  var bar = $('.progress'), tick = false;
  function paintBar(){
    tick = false;
    var h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')';
  }
  function ask(){ if (!tick) { tick = true; requestAnimationFrame(paintBar); } }
  addEventListener('scroll', ask, { passive:true }); addEventListener('resize', ask); paintBar();

  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function(es){
    es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin:'0px 0px -7% 0px' }) : null;
  function reveal(root){ $$('.rv:not(.in),.mk:not(.in)', root).forEach(function(el){ io ? io.observe(el) : el.classList.add('in'); }); }

  /* ---------- 3) 탭 공통: 언더라인 이동, 방향키 ---------- */
  function tabs(box, onPick){
    var btns = $$('button', box), ink = $('.ink', box), cur = 0;
    function place(){
      var b = btns[cur];
      ink.style.transform = 'translateX(' + b.offsetLeft + 'px) scaleX(' + b.offsetWidth / 100 + ')';
    }
    function pick(i, focus, silent){
      var dir = i >= cur ? 1 : -1; cur = i;
      btns.forEach(function(b, k){ b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; });
      place();
      if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: btns[i].offsetLeft - 40, behavior:'smooth' });
      if (focus) btns[i].focus();
      if (!silent) onPick(btns[i].dataset.id, dir, btns[i]);
    }
    btns.forEach(function(b, i){
      b.addEventListener('click', function(){ pick(i); });
      b.addEventListener('keydown', function(e){
        var n = { ArrowRight:(i + 1) % btns.length, ArrowLeft:(i - 1 + btns.length) % btns.length, Home:0, End:btns.length - 1 }[e.key];
        if (n !== undefined) { e.preventDefault(); pick(n, true); }
      });
    });
    if (window.ResizeObserver) new ResizeObserver(place).observe(box);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    place();
    return function(id, silent){ btns.forEach(function(b, i){ if (b.dataset.id === id && i !== cur) pick(i, false, silent); }); };
  }
  function slide(el, dir){ el.style.setProperty('--dir', dir || 1); el.classList.remove('slide'); void el.offsetWidth; el.classList.add('slide'); }

  /* ---------- 4) 매물 도면: 공개된 층수·면적으로 그리는 비례 개념도 ---------- */
  function spec(it, k){ for (var i = 0; i < it.specs.length; i++) if (it.specs[i][0] === k) return it.specs[i][1]; return ''; }
  function toNum(s){ var m = String(s).replace(/,/g, '').match(/[\d.]+/); return m ? +m[0] : 0; }
  function svg(label, body, vb){ return '<svg viewBox="' + (vb || '0 0 240 180') + '" role="img" aria-label="' + label + '">' + body + '</svg>'; }

  /* 정확한 층·호실은 그리지 않습니다. 층대(저층·중층·고층)만 띠로 강조합니다.
     (과거 형식 '호실·층'에 번호가 남아 있어도 숫자는 읽지 않고 층대 단어와 총 층수만 사용) */
  function tower(it, big){
    var fl = spec(it, '호실·층') || spec(it, '층·규모'), band = (fl.match(/(초고층|고층|중층|저층)/) || [])[1] || '';
    var all = toNum((fl.match(/\/\s*(\d+)\s*층/) || fl.match(/지상\s*(\d+)\s*층/) || [0, 0])[1]);
    if (!band || !all) return svg('건물 입면 개념도', '<path class="d-l" d="M80 160V50h80v110M30 160h180"/>');
    var h = 4.35, w = 70, x = 78, y0 = 160, top = y0 - all * h, f = '', bays = 7, bw = w / bays, i;
    for (i = 1; i < all; i++) f += 'M' + x + ' ' + (y0 - i * h).toFixed(2) + 'h' + w;
    for (i = 1; i < bays; i++) f += 'M' + (x + i * bw).toFixed(2) + ' ' + top.toFixed(2) + 'V' + y0;
    var span = Math.min(all - 1, Math.max(2, Math.round(all * 0.16)));
    var from = band === '저층' ? 0 : band === '중층' ? Math.round((all - span) / 2) : all - span;
    var by = y0 - (from + span) * h, mid = by + span * h / 2;
    var b = '<path class="d-f" d="' + f + '"/><path class="d-l" d="M' + x + ' ' + y0 + 'V' + top.toFixed(2) + 'h' + w + 'V' + y0 + 'M18 ' + y0 + 'h204"/>'
      + '<path class="d-l" d="M58 ' + y0 + 'V' + top.toFixed(2) + 'M54 ' + y0 + 'h8M54 ' + top.toFixed(2) + 'h8"/>'
      + '<rect class="d-a" x="' + x + '" y="' + by.toFixed(2) + '" width="' + w + '" height="' + (span * h).toFixed(2) + '"/>'
      + '<path class="d-s" d="M' + (x + w) + ' ' + mid.toFixed(2) + 'h22"/>'
      + '<text class="d-t" x="' + (x + w + 27) + '" y="' + (mid + 5).toFixed(2) + '">' + band + '</text>'
      + '<text class="d-t" text-anchor="end" x="50" y="' + (top + 5).toFixed(2) + '" style="opacity:.7">' + all + 'F</text>';
    if (big) b += '<text class="d-k" x="18" y="172">지상 ' + all + '층 · ' + band + '</text>';
    return svg('지상 ' + all + '층 건물에서 ' + band + ' 위치를 표시한 입면 개념도', b, big ? '' : '27 24 188 141');
  }

  function volume(it, big){
    var land = toNum(spec(it, '대지면적')), gross = toNum(spec(it, '연면적')), fs = spec(it, '층');
    if (!land || !gross) return svg('건물 개념도', '<path class="d-l" d="M50 130l70 35 70-35-70-35z"/>');
    var n = toNum((fs.match(/지상\s*(\d+)/) || [0, 1])[1]) || 1, foot = gross / n, S = Math.sqrt(land), k = 2.95;
    var bx = Math.min(S * .97, Math.sqrt(foot * 1.55)), by = Math.min(S * .97, foot / bx), H = 4.4 + n * 2.6;
    function P(x, y, z){ return (120 + (x - y) * .866 * k).toFixed(1) + ' ' + (104 + (x + y - S) * .5 * k - (z || 0) * k * .82).toFixed(1); }
    function poly(c, a){ return '<path class="' + c + '" d="M' + a.join('L') + 'z"/>'; }
    var o = (S - bx) * .16, q = (S - by) * .16, X = o + bx, Y = q + by, b = '', i;
    b += poly('d-l', [P(0,0), P(S,0), P(S,S), P(0,S)]);
    var g = ''; for (i = 1; i < 6; i++) g += 'M' + P(S * i / 6, 0) + 'L' + P(S * i / 6, S) + 'M' + P(0, S * i / 6) + 'L' + P(S, S * i / 6);
    b += '<path class="d-f" d="' + g + '"/>';
    var fill = '<g style="fill:#0A101D">' + ['<path d="M' + [P(o,Y,0),P(o,Y,H),P(o,q,H),P(X,q,H),P(X,q,0),P(X,Y,0)].join('L') + 'z"/>'].join('') + '</g>';
    b += fill;
    if (it.type === '공장') {
      var t = 4, st = bx / t, R = 2.1, wall = [P(o, Y, 0)];
      for (i = 0; i < t; i++) { wall.push(P(o + st * i, Y, H + R)); wall.push(P(o + st * (i + 1), Y, H)); }
      wall.push(P(X, Y, 0));
      for (i = t - 1; i >= 0; i--) b += '<path d="M' + [P(o+st*i,q,H+R),P(o+st*(i+1),q,H),P(o+st*(i+1),Y,H),P(o+st*i,Y,H+R)].join('L') + 'z" style="fill:#0D1424"/>' + poly('d-a', [P(o+st*i,q,H+R), P(o+st*(i+1),q,H), P(o+st*(i+1),Y,H), P(o+st*i,Y,H+R)]);
      b += poly('d-b', wall) + poly('d-a', [P(X,q,0), P(X,q,H), P(X,Y,H), P(X,Y,0)]);
    } else {
      var part = toNum((spec(it, '사용 부분').match(/전용\s*([\d.,]+)/) || [0, 0])[1]), cut = part ? X - bx * Math.min(1, part / gross) : o;
      b += poly('d-a', [P(o,q,H), P(X,q,H), P(X,Y,H), P(o,Y,H)]) + poly('d-a', [P(X,q,0), P(X,q,H), P(X,Y,H), P(X,Y,0)]);
      b += poly('d-a', [P(o,Y,0), P(o,Y,H), P(X,Y,H), P(X,Y,0)]);
      if (part) b += poly('d-b', [P(cut,Y,0), P(cut,Y,H), P(X,Y,H), P(X,Y,0)]) + poly('d-b', [P(cut,q,H), P(X,q,H), P(X,Y,H), P(cut,Y,H)]);
      else b += poly('d-b', [P(o,Y,0), P(o,Y,H), P(X,Y,H), P(X,Y,0)]);
      var s = ''; for (i = 1; i < 9; i++) s += 'M' + P(o + bx * i / 9, q, H) + 'L' + P(o + bx * i / 9, Y, H);
      for (i = 1; i < n; i++) s += 'M' + P(o, Y, H * i / n) + 'L' + P(X, Y, H * i / n) + 'L' + P(X, q, H * i / n);
      b += '<path class="d-l" d="' + s + '"/>';
    }
    if (big) b += '<text class="d-k" x="14" y="168">대지 ' + spec(it, '대지면적') + '</text><text class="d-k" text-anchor="end" x="226" y="168">연면적 ' + spec(it, '연면적') + '</text>';
    return svg('대지면적과 연면적 비례로 그린 건물 배치 개념도', b);
  }
  function drawing(it, big){ return (spec(it, '호실·층') || spec(it, '층·규모')) ? tower(it, big) : volume(it, big); }

  /* ---------- 5) 권역 ---------- */
  var rv = $('#region-view'), setRegionTab;
  function inCat(c){ return LISTINGS.filter(function(it){ return c.types.indexOf(it.type) > -1; }); }
  function catOf(id){ return PAGE.categories.filter(function(c){ return c.id === id; })[0]; }
  function regionHTML(id){
    if (id === 'all') return REGION_ORDER.map(function(k, i){
      var r = REGIONS[k];
      return '<button type="button" class="r-row rv" style="--i:' + i + '" data-region="' + k + '"><span><strong>' + r.name + '</strong><em>' + r.desc + '</em></span><span class="facts">'
        + PAGE.overviewFields.map(function(f){ return '<span>' + r.fields[f] + '</span>'; }).join('') + '</span>' + ARROW + '</button>';
    }).join('');
    var r = REGIONS[id], c = catOf(PAGE.regionCategory[id]);
    var n = c ? inCat(c).filter(function(it){ return it.region === id; }).length : 0;
    var cta = c ? (n ? r.name + ' 매물 ' + n + '건 보기' : c.label + ' 1:1 안내 보기') : '이 생활권 상담하기';
    return '<div class="r-one"><h3>' + r.name + '</h3><p>' + r.desc + '</p><dl class="dl">'
      + Object.keys(FIELD_LABELS).map(function(f){ return '<div><dt>' + FIELD_LABELS[f] + '</dt><dd>' + r.fields[f] + '</dd></div>'; }).join('')
      + '</dl><a class="lk" href="' + (c ? '#listings' : '#inquiry') + '">' + cta + ARROW + '</a></div>';
  }
  function showRegion(id, dir){
    state.region = PAGE.regionFilters ? id : 'all';
    rv.innerHTML = regionHTML(id);
    if (dir) { $$('.rv', rv).forEach(function(e){ e.classList.add('in'); }); slide(rv, dir); } else reveal(rv);
    if (id !== 'all' && PAGE.regionCategory[id]) { state.cat = PAGE.regionCategory[id]; state.chip = '전체'; setCatTab(state.cat, true); }
    paintList();
  }
  rv.addEventListener('click', function(e){
    var b = e.target.closest('[data-region]'); if (b) { setRegionTab(b.dataset.region); $('#region-tabs [aria-selected=true]').focus({ preventScroll:true }); }
  });

  /* ---------- 6) 매물 ---------- */
  var state = { region:'all', cat:PAGE.categories[0].id, chip:'전체', q:'' };
  var list = $('#rows'), chips = $('#chips'), count = $('#count'), tools = $('#tools'), empty = $('#empty'), reset = $('#reset'), q = $('#q');
  var norm = function(s){ return s.toLowerCase().replace(/[\s,]+/g, ''); };
  var BY = {};
  LISTINGS.forEach(function(it, i){
    BY[it.id] = it; it.no = i + 1;
    var r = REGIONS[it.region];
    it.key = norm([it.title, it.type, it.deal || '', it.dealLabel || '', r.name, r.desc, it.area, it.points.join(' '), it.note, it.specs.map(function(s){ return s.join(' '); }).join(' ')].join(' '));
  });
  $$('#cat-tabs button').forEach(function(b){ $('sup', b).textContent = inCat(catOf(b.dataset.id)).length; });
  $$('[data-total]').forEach(function(el){ el.textContent = LISTINGS.length; });

  function priceHTML(it){
    var p = it.price;
    if (p.kind === '월세') return '<small>' + (it.dealLabel || '월세') + ' 보증금</small> <b>' + p.deposit + '</b><span>월 ' + p.monthly + '</span>';
    return '<small>' + p.kind + '</small> <b>' + p.deposit + '</b>';
  }
  function paintList(dir){
    var c = catOf(state.cat), all = inCat(c), k = norm(state.q);
    var hit = all.filter(function(it){
      return (state.region === 'all' || it.region === state.region) && (state.chip === '전체' || it[c.chipKey] === state.chip) && (!k || it.key.indexOf(k) > -1);
    });
    var dirty = state.region !== 'all' || state.chip !== '전체' || k;
    $$('.concierge[data-cat]').forEach(function(el){ el.hidden = all.length > 0 || el.dataset.cat !== state.cat; });
    tools.hidden = count.hidden = !all.length;
    empty.hidden = !all.length || hit.length > 0;
    chips.innerHTML = c.chips.length ? ['전체'].concat(c.chips).map(function(x){ return '<button type="button" aria-pressed="' + (x === state.chip) + '" data-chip="' + x + '">' + x + '</button>'; }).join('') : '';
    $('span', count).textContent = (state.region === 'all' ? '' : REGIONS[state.region].name + ' · ') + (state.chip === '전체' ? c.label : c.label + ' ' + state.chip) + ' ' + hit.length + '건';
    reset.hidden = !dirty;
    list.innerHTML = hit.map(function(it, i){
      return '<article class="row rv" style="--i:' + Math.min(i, 3) + '"><span class="no num" aria-hidden="true">' + pad2(it.no) + '</span><div class="plate">' + drawing(it) + '</div>'
        + '<div class="txt"><h3>' + it.title + '</h3><p class="meta">' + it.area + '<br>' + it.points.slice(0, 2).join(', ') + '</p></div>'
        + '<p class="price">' + priceHTML(it) + '</p>' + ARROW
        + '<button type="button" class="hit" data-open="' + it.id + '" aria-label="' + it.title + ' 상세 보기"></button></article>';
    }).join('');
    $('#list-note').hidden = !hit.length;
    reveal(list);
    if (dir) slide($('#list-panel'), dir);
  }
  chips.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    state.chip = b.dataset.chip; paintList(1);
    var n = $('[data-chip="' + state.chip + '"]', chips); if (n) n.focus({ preventScroll:true });
  });
  q.addEventListener('input', function(){ state.q = q.value; paintList(); });
  $('#search').addEventListener('submit', function(e){ e.preventDefault(); q.blur(); });
  function resetAll(){
    state.chip = '전체'; state.q = q.value = '';
    if (state.region !== 'all') { state.region = 'all'; setRegionTab('all', true); rv.innerHTML = regionHTML('all'); reveal(rv); }
    paintList(-1);
  }
  reset.addEventListener('click', resetAll); $('#empty-reset').addEventListener('click', resetAll);

  var setCatTab = tabs($('#cat-tabs'), function(id, dir){
    state.cat = id; state.chip = '전체'; state.q = q.value = '';
    if (state.region !== 'all') { state.region = 'all'; setRegionTab('all', true); rv.innerHTML = regionHTML('all'); reveal(rv); }
    paintList(dir);
  });
  setRegionTab = tabs($('#region-tabs'), showRegion);
  rv.innerHTML = regionHTML('all');
  paintList();

  /* ---------- 7) 상세 시트 ---------- */
  var sheet = $('#sheet');
  list.addEventListener('click', function(e){
    var b = e.target.closest('[data-open]'); if (!b) return;
    var it = BY[b.dataset.open], p = it.price;
    $('.plate', sheet).innerHTML = drawing(it, true);
    $('h2', sheet).textContent = it.title;
    $('.kind', sheet).textContent = [REGIONS[it.region].name, REGIONS[it.region].name.indexOf(it.type) > -1 ? '' : it.type, it.dealLabel || p.kind].filter(Boolean).join(' · ');
    $('.sum', sheet).innerHTML = p.kind === '월세'
      ? '<div><dt>보증금</dt><dd>' + p.deposit + '</dd></div><div><dt>월세</dt><dd>' + p.monthly + '</dd></div>'
      : '<div><dt>' + p.kind + '가</dt><dd>' + p.deposit + '</dd></div>';
    $('.say', sheet).textContent = it.note;
    $('.pts', sheet).textContent = it.points.join(', ');
    $('.dl', sheet).innerHTML = it.specs.map(function(s){ return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>'; }).join('');
    $('[data-copy]', sheet).dataset.copy = '안녕하세요, 신소장 부동산에 "' + it.title + '" (' + priceText(p) + ') 매물 상담을 요청합니다. 현장 확인 가능한 일정을 안내해 주세요.';
    var nv = $('.nv', sheet); nv.hidden = !it.naver; if (it.naver) nv.href = it.naver;
    sheet.showModal(); sheet.scrollTop = 0;
  });
  $$('dialog').forEach(function(d){
    d.addEventListener('click', function(e){ if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  });
  $('.menu-btn').addEventListener('click', function(){ $('#menu').showModal(); });

  /* ---------- 8) 체크리스트 (이 기기에 저장) ---------- */
  $$('.chk').forEach(function(b){
    var k = PAGE.storage + 'check.' + b.dataset.check;
    b.setAttribute('aria-pressed', load(k, '0') === '1');
    b.addEventListener('click', function(){
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on); save(k, on ? '1' : '0');
    });
  });

  /* ---------- 9) 맞춤 문의 + 문구 복사 ---------- */
  var groups = $$('.ask'), msg = $('#msg');
  function paintMsg(){
    var v = groups.map(function(g){ return $('[aria-pressed=true]', g).textContent; });
    msg.textContent = '안녕하세요, 신소장 부동산에 ' + v.join(' / ') + ' 조건으로 상담 요청합니다.';
    $('#inquiry [data-copy]').dataset.copy = msg.textContent;
  }
  groups.forEach(function(g){
    var k = PAGE.storage + 'inquiry.' + g.dataset.key, saved = load(k, ''), bs = $$('button', g);
    function set(b){ bs.forEach(function(x){ x.setAttribute('aria-pressed', x === b); }); }
    bs.forEach(function(b){
      if (b.textContent === saved) set(b);
      b.addEventListener('click', function(){ set(b); save(k, b.textContent); paintMsg(); });
    });
  });
  paintMsg();

  var toast = $('.toast'), timer;
  function say(t){ toast.textContent = t; toast.classList.add('on'); clearTimeout(timer); timer = setTimeout(function(){ toast.classList.remove('on'); }, 2600); }
  function manual(text){
    var d = $('#copy'), ta = $('textarea', d);
    ta.value = text; d.showModal(); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-copy]'); if (!b) return;
    var text = b.dataset.copy, open = $('dialog[open]');
    function ok(){ if (open && open.id !== 'copy') open.close(); say('상담 문구를 복사했습니다'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function(){ manual(text); });
    else manual(text);
  });

  reveal(document);
})();

/* 신소장 부동산 · 공통 동작 (config.js, data-*.js 다음에 불러옵니다) */
(function(){
  'use strict';
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ARROW = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M15 6l6 6-6 6"/></svg>';
  var pad2 = function(n){ return (n < 10 ? '0' : '') + n; };
  var CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var ROOT = (document.currentScript ? document.currentScript.src : '').replace(/assets\/site\.js.*$/, '');
  function esc(t){ return String(t).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  /* '1억 5,000만' -> 15000 (만원) */
  function man(t){
    t = String(t || '').replace(/[,\s원]/g, ''); var e = t.match(/([\d.]+)억/), m = t.replace(/^.*억/, '').match(/[\d.]+/);
    return Math.round((e ? +e[1] * 10000 : 0) + (m ? +m[0] : 0));
  }
  function won(m){ /* 만원 -> 표기 */
    var w = Math.round(m * 10000); if (w < 10000) return w.toLocaleString('ko-KR') + '원';
    var e = Math.floor(w / 1e8), k = Math.floor(w % 1e8 / 1e4), x = w % 1e4;
    return [e ? e + '억' : '', k ? k.toLocaleString('ko-KR') + '만' : '', x ? x.toLocaleString('ko-KR') : ''].filter(Boolean).join(' ') + '원';
  }
  /* 매물 사진: photos 배열, photo, img 가운데 있는 것을 씁니다 */
  function photosOf(it){
    return [].concat(it.photos || it.photo || it.img || []).filter(Boolean).map(function(p, i){
      var u = typeof p === 'string' ? p : p.src;
      return { src: /^(https?:)?\/\//.test(u) ? u : ROOT + u.replace(/^\/+/, ''), alt: p.alt || it.title + ' 사진 ' + (i + 1) };
    });
  }
  /* 화면의 분류 탭은 여기서 정합니다. 데이터 파일은 기존 구조 그대로 두어 자동 동기화와 충돌하지 않습니다. */
  if (PAGE.id === 'commercial') {
    PAGE.categories = [
      { id:'all', label:'전체', types:['공장','창고','상가'], chips:[], panel:'factory' },
      { id:'factory', label:'공장', types:['공장'], chips:[], panel:'factory' },
      { id:'warehouse', label:'창고', types:['창고'], chips:[], panel:'factory' },
      { id:'store', label:'상가', types:['상가'], chips:[], panel:'store' }
    ];
    PAGE.regionCategory = { jingeon:'all', wabu:'all', onam:'all', misa:'store' };
  }

  /* 영상 ID 또는 유튜브 주소 -> { id, short, title } (알 수 없는 주소는 null) */
  function tube(v){
    if (!v) return null;
    var raw = typeof v === 'string' ? v : v.id || v.url || '', part = raw.split('|'), u = part[0].trim();
    var m = u.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|(shorts)\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/);
    if (!m) m = u.match(/^(?:(shorts)\/)?([\w-]{11})$/);
    return m ? { id:m[2], short:!!m[1], title:(v.title || part[1] || '').trim() } : null;
  }
  function frame(v, name){
    return '<button type="button" class="frame' + (v.short ? ' short' : '') + '" data-yt="' + v.id + '" aria-label="' + esc(name) + ' 재생"><span><img src="https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg" alt="" loading="lazy" decoding="async"></span></button>';
  }
  function load(k, d){ try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function save(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- 1) 주소: OFFICE_ADDRESS 하나로 화면과 JSON-LD를 함께 갱신 ---------- */
  $$('[data-address]').forEach(function(el){ el.textContent = OFFICE_ADDRESS; });
  $$('[data-copy-address]').forEach(function(el){ el.dataset.copy = OFFICE_ADDRESS; });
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
      var cat = data['@graph'].filter(function(g){ return g['@type'] === 'OfferCatalog'; })[0];
      if (cat && LISTINGS.length) {
        cat.numberOfItems = LISTINGS.length;
        cat.itemListElement = LISTINGS.map(function(it){
          var p = it.price, rent = p.kind === '월세', o = {
            '@type':'Offer', name:it.title, category:it.type, description:[priceText(p), it.area, it.note].join(' · '), availability:'https://schema.org/InStock',
            businessFunction:'http://purl.org/goodrelations/v1#' + (p.kind === '매매' ? 'Sell' : 'LeaseOut'), priceCurrency:'KRW',
            areaServed: /^wabu|^jingeon|^onam/.test(it.region) ? '경기도 남양주시' : '경기도 하남시', seller:{ '@id':'http://shinsojang3657.com/#organization' }
          };
          if (rent) o.priceSpecification = [{ '@type':'UnitPriceSpecification', name:'월세', price:man(p.monthly) * 10000, priceCurrency:'KRW', unitCode:'MON' }, { '@type':'PriceSpecification', name:'보증금', price:man(p.deposit) * 10000, priceCurrency:'KRW' }];
          else o.price = man(p.deposit) * 10000;
          var ph = photosOf(it); if (ph.length) o.image = ph.map(function(x){ return x.src; });
          return o;
        });
      }
      node.textContent = JSON.stringify(data);
    } catch (e) {}
  })();

  /* ---------- 2) 스크롤: 진행바, 히어로 시차, 도면 드로잉 (rAF 한 번에 처리) ---------- */
  var bar = $('.progress'), hero = $('.hero'), stage = $('.hero-stage'), traces = $$('.trace'), draws = $$('[data-draw]'), tick = false, page = 0, heroH = 1;
  var visible = new Set(draws);
  function measure(){ page = document.documentElement.scrollHeight - innerHeight; heroH = hero.offsetHeight; ask(); }
  function paint(){
    tick = false; var y = scrollY;
    var ds = []; if (!CALM) visible.forEach(function(el){ ds.push([el, Math.max(0, Math.min(1, (innerHeight * .94 - el.getBoundingClientRect().top) / (innerHeight * .62))).toFixed(2)]); });
    bar.style.transform = 'scaleX(' + (page > 0 ? Math.min(1, y / page) : 0) + ')';
    document.documentElement.classList.toggle('past', y > heroH * .6);
    if (CALM) return;
    if (y < heroH) { var p = y / heroH; stage.style.translate = '0 ' + (p * (innerWidth > 860 ? 90 : 60)).toFixed(1) + 'px'; traces.forEach(function(t){ t.style.opacity = (1 - p * .75).toFixed(2); }); }
    ds.forEach(function(x){ if (x[0]._d !== x[1]) x[0].style.setProperty('--d', x[0]._d = x[1]); });
  }
  function ask(){ if (!tick) { tick = true; requestAnimationFrame(paint); } }
  addEventListener('scroll', ask, { passive:true }); addEventListener('resize', measure);
  if (window.ResizeObserver) new ResizeObserver(measure).observe(document.body);
  if (window.IntersectionObserver) { var near = new IntersectionObserver(function(es){ es.forEach(function(e){ visible[e.isIntersecting ? 'add' : 'delete'](e.target); }); ask(); }, { rootMargin:'20% 0px' }); draws.forEach(function(d){ near.observe(d); }); }
  measure();

  /* 섹션 제목을 단어로 나눠 마스크 리빌 */
  $$('h2.mk').forEach(function(h){
    h.innerHTML = h.textContent.trim().split(/\s+/).map(function(w, i){ return '<span class="w"><span style="--w:' + i + '">' + esc(w) + '</span></span>'; }).join(' ');
  });
  function countUp(el){
    var to = +el.textContent, t0; if (CALM || !to) return;
    el.textContent = 0;
    requestAnimationFrame(function step(t){ t0 = t0 || t; var k = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); });
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function(es){
    es.forEach(function(e){
      if (!e.isIntersecting) return;
      io.unobserve(e.target); e.target.classList.add('in');
      if (e.target.hasAttribute('data-count')) countUp(e.target);
    });
  }, { rootMargin:'0px 0px -7% 0px' }) : null;
  function reveal(root){ $$('.rv:not(.in),.mk:not(.in),[data-count]:not(.in)', root).forEach(function(el){ io ? io.observe(el) : el.classList.add('in'); }); }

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
      + '<text class="d-t" x="' + (x + w + 27) + '" y="' + (mid + 5).toFixed(2) + '">' + band + '</text>';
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

  /* ---------- 5-1) 단면·입면 도면 ---------- */
  var floors = $('#floors');
  if (floors) (function(){
    var N = 24, h = 14, y0 = 400, x = 470, w = 260, g = '', bands = [['고층', 16, 24], ['중층', 8, 16], ['저층', 0, 8]];
    function p(d, c){ return '<path class="ln' + (c || '') + '" pathLength="1" d="' + d + '"/>'; }
    bands.forEach(function(b){
      var top = y0 - b[2] * h, d = '', win = '';
      for (var f = b[1]; f < b[2]; f++) { d += 'M' + x + ' ' + (y0 - f * h) + 'h' + w; for (var k = 0; k < 10; k++) if ((f * 7 + k * 5) % 11 < 4) win += '<rect class="win" x="' + (x + 4 + k * 26) + '" y="' + (y0 - f * h - 11) + '" width="18" height="8"/>'; }
      g += '<g data-part="' + b[0] + '"><rect class="ar" x="' + x + '" y="' + top + '" width="' + w + '" height="' + 8 * h + '"/>' + win + p(d, ' thin') + p('M' + x + ' ' + (y0 - b[1] * h) + 'V' + top + 'h' + w + 'V' + (y0 - b[1] * h)) + p('M' + (x - 60) + ' ' + (y0 - b[1] * h) + 'V' + top + 'M' + (x - 70) + ' ' + top + 'h20M' + (x - 70) + ' ' + (y0 - b[1] * h) + 'h20') + '</g>';
    });
    $('#elev').innerHTML = '<svg viewBox="0 50 1200 385" aria-hidden="true">' + p('M0 400H1200M0 412h1200M60 424h180M300 424h260M700 424h120M900 424h240', ' thin') + p('M120 400V250h190v150M120 280h190M120 310h190M120 340h190M120 370h190M800 400V170h170v230M800 200h170M800 230h170M800 260h170M800 290h170M800 320h170M800 350h170M800 380h170M1010 400V300h130v100', ' thin') + g + '</svg>';
    floors.innerHTML = bands.map(function(b){ return '<button type="button" data-for="' + b[0] + '" aria-pressed="false">' + b[0] + '<sup></sup></button>'; }).join('');
  })();
  function paintFloors(){
    if (!floors) return;
    $$('button', floors).forEach(function(b){
      b.setAttribute('aria-pressed', state.floor === b.dataset.for);
      $('sup', b).textContent = LISTINGS.filter(function(it){ return it.floor === b.dataset.for; }).length;
    });
    $$('#elev [data-part]').forEach(function(p){ p.classList.toggle('on', p.dataset.part === state.floor); });
  }
  (function(){
    var box = $('.cut'); if (!box) return;
    var text = $('.part-text', box);
    function on(id){ $$('[data-part]', box).forEach(function(p){ p.classList.toggle('on', p.dataset.part === id); }); }
    function choose(id, click){
      if (floors) { if (!click) return; state.floor = state.floor === id ? '' : id; if (!inCat(catOf(state.cat)).length) { state.cat = PAGE.categories[0].id; setCatTab(state.cat, true); } paintList(1); $('#listings').scrollIntoView({ behavior: CALM ? 'auto' : 'smooth' }); return; }
      $$('.parts button', box).forEach(function(b){ var me = b.dataset.for === id; b.setAttribute('aria-pressed', me); if (me) text.textContent = b.dataset.text; }); on(id);
    }
    box.addEventListener('click', function(e){ var b = e.target.closest('[data-for],[data-part]'); if (b) choose(b.dataset.for || b.dataset.part, true); });
    box.addEventListener('pointerover', function(e){ if (e.pointerType !== 'mouse') return; var b = e.target.closest('[data-for],[data-part]'); if (!b) return; if (floors) on(b.dataset.for || b.dataset.part); else choose(b.dataset.for || b.dataset.part); });
    if (floors) box.addEventListener('pointerleave', function(){ on(state.floor); }); else on('power');
  })();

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
    state.money = ''; paintList();
  }
  rv.addEventListener('click', function(e){
    var b = e.target.closest('[data-region]'); if (b) { setRegionTab(b.dataset.region); $('#region-tabs [aria-selected=true]').focus({ preventScroll:true }); }
  });

  /* ---------- 6) 매물 ---------- */
  var RES = PAGE.id === 'residential';
  var state = { region:'all', cat:PAGE.categories[0].id, chip:'전체', q:'', rg:'', money:'', floor:'', sort:'' };
  var list = $('#rows'), chips = $('#chips'), count = $('#count'), tools = $('#tools'), empty = $('#empty'), reset = $('#reset'), q = $('#q'), picks = $('#picks');
  var norm = function(s){ return s.toLowerCase().replace(/[\s,]+/g, ''); };
  var BY = {};
  LISTINGS.forEach(function(it, i){
    BY[it.id] = it; it.no = i + 1;
    var r = REGIONS[it.region];
    it.key = norm([it.title, it.type, it.deal || '', it.dealLabel || '', r.name, r.desc, it.area, it.points.join(' '), it.note, it.specs.map(function(s){ return s.join(' '); }).join(' ')].join(' '));
    it.rent = man(it.price.monthly); it.sum = man(it.price.deposit) + it.rent * 100;
    it.size = toNum(spec(it, '연면적') || (it.area.match(/전용\s*([\d.,]+)/) || [])[1] || 0);
    it.floor = ((spec(it, '층·규모') || '').match(/(고층|중층|저층)/) || [])[1] || '';
  });
  $$('#cat-tabs button').forEach(function(b){ $('sup', b).textContent = inCat(catOf(b.dataset.id)).length; });
  $$('[data-total]').forEach(function(el){ el.textContent = LISTINGS.length; });

  /* 스펙 바: 데이터에 있는 값만 씁니다. 없는 항목은 '상담 때 확인'으로 둡니다. */
  function bar4(it){
    var none = ''; function clean(v){ return String(v || none).replace(/\([^)]*\)/g, '').trim(); }
    if (RES) return [['전용면적', it.size ? it.size.toFixed(2) + '㎡' : none], ['층 구분', it.floor], ['향·구조', clean(spec(it, '향·구조'))], ['입주', clean(spec(it, '입주가능일'))]];
    var way = spec(it, '차량진입') || spec(it, '차량 진입') || it.points.filter(function(p){ return /차량|상하차/.test(p); })[0];
    return [['연면적', spec(it, '연면적')], ['대지면적', spec(it, '대지면적')], ['층고', spec(it, '층고') || spec(it, '처마높이')], ['차량 진입', way]];
  }
  function specHTML(it){ return bar4(it).map(function(s){ return '<div><dt>' + s[0] + '</dt><dd' + (s[1] ? '>' + s[1] : ' class="ask-us">상담 때 확인') + '</dd></div>'; }).join(''); }
  function priceHTML(it){
    var p = it.price;
    if (p.kind === '월세') return '<small>보증금</small>' + p.deposit + ' <small style="margin-left:10px">월세</small>' + p.monthly;
    return '<small>' + p.kind + '</small>' + p.deposit;
  }
  function plateHTML(it, big){ var p = photosOf(it)[0]; return p ? '<img src="' + esc(p.src) + '" alt="' + esc(p.alt) + '" loading="lazy" decoding="async">' : drawing(it, big); }

  var MONEY = { a:['월 300만 이하', function(n){ return n <= 300; }], b:['월 300만~800만', function(n){ return n > 300 && n <= 800; }], c:['월 800만 초과', function(n){ return n > 800; }] };
  var SORT = RES ? { price:['금액 낮은 순', function(a, b){ return a.sum - b.sum; }], size:['전용면적 넓은 순', function(a, b){ return b.size - a.size; }] }
    : { rent:['월세 낮은 순', function(a, b){ return a.rent - b.rent; }], size:['연면적 넓은 순', function(a, b){ return b.size - a.size; }], land:['대지 넓은 순', function(a, b){ return toNum(spec(b, '대지면적')) - toNum(spec(a, '대지면적')); }] };
  (function(){
    function sel(key, label, opts){ return '<span class="pick"><select data-pick="' + key + '" aria-label="' + label + '">' + opts.map(function(o){ return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select></span>'; }
    var from = function(o){ return Object.keys(o).map(function(k){ return [k, o[k][0]]; }); };
    var regs = REGION_ORDER.map(function(k){ return [k, REGIONS[k].name]; });
    picks.innerHTML = sel('rg', '권역', [['', '권역 전체']].concat(regs))
      + (RES ? sel('floor', '층 구분', [['', '층 전체'], ['고층', '고층'], ['중층', '중층'], ['저층', '저층']]) : sel('money', '금액대', [['', '금액대 전체']].concat(from(MONEY))))
      + sel('sort', '정렬', [['', '기본 순서']].concat(from(SORT)));
  })();
  function syncPicks(){ $$('select', picks).forEach(function(s){ s.value = s.dataset.pick === 'rg' && PAGE.regionFilters ? (state.region === 'all' ? '' : state.region) : state[s.dataset.pick]; }); }
  picks.addEventListener('change', function(e){
    var s = e.target, k = s.dataset.pick;
    if (k === 'rg' && PAGE.regionFilters) { var cat = state.cat, id = s.value || 'all'; state.region = id; setRegionTab(id, true); rv.innerHTML = regionHTML(id); reveal(rv); state.cat = cat; }
    else state[k] = s.value;
    paintList(1);
  });

  function range(a, f){ var lo = Math.min.apply(0, a), hi = Math.max.apply(0, a); return lo === hi ? f(lo) : f(lo) + '~' + f(hi); }
  function statsHTML(hit){
    if (!hit.length) return '';
    var o = [], n = function(x){ return x.toLocaleString('ko-KR', { maximumFractionDigits:1 }); };
    o.push(['면적 (' + (RES ? '전용' : '연면적') + ')', range(hit.map(function(i){ return i.size; }), n) + '㎡']);
    ['매매', '전세'].forEach(function(k){ var h = hit.filter(function(i){ return i.price.kind === k; }); if (h.length) o.push([k, range(h.map(function(i){ return man(i.price.deposit); }), function(v){ return won(v).replace('원', ''); })]); });
    var m = hit.filter(function(i){ return i.rent; }); if (m.length) o.push(['월세', range(m.map(function(i){ return i.rent; }), n) + '만']);
    return o.map(function(x){ return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('');
  }
  function paintList(dir){
    var c = catOf(state.cat), all = inCat(c), k = norm(state.q);
    var hit = all.filter(function(it){
      return (state.region === 'all' || it.region === state.region) && (!state.rg || it.region === state.rg) && (state.chip === '전체' || it[c.chipKey] === state.chip)
        && (!state.floor || it.floor === state.floor) && (!state.money || (it.rent && MONEY[state.money][1](it.rent))) && (!k || it.key.indexOf(k) > -1);
    });
    if (state.sort) hit = hit.slice().sort(SORT[state.sort][1]);
    var dirty = state.region !== 'all' || state.chip !== '전체' || k || state.rg || state.floor || state.money;
    $$('.concierge[data-cat]').forEach(function(el){ el.hidden = all.length > 0 || el.dataset.cat !== (c.panel || c.id); });
    tools.hidden = count.hidden = !all.length;
    empty.hidden = !all.length || hit.length > 0;
    chips.innerHTML = c.chips.length ? ['전체'].concat(c.chips).map(function(x){ return '<button type="button" aria-pressed="' + (x === state.chip) + '" data-chip="' + x + '">' + x + '</button>'; }).join('') : '';
    chips.hidden = !c.chips.length; syncPicks(); paintFloors();
    $('span', count).textContent = '매물 ' + hit.length + '건';
    reset.hidden = !dirty;
    var st = $('#stats'); st.hidden = !hit.length; st.innerHTML = statsHTML(hit);
    list.innerHTML = hit.map(function(it, i){
      return '<article class="card rv" style="--i:' + Math.min(i, 2) + '"><div class="plate">' + plateHTML(it) + '</div>'
        + '<div class="txt"><p class="tag"><span class="num" aria-hidden="true">' + pad2(it.no) + '</span>' + [it.type, it.dealLabel || it.price.kind].join(' · ') + '</p><h3>' + it.title + '</h3>'
        + '<p class="price">' + priceHTML(it) + '</p><p class="meta">' + it.points.slice(0, 3).join(', ') + '</p>'
        + '<button type="button" class="add" data-cmp="' + it.id + '" aria-pressed="' + (picked.indexOf(it.id) > -1) + '" aria-label="' + it.title + ' 비교 담기"><i aria-hidden="true"></i>비교 담기</button></div>'
        + '<dl class="spec">' + specHTML(it) + '</dl>'
        + '<button type="button" class="hit" data-open="' + it.id + '" aria-label="' + it.title + ' 상세 보기"></button></article>';
    }).join('');
    $('#list-note').hidden = !hit.length;
    reveal(list);
    if (dir) slide($('#list-panel'), dir);
  }
  /* 비교 담기 (이 탭에만 저장) */
  var tray = $('#tray'), CK = 'shin.compare.' + PAGE.id, picked = [];
  try { picked = JSON.parse(sessionStorage.getItem(CK) || '[]').filter(function(id){ return BY[id]; }).slice(0, 3); } catch (e) {}
  function paintTray(){
    try { sessionStorage.setItem(CK, JSON.stringify(picked)); } catch (e) {}
    tray.hidden = !picked.length; document.documentElement.classList.toggle('has-tray', !!picked.length);
    $('#tray-n').textContent = picked.length; $('#tray-open').disabled = picked.length < 2;
    $('#tray-list').innerHTML = picked.map(function(id){ return '<li><span>' + BY[id].title + '</span><button type="button" data-drop="' + id + '" aria-label="' + BY[id].title + ' 빼기">×</button></li>'; }).join('');
    $$('[data-cmp]').forEach(function(b){ var on = picked.indexOf(b.dataset.cmp) > -1; b.setAttribute('aria-pressed', on); if (b.classList.contains('btn')) b.textContent = on ? '비교에서 빼기' : '비교 담기'; });
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-cmp],[data-drop]'); if (!b) return;
    var id = b.dataset.cmp || b.dataset.drop, i = picked.indexOf(id);
    if (i > -1) picked.splice(i, 1); else if (picked.length > 2) return say('비교는 세 건까지 담을 수 있습니다'); else { picked.push(id); say(picked.length < 2 ? '비교에 담았습니다. 한 건 더 담아 보세요' : '비교에 담았습니다'); }
    paintTray();
  });
  $('#tray-clear').addEventListener('click', function(){ picked = []; paintTray(); });
  $('#tray-open').addEventListener('click', function(){
    var its = picked.map(function(id){ return BY[id]; }), keys = [], t = $('#cmp table');
    its.forEach(function(it){ it.specs.forEach(function(s){ if (keys.indexOf(s[0]) < 0) keys.push(s[0]); }); });
    if (!RES) ['층고', '차량 진입'].forEach(function(k){ if (keys.indexOf(k) < 0) keys.splice(k === '층고' ? 2 : 3, 0, k); });
    function line(k, f, c){ return '<tr' + (c ? ' class="' + c + '"' : '') + '><th scope="row">' + k + '</th>' + its.map(function(it){ return '<td>' + (f(it) || '상담 때 확인') + '</td>'; }).join('') + '</tr>'; }
    t.style.setProperty('--n', its.length);
    t.innerHTML = '<colgroup><col>' + its.map(function(){ return '<col>'; }).join('') + '</colgroup><thead><tr><td></td>' + its.map(function(it){ return '<th scope="col"><div class="plate">' + plateHTML(it) + '</div>' + it.title + '</th>'; }).join('') + '</tr></thead><tbody>'
      + line('가격', function(it){ return priceText(it.price); }, 'price')
      + keys.map(function(k){ return line(k, function(it){ var s = spec(it, k); if (s) return s; var x = bar4(it).filter(function(r){ return r[0] === k; })[0]; return x ? x[1] : (RES ? '표기 없음' : ''); }); }).join('') + '</tbody>';
    $('#cmp').showModal();
  });

  chips.addEventListener('click', function(e){
    var b = e.target.closest('button'); if (!b) return;
    state.chip = b.dataset.chip; paintList(1);
    var n = $('[data-chip="' + state.chip + '"]', chips); if (n) n.focus({ preventScroll:true });
  });
  q.addEventListener('input', function(){ state.q = q.value; paintList(); });
  $('#search').addEventListener('submit', function(e){ e.preventDefault(); q.blur(); });
  function resetAll(){
    state.chip = '전체'; state.q = q.value = ''; state.rg = state.money = state.floor = '';
    if (state.region !== 'all') { state.region = 'all'; setRegionTab('all', true); rv.innerHTML = regionHTML('all'); reveal(rv); }
    paintList(-1);
  }
  reset.addEventListener('click', resetAll); $('#empty-reset').addEventListener('click', resetAll);

  var setCatTab = tabs($('#cat-tabs'), function(id, dir){
    state.cat = id; state.chip = '전체'; state.q = q.value = ''; state.rg = state.money = state.floor = '';
    if (state.region !== 'all') { state.region = 'all'; setRegionTab('all', true); rv.innerHTML = regionHTML('all'); reveal(rv); }
    paintList(dir);
  });
  setRegionTab = tabs($('#region-tabs'), showRegion);
  rv.innerHTML = regionHTML('all');
  paintList(); paintTray();

  /* ---------- 7) 상세 드로어: 사진 갤러리, 영상, 상담 연결 ---------- */
  var sheet = $('#sheet'), now = null, shots = [], at = 0;
  list.addEventListener('click', function(e){
    var b = e.target.closest('[data-open]'); if (!b) return;
    var it = now = BY[b.dataset.open], p = it.price, v = tube(it.video); shots = photosOf(it);
    $('.gal', sheet).innerHTML = shots.length
      ? '<div class="gal-track" tabindex="0" role="region" aria-label="매물 사진">' + shots.map(function(s, i){ return '<button type="button" data-shot="' + i + '" aria-label="사진 ' + (i + 1) + ' 크게 보기"><img src="' + esc(s.src) + '" alt="' + esc(s.alt) + '"' + (i ? ' loading="lazy"' : '') + '></button>'; }).join('') + '</div><span class="gal-n num" aria-hidden="true">1 / ' + shots.length + '</span>'
      : '<div class="plate">' + drawing(it, true) + '</div>';
    var tr = $('.gal-track', sheet); if (tr) tr.addEventListener('scroll', function(){ $('.gal-n', sheet).textContent = Math.round(tr.scrollLeft / tr.clientWidth) + 1 + ' / ' + shots.length; }, { passive:true });
    $('h2', sheet).textContent = it.title;
    $('.kind', sheet).textContent = [REGIONS[it.region].name, REGIONS[it.region].name.indexOf(it.type) > -1 ? '' : it.type, it.dealLabel || p.kind].filter(Boolean).join(' · ');
    $('.sum', sheet).innerHTML = p.kind === '월세'
      ? '<div><dt>보증금</dt><dd>' + p.deposit + '</dd></div><div><dt>월세</dt><dd>' + p.monthly + '</dd></div>'
      : '<div><dt>' + p.kind + '가</dt><dd>' + p.deposit + '</dd></div>';
    $('.spec', sheet).innerHTML = specHTML(it);
    $('.say', sheet).textContent = it.note;
    $('.pts', sheet).textContent = it.points.join(', ');
    $('.vid', sheet).hidden = !v; $('.vid-box', sheet).innerHTML = v ? frame(v, it.title + ' 현장 영상') : '';
    $('.dl', sheet).innerHTML = it.specs.map(function(s){ return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>'; }).join('');
    $('[data-cmp]', sheet).dataset.cmp = it.id; paintTray();
    $('#to-calc').hidden = !calcFill;
    var nv = $('.nv', sheet); nv.hidden = !it.naver; if (it.naver) nv.href = it.naver;
    sheet.showModal(); sheet.scrollTop = 0;
  });
  sheet.addEventListener('close', function(){ $('.vid-box', sheet).innerHTML = ''; });

  var lbox = $('#lbox');
  function showShot(i){ at = (i + shots.length) % shots.length; var im = $('img', lbox); im.src = shots[at].src; im.alt = shots[at].alt; $('p', lbox).textContent = at + 1 + ' / ' + shots.length; $$('.nav', lbox).forEach(function(n){ n.hidden = shots.length < 2; }); }
  sheet.addEventListener('click', function(e){ var b = e.target.closest('[data-shot]'); if (b) { showShot(+b.dataset.shot); lbox.showModal(); } });
  lbox.addEventListener('click', function(e){ var b = e.target.closest('[data-step]'); if (b) showShot(at + +b.dataset.step); });
  lbox.addEventListener('keydown', function(e){ if (e.key === 'ArrowRight') showShot(at + 1); if (e.key === 'ArrowLeft') showShot(at - 1); });
  var tx = null;
  lbox.addEventListener('touchstart', function(e){ tx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive:true });
  lbox.addEventListener('touchend', function(e){ if (tx === null) return; var d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 45) showShot(at + (d < 0 ? 1 : -1)); });

  /* 영상: 누를 때만 유튜브 재생기를 불러옵니다 */
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-yt]'); if (!b) return;
    $$('.frame[data-on]').forEach(function(f){ f.outerHTML = f._back; });
    var d = document.createElement('div'); d.className = b.className; d.setAttribute('data-on', ''); d._back = b.outerHTML;
    d.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + b.dataset.yt + '?autoplay=1&playsinline=1&rel=0" title="' + esc(b.getAttribute('aria-label').replace(/ 재생$/, '')) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    b.replaceWith(d); $('iframe', d).focus();
  });
  (function(){
    var vs = (typeof YOUTUBE_TOURS === 'undefined' ? [] : YOUTUBE_TOURS).map(tube).filter(Boolean), reel = $('#reel'); if (!vs.length) return;
    reel.innerHTML = vs.map(function(v, i){ var n = v.title || (v.short ? '쇼츠 ' : '현장투어 ') + pad2(i + 1); return '<figure class="' + (v.short ? 'short' : '') + '">' + frame(v, n) + '<figcaption>' + esc(n) + '</figcaption></figure>'; }).join('');
    reel.hidden = false; $('#reel-empty').hidden = true; $('#reel-channel').hidden = false;
    var nav = $('#reel-nav'); function fit(){ nav.hidden = reel.scrollWidth <= reel.clientWidth + 4; } fit(); addEventListener('resize', fit);
    nav.addEventListener('click', function(e){ var b = e.target.closest('button'); if (b) reel.scrollBy({ left: b.dataset.dir * reel.clientWidth * .8, behavior: CALM ? 'auto' : 'smooth' }); });
  })();

  /* ---------- 7-1) 비용 계산 (아파트·오피스텔 페이지) ---------- */
  var calcFill = null;
  if ($('#cost')) (function(){
    var setCalc = tabs($('#calc-tabs'), function(id){ $('#calc-fee').hidden = id !== 'fee'; $('#calc-conv').hidden = id !== 'conv'; });
    var val = function(id){ return parseFloat($('#' + id).value.replace(/[^\d.]/g, '')) || 0; };
    $$('.rng').forEach(function(r){
      var n = $('.nb input', r), s = $('input[type=range]', r), d = r.dataset, dec = +d.dec || 0;
      s.min = d.min; s.max = d.max; s.step = d.step;
      function fmt(v){ return dec ? String(+v.toFixed(dec)) : Math.round(v).toLocaleString('ko-KR'); }
      r.set = function(v){ n.value = fmt(v); s.value = v; s.style.setProperty('--f', (s.value - s.min) / (s.max - s.min) * 100 + '%'); };
      s.addEventListener('input', function(){ r.set(+s.value); run(); });
      n.addEventListener('input', function(){ var v = parseFloat(n.value.replace(/[^\d.]/g, '')) || 0; s.value = v; s.style.setProperty('--f', (s.value - s.min) / (s.max - s.min) * 100 + '%'); run(); });
      n.addEventListener('change', function(){ r.set(parseFloat(n.value.replace(/[^\d.]/g, '')) || 0); run(); });
      r.set(parseFloat(n.value));
    });
    /* 경기도 중개보수 요율표 (금액 단위: 만원) [미만, 요율 ‰, 한도] */
    var SALE = [[5000, 6, 25], [20000, 5, 80], [90000, 4], [120000, 5], [150000, 6], [Infinity, 7]];
    var LEASE = [[5000, 5, 20], [10000, 4, 30], [60000, 3], [120000, 4], [150000, 5], [Infinity, 6]];
    function pickd(n){ return $('input[name=' + n + ']:checked').value; }
    function run(){
      var kind = pickd('kind'), deal = pickd('deal'), amt = val('fee-amt'), mon = deal === '월세' ? val('fee-mon') : 0, base = amt;
      $('#fee-rent').hidden = deal !== '월세'; $('#fee-lab').textContent = { 매매:'매매가', 전세:'전세금', 월세:'보증금' }[deal];
      if (deal === '월세') { base = amt + mon * 100; if (base < 5000) base = amt + mon * 70; }
      var row = kind === 'ot' ? [0, deal === '매매' ? 5 : 4] : (deal === '매매' ? SALE : LEASE).filter(function(r){ return base < r[0]; })[0];
      var fee = base * row[1] / 1000, capped = row[2] && fee > row[2]; if (capped) fee = row[2];
      $('#fee-out').textContent = won(fee);
      $('#fee-how').textContent = '거래금액 ' + won(base) + ' × ' + (row[1] / 10) + '%' + (capped ? ', 한도액 적용' : '');
      var j2w = pickd('dir') === 'j2w', dep = val('cv-dep'), rate = val('cv-rate');
      $('#cv-j').hidden = !j2w; $('#cv-m').hidden = j2w;
      if (j2w) { var gap = val('cv-jeonse') - dep; $('#cv-lab').textContent = '전환 월세'; $('#cv-out').textContent = gap < 0 ? '보증금이 더 큽니다' : '월 ' + won(gap * rate / 100 / 12); $('#cv-how').textContent = gap < 0 ? '월세 보증금을 전세금보다 낮게 맞춰 주세요.' : '전세금에서 보증금을 뺀 ' + won(gap) + ' × ' + rate + '% ÷ 12개월'; }
      else { var m = val('cv-mon'); $('#cv-lab').textContent = '전환 전세금'; $('#cv-out').textContent = rate ? won(dep + m * 12 / (rate / 100)) : '전환율을 넣어 주세요'; $('#cv-how').textContent = '보증금 ' + won(dep) + ' + 월세 ' + won(m) + ' × 12개월 ÷ ' + rate + '%'; }
    }
    $('#cost').addEventListener('change', run);
    $$('#cost form').forEach(function(f){ f.addEventListener('submit', function(e){ e.preventDefault(); }); });
    run();
    calcFill = function(it){
      function radio(n, v){ $('input[name=' + n + '][value="' + v + '"]').checked = true; }
      setCalc('fee'); radio('kind', it.type === '아파트' ? 'apt' : 'ot'); radio('deal', it.price.kind);
      $('#fee-amt').closest('.rng').set(man(it.price.deposit)); if (it.rent) $('#fee-rent').set(it.rent);
      if (it.price.kind === '전세') $('#cv-j').set(man(it.price.deposit));
      run();
    };
    $('#to-calc').addEventListener('click', function(){ calcFill(now); sheet.close(); $('#cost').scrollIntoView({ behavior: CALM ? 'auto' : 'smooth' }); });
  })();

  /* ---------- 7-2) 통합 상담 ---------- */
  var talk = $('#talk'), memo = $('#memo'), about = [];
  function talkText(){
    var m = memo.value.trim();
    return '안녕하세요, 신소장 부동산에 ' + (about.length ? about.map(function(it){ return '"' + it.title + '" (' + priceText(it.price) + ')'; }).join(', ') + ' 매물 상담을 요청합니다.' : groups.map(function(g){ return $('[aria-pressed=true]', g).textContent; }).join(' / ') + ' 조건으로 상담 요청합니다.') + (m ? ' ' + m : '');
  }
  function paintTalk(){
    var t = talkText(); $('#talk-msg').textContent = t; $('#copy-memo').dataset.copy = t;
    $('#way-sms').href = 'sms:01024813657?&body=' + encodeURIComponent(t);
  }
  function openTalk(items){
    about = items || []; $('#talk-about').textContent = about.length ? about.map(function(it){ return it.title; }).join(', ') : '매물을 고르지 않아도 상담할 수 있습니다';
    paintTalk(); if (!talk.open) talk.showModal(); talk.scrollTop = 0;
  }
  memo.addEventListener('input', paintTalk);
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-consult]'); if (b) return openTalk(b.dataset.consult === 'item' ? [now] : []);
    if (e.target.closest('#cmp-ask')) return openTalk(picked.map(function(id){ return BY[id]; }));
    if (e.target.closest('[data-carry]') && navigator.clipboard) navigator.clipboard.writeText(talkText()).then(function(){ say('상담 문구를 복사했습니다. 대화창에 붙여 넣어 주세요'); }, function(){});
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

  var toast = $('.toast'), timer, POP = 'showPopover' in HTMLElement.prototype;
  if (POP) toast.setAttribute('popover', 'manual');
  function say(t){
    clearTimeout(timer);
    if (POP) { if (toast.matches(':popover-open')) toast.hidePopover(); toast.showPopover(); } else { toast.style.opacity = 1; toast.style.transform = 'translate(-50%,0)'; }
    toast.textContent = t;
    timer = setTimeout(function(){ if (POP) toast.hidePopover(); else toast.removeAttribute('style'); }, 2600);
  }
  function manual(text){
    var d = $('#copy'), ta = $('textarea', d);
    ta.value = text; d.showModal(); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-copy]'); if (!b) return;
    var text = b.dataset.copy;
    function ok(){ say(b.dataset.say || '상담 문구를 복사했습니다'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function(){ manual(text); });
    else manual(text);
  });

  /* ---------- 10) 마우스 전용: 조명 이동, 커서 라벨, 자석 버튼 ---------- */
  if (!CALM && matchMedia('(hover:hover) and (pointer:fine)').matches) (function(){
    var c = document.createElement('div'); c.className = 'cur off'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<span></span>'; document.body.appendChild(c);
    var x = 0, y = 0, cx = 0, cy = 0, run = false, mag = null, box = null;
    function loop(){
      cx += (x - cx) * .22; cy += (y - cy) * .22; c.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      run = Math.abs(x - cx) + Math.abs(y - cy) > .3; if (run) requestAnimationFrame(loop);
    }
    function free(){ if (mag) mag.style.translate = ''; mag = null; }
    addEventListener('pointermove', function(e){
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      if (!document.documentElement.classList.contains('has-cur')) { cx = x; cy = y; document.documentElement.classList.add('has-cur'); }
      if (!run) { run = true; requestAnimationFrame(loop); }
      var t = e.target, inDlg = t.closest('dialog'), card = !inDlg && t.closest('.hit'), cta = !inDlg && t.closest('.btn,.cta>*,.top-ask');
      c.className = 'cur' + (inDlg ? ' off' : card ? ' view' : cta ? ' open' : ''); if (card || cta) c.firstChild.textContent = card ? 'VIEW' : 'OPEN ↗';
      var m = t.closest('.btn'); if (m !== mag) { free(); mag = m; box = m && m.getBoundingClientRect(); }
      if (mag) mag.style.translate = ((x - box.left - box.width / 2) * .14).toFixed(1) + 'px ' + ((y - box.top - box.height / 2) * .2).toFixed(1) + 'px';
      if (y < heroH - scrollY) { hero.style.setProperty('--mx', (x / innerWidth * 2 - 1).toFixed(3)); hero.style.setProperty('--my', (y / innerHeight * 2 - 1).toFixed(3)); }
    }, { passive:true });
    document.documentElement.addEventListener('pointerleave', function(){ c.classList.add('off'); free(); });
    addEventListener('scroll', free, { passive:true });
  })();

  reveal(document);
})();

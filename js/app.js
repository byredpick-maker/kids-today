/* 아이와 오늘 어디가지? — app
   정적 HTML/CSS/JS · 서버 없음 · localStorage 저장 */

(function () {
  'use strict';

  var STORE_KEY = 'kidsToday.v1';
  var DEFAULT_BASE = { lat: 37.653096, lng: 126.895559, name: '삼송역', user: false };

  var HEART_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>';

  var CHEV =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

  /* friends-transparent.png 스프라이트의 친구들 — 카드 8자리 순환 */
  var PEEKS = [
    { cls: 'p1', color: 'red' },      /* 1 아래 왼쪽 */
    { cls: 'p2', color: 'purple' },   /* 2 오른쪽 62% */
    { cls: 'p3', color: 'yellow' },   /* 3 위 가운데 */
    { cls: 'p4', color: 'green' },    /* 4 아래 가운데 */
    { cls: 'p5', color: 'red' },      /* 5 왼쪽 65% */
    { cls: 'p6', color: 'purple' },   /* 6 위 왼쪽 */
    { cls: 'p7', color: 'yellow' },   /* 7 오른쪽 34% */
    { cls: 'p8', color: 'green' }     /* 8 왼쪽 28% */
  ];

  /* 사람별 캐릭터 한 마리 (헤더·이름 옆에 같은 친구가 나온다) */
  var FRIEND_COLORS = ['red', 'purple', 'yellow', 'green'];
  var FRIEND_KEY = 'kidsToday.friend.v1';
  var friendPicked = null;

  var state = {
    view: 'explore',
    radius: 'all',
    base: Object.assign({}, DEFAULT_BASE),
    filters: { kind: 'all', fee: 'all', parking: false, age: 'all', day: '' },
    favorites: new Set(),
    visited: new Set(),
    reviews: {},
    userPlaces: [],
    photoDraft: null,
    tags: new Set()
  };

  var KIND_ICON = {
    '공원': '🌳', '산책': '🚶', '도서관': '📚', '박물관': '🏛',
    '카페': '☕', '식당': '🍜', '체험': '🎡', '쇼핑': '🛒', '실내': '🏠',
    '숙박': '🛏', '대관': '🎪'
  };
  var KIND_LABEL = { indoor: '실내', outdoor: '야외', stay: '숙박', rental: '대관' };
  var detailId = null;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ── 거리 계산 ── */
  function haversine(a, b) {
    var R = 6371;
    var toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad;
    var dLng = (b.lng - a.lng) * toRad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  function distOf(place) {
    return haversine(state.base, { lat: place.lat, lng: place.lng });
  }

  function fmtDist(km) {
    if (km < 1) {
      var m = Math.round(km * 1000 / 10) * 10;
      return (m < 10 ? 10 : m) + 'm';
    }
    if (km < 10) return km.toFixed(1) + 'km';
    return Math.round(km) + 'km';
  }

  function isOpenToday(place) {
    return (place.closedDays || []).indexOf(new Date().getDay()) === -1;
  }

  /* ── 저장 ── */
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      if (Array.isArray(raw.userPlaces)) state.userPlaces = raw.userPlaces.filter(function (p) { return p && p.id && p.name; });
      if (Array.isArray(raw.favorites)) state.favorites = new Set(raw.favorites);
      if (Array.isArray(raw.visited)) state.visited = new Set(raw.visited);
      if (raw.reviews && typeof raw.reviews === 'object') state.reviews = raw.reviews;
      if (raw.filters && typeof raw.filters === 'object') Object.assign(state.filters, raw.filters);
      if (raw.radius) state.radius = raw.radius;
      if (raw.base && raw.base.user && typeof raw.base.lat === 'number') state.base = raw.base;
    } catch (e) { /* 저장값이 깨졌으면 기본값으로 시작 */ }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        userPlaces: state.userPlaces,
        favorites: Array.from(state.favorites),
        visited: Array.from(state.visited),
        reviews: state.reviews,
        filters: state.filters,
        radius: state.radius,
        base: state.base
      }));
      return true;
    } catch (e) {
      toast('저장 공간이 부족해요. 백업 후 사진 수를 줄여 주세요.');
      return false;
    }
  }

  /* ── 토스트 ── */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  /* ── 시트 ── */
  function openSheet(id) {
    var wrap = document.getElementById(id);
    if (!wrap) return;
    clearTimeout(wrap._hideTimer);
    wrap.hidden = false;
    document.body.classList.add('sheet-open');
    requestAnimationFrame(function () { wrap.classList.add('open'); });
  }

  function closeSheet(id) {
    var wrap = document.getElementById(id);
    if (!wrap || wrap.hidden) return;
    wrap.classList.remove('open');
    wrap._hideTimer = setTimeout(function () { wrap.hidden = true; }, 240);
    if (!$$('.sheet-wrap').some(function (w) { return !w.hidden && w.id !== id; })) {
      document.body.classList.remove('sheet-open');
    }
  }

  function closeAllSheets() {
    $$('.sheet-wrap').forEach(function (w) { if (!w.hidden) closeSheet(w.id); });
  }

  /* ── 필터 ── */
  function filterCount() {
    var f = state.filters;
    return (f.kind !== 'all' ? 1 : 0) + (f.fee !== 'all' ? 1 : 0) +
      (f.parking ? 1 : 0) + (f.day !== '' ? 1 : 0) + (f.age !== 'all' ? 1 : 0);
  }

  function matches(place) {
    var f = state.filters;
    if (f.kind !== 'all' && place.kind !== f.kind) return false;
    if (f.fee !== 'all' && place.fee !== f.fee) return false;
    if (f.parking && !place.parking) return false;
    if (f.day !== '' && (place.closedDays || []).indexOf(Number(f.day)) !== -1) return false;
    if (f.age !== 'all' && (place.ages || []).indexOf(f.age) === -1) return false;
    return true;
  }

  function resetFilters() {
    state.filters = { kind: 'all', fee: 'all', parking: false, age: 'all', day: '' };
  }

  /* ── 카드 ── */
  /* ── 카드 친구 — 8자리 순환 (평평한 바닥을 테두리에 붙임) ── */
  function peekChar(i) {
    var at = PEEKS[((i % 8) + 8) % 8];
    return '<span class="peek ' + at.cls + '" aria-hidden="true"><span class="friend ' + at.color + '"></span></span>';
  }

  /* 카드 태그는 2개 고정 — 모자라면 공간·비용으로 채운다 */
  function cardTags(p) {
    var list = (p.tags || []).slice(0, 2);
    var fill = [KIND_LABEL[p.kind] || '야외', p.fee === 'free' ? '무료' : '유료'];
    fill.forEach(function (t) {
      if (list.length < 2 && list.indexOf(t) === -1) list.push(t);
    });
    return list;
  }

  function hashTags(tags, limit) {
    return (tags || []).slice(0, limit || 2).map(function (t) {
      return '<span>#' + esc(String(t).replace(/\s+/g, '')) + '</span>';
    }).join('');
  }

  function seedCard(p, i) {
    var fav = state.favorites.has(p.id);
    var tags = hashTags(cardTags(p), 2);
    var photo = p.photo
      ? '<img class="card-photo" src="' + esc(p.photo) + '" alt="' + esc(p.name) + ' 사진" loading="lazy">'
      : '<span class="card-photo photo-soon tone' + (i % 4) + '"><span class="friend ' + FRIEND_COLORS[i % 4] + '"></span><b>' + esc(p.photoLabel || p.name) + '</b><em>사진 준비 중</em></span>';
    return '<article class="place-card" data-card="' + esc(p.id) + '">' +
      '<button type="button" class="place-open" data-detail="' + esc(p.id) + '" aria-label="' + esc(p.name) + ' 자세히 보기">' +
        '<span class="photo-wrap">' + photo + (p.photo ? peekChar(i) : '') + '</span>' +
        '<span class="card-copy">' +
          '<span class="card-title">' + esc(p.name) + CHEV + '</span>' +
          (p.region ? '<span class="card-region">' + esc(p.region) + '</span>' : '') +
          (tags ? '<span class="tags">' + tags + '</span>' : '') +
          (p.photo ? '<span class="photo-note">공식 사진</span>' : '') +
        '</span>' +
      '</button>' +
      '<button type="button" class="heart' + (fav ? ' on' : '') + '" data-fav="' + esc(p.id) + '" aria-pressed="' + fav + '" aria-label="' + esc(p.name) + ' 찜하기">' + HEART_SVG + '</button>' +
      '</article>';
  }

  /* 사진이 있는 카드끼리만 8자리 순환을 이어 간다 (사진 없는 카드는 순번을 비우지 않음) */
  function renderCards(places) {
    var n = 0;
    return places.map(function (p, i) {
      var idx = p.photo ? n : i;
      if (p.photo) n += 1;
      return seedCard(p, idx);
    }).join('');
  }

  function mineCard(p, i) {
    var fav = state.favorites.has(p.id);
    var tags = hashTags(p.tags, 3);
    var photo = p.photo
      ? '<span class="photo-wrap"><img class="card-photo" src="' + esc(p.photo) + '" alt="' + esc(p.name) + ' 사진"></span>'
      : '<span class="photo-wrap"><span class="card-photo photo-empty-mini"><span class="friend purple"></span><span>내가 담은 곳</span></span></span>';
    var mapHref = 'https://map.kakao.com/link/search/' + encodeURIComponent(p.name + (p.region ? ' ' + p.region : ''));
    return '<article class="place-card mine-card" data-card="' + esc(p.id) + '">' +
      photo +
      '<span class="card-copy">' +
        '<span class="card-title">' + esc(p.name) + '</span>' +
        (p.region ? '<span class="card-region">' + esc(p.region) + '</span>' : '') +
        (p.memo ? '<span class="card-region memo-line">' + esc(p.memo) + '</span>' : '') +
        (tags ? '<span class="tags">' + tags + '</span>' : '') +
        '<span class="mine-links">' +
          '<a href="' + mapHref + '" target="_blank" rel="noopener">지도</a>' +
          '<button type="button" class="del" data-del="' + esc(p.id) + '">삭제</button>' +
        '</span>' +
      '</span>' +
      '<button type="button" class="heart' + (fav ? ' on' : '') + '" data-fav="' + esc(p.id) + '" aria-pressed="' + fav + '" aria-label="' + esc(p.name) + ' 찜하기">' + HEART_SVG + '</button>' +
      '</article>';
  }

  /* ── 렌더 ── */
  function renderExplore() {
    var all = (window.PLACES || []).map(function (p) {
      return Object.assign({}, p, { distance: distOf(p) });
    });
    var places = all.filter(function (p) {
      return state.radius === 'all' || p.distance <= Number(state.radius);
    }).filter(matches).sort(function (a, b) { return a.distance - b.distance; });

    $('#resultCount').textContent = places.length + '곳';

    var list = $('#exploreList');
    if (!places.length) {
      list.innerHTML = emptyExplore(all);
      return;
    }
    list.innerHTML = renderCards(places);
  }

  function emptyIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z"/></svg>';
  }

  function emptyExplore(all) {
    var matching = all.filter(matches).sort(function (a, b) { return a.distance - b.distance; });
    var nearest = matching[0];
    var radiusOn = state.radius !== 'all';
    var filtersOn = filterCount() > 0;
    var hint;
    if (radiusOn && nearest) {
      hint = '반경 ' + state.radius + 'km 밖에 ' + esc(nearest.name) + '(' + fmtDist(nearest.distance) + ')가 있어요.';
    } else if (radiusOn) {
      hint = '반경 ' + state.radius + 'km 안에는 조건에 맞는 곳이 아직 없어요.';
    } else if (filtersOn) {
      hint = '필터를 하나씩 풀면 더 많이 보여요.';
    } else {
      hint = '가까운 곳부터 채워볼게요.';
    }
    return '<div class="empty">' +
      '<div class="empty-ico">' + emptyIcon() + '</div>' +
      '<h3>조건에 맞는 곳이 없어요</h3>' +
      '<p>' + hint + '</p>' +
      '<button type="button" class="btn primary" data-empty-fix="' + (radiusOn ? 'radius' : filtersOn ? 'filters' : 'radius') + '">' +
      (radiusOn ? '반경 전체로 보기' : filtersOn ? '필터 초기화' : '반경 전체로 보기') +
      '</button></div>';
  }

  function renderSaved() {
    var seeds = (window.PLACES || []).filter(function (p) { return state.favorites.has(p.id); })
      .map(function (p) { return Object.assign({}, p, { distance: distOf(p) }); })
      .sort(function (a, b) { return a.distance - b.distance; });
    var mine = state.userPlaces.filter(function (p) { return state.favorites.has(p.id); });

    $('#savedCount').textContent = (seeds.length + mine.length) + '곳';

    var list = $('#savedList');
    if (!seeds.length && !mine.length) {
      list.innerHTML = '<div class="empty">' +
        '<div class="empty-ico">' + emptyIcon() + '</div>' +
        '<h3>아직 저장한 곳이 없어요</h3>' +
        '<p>마음에 드는 곳의 하트를 눌러두면<br>여기에 모여요.</p>' +
        '<button type="button" class="btn primary" data-go="explore">둘러보러 가기</button>' +
        '</div>';
      return;
    }
    list.innerHTML = mine.map(function (p) { return mineCard(p); }).join('') + renderCards(seeds);
  }

  function renderMine() {
    $('#mineCount').textContent = state.userPlaces.length + '곳';
    var list = $('#mineList');
    if (!state.userPlaces.length) {
      list.innerHTML = '<div class="empty">' +
        '<div class="empty-ico">' + emptyIcon() + '</div>' +
        '<h3>아직 담아둔 곳이 없어요</h3>' +
        '<p>가 보고 싶은 곳, 친구가 알려준 곳을<br>사진과 메모로 빠르게 담아두세요.</p>' +
        '<button type="button" class="btn primary" data-go="add">첫 장소 담기</button>' +
        '</div>';
      return;
    }
    list.innerHTML = state.userPlaces.map(function (p, i) { return mineCard(p, i); }).join('') +
      '<button type="button" class="add-more" data-go="add">＋ 새 장소 담기</button>';
  }

  function updateBadges() {
    var favEl = $('#favBadge'), mineEl = $('#mineBadge');
    if (favEl) {
      favEl.hidden = state.favorites.size === 0;
      favEl.textContent = state.favorites.size > 99 ? '99+' : String(state.favorites.size);
    }
    if (mineEl) {
      mineEl.hidden = state.userPlaces.length === 0;
      mineEl.textContent = state.userPlaces.length > 99 ? '99+' : String(state.userPlaces.length);
    }
  }

  /* ── 위치·반경 UI ── */
  function syncBase() {
    var isUser = !!state.base.user;
    $('#baseNote').textContent = isUser
      ? '내 위치 기준으로 가까운 순이에요.'
      : '위치 설정 후 가까운 순으로 보여드려요.';
    $('#locBaseText').textContent = isUser
      ? '지금은 내 위치 기준이에요.'
      : '지금은 삼송역 기준이에요.';
    $('#geoBtn').classList.remove('loading');
    $('#geoBtn2').classList.remove('loading');
  }

  function syncRadius() {
    $$('#radiusOpts [data-radius]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-radius') === String(state.radius));
    });
  }

  function syncFilters() {
    var f = state.filters;
    var count = filterCount();
    var badge = $('#filterCount');
    badge.hidden = count === 0;
    badge.textContent = String(count);

    $$('#filterSheet .options').forEach(function (group) {
      var key = group.getAttribute('data-group');
      $$('button', group).forEach(function (b) {
        var val = b.getAttribute('data-fv');
        var on = key === 'parking'
          ? String(f.parking ? '1' : '') === val
          : String(f[key] == null ? '' : f[key]) === val;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  }

  /* ── 화면 전환 ── */
  function switchView(view) {
    state.view = view;
    $$('.view').forEach(function (section) {
      section.classList.toggle('hidden', section.id !== 'view-' + view);
    });
    $$('.bottom-nav [data-view]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === view);
    });
    window.scrollTo(0, 0);
    if (view === 'explore') renderExplore();
    if (view === 'saved') renderSaved();
    if (view === 'mine') renderMine();
    updateBadges();
  }

  function highlightCard(id) {
    var el = document.querySelector('[data-card="' + id + '"]');
    if (!el) return;
    el.classList.add('flash');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function () { el.classList.remove('flash'); }, 1500);
  }

  /* ── 좋아요 ── */
  function toggleFav(id, btn) {
    var wasOn = state.favorites.has(id);
    if (wasOn) state.favorites.delete(id);
    else state.favorites.add(id);
    save();
    $$('[data-fav="' + id + '"]').forEach(function (b) {
      b.classList.toggle('on', !wasOn);
      b.setAttribute('aria-pressed', String(!wasOn));
      b.classList.add('pop');
      setTimeout(function () { b.classList.remove('pop'); }, 320);
    });
    if (btn) btn.classList.add('pop');
    updateBadges();
    if (state.view === 'saved') {
      setTimeout(function () { if (state.view === 'saved') renderSaved(); }, 180);
    }
  }

  /* ── 지도 링크 ── */
  function kakaoTo(p) {
    if (p.kakaoUrl) return p.kakaoUrl;
    return 'https://map.kakao.com/link/to/' + encodeURIComponent(p.name) + ',' + p.lat + ',' + p.lng;
  }

  function naverSearch(p) {
    return 'https://map.naver.com/p/search/' + encodeURIComponent(p.name + ' ' + (p.address || p.region || ''));
  }

  /* ── 상세 ── */
  function currentPlace() {
    return (window.PLACES || []).filter(function (x) { return x.id === detailId; })[0];
  }

  function reviewsOf(id) {
    var list = state.reviews[id];
    return Array.isArray(list) ? list : [];
  }

  /* 요약 칸 — 영업·휴무·요금·주차·나이를 2열로 묶는다 */
  function summaryGrid(p) {
    var cells = [
      ['영업', p.hoursShort || p.hours, 'wide'],
      ['휴무', p.closedText, ''],
      ['요금', p.feeShort, ''],
      ['주차', p.parkingShort, ''],
      ['나이', p.ageText, '']
    ];
    return '<div class="summary">' + cells.filter(function (c) { return c[1]; }).map(function (c) {
      return '<div class="sum' + (c[2] ? ' wide' : '') + '"><span class="sum-k">' + c[0] + '</span><span class="sum-v">' + esc(c[1]) + '</span></div>';
    }).join('') + '</div>';
  }

  /* 저장 카드식 3단 — 예약·꿀팁·코스 (없는 칸은 숨김) */
  function infoBlocks(p) {
    var out = '';
    if (p.booking) {
      out += '<section class="info-card book">' +
        '<h4>예약 · 오픈</h4>' +
        '<p class="info-strong">' + esc(p.booking.label) + '</p>' +
        '<p class="info-line">' + esc(p.booking.detail) + '</p>' +
        (p.hoursShort ? '<p class="info-line"><b>오픈</b> ' + esc(p.hoursShort) + '</p>' : '') +
      '</section>';
    }
    if (p.tips && p.tips.length) {
      out += '<section class="info-card tip">' +
        '<h4>엄마빠 꿀팁</h4>' +
        '<ul>' + p.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '</section>';
    }
    if (p.course && p.course.length) {
      out += '<section class="info-card course">' +
        '<h4>같이 묶기 좋은 코스</h4>' +
        '<p class="course-path"><b>' + esc(p.name) + '</b>' + p.course.map(function (c) {
          return '<span class="cp"><i>›</i>' + (KIND_ICON[c.kind] || '📍') + ' ' + esc(c.name) +
            (c.note ? '<em>' + esc(c.note) + '</em>' : '') + '</span>';
        }).join('') + '</p>' +
      '</section>';
    }
    return out ? '<div class="info-stack">' + out + '</div>' : '';
  }

  function reviewsHTML(p) {
    var list = reviewsOf(p.id);
    var cards = list.map(function (r) {
      return '<article class="review-card">' +
        '<span class="review-face" aria-hidden="true"><span class="friend ' + FRIEND_COLORS[(r.text || '').length % 4] + '"></span></span>' +
        '<div class="review-copy">' +
          '<p class="review-meta">' + (r.age ? esc(r.age) + ' · ' : '') + esc(r.when || '') + ' 방문</p>' +
          '<p class="review-text">' + esc(r.text) + '</p>' +
        '</div>' +
      '</article>';
    }).join('');

    var empty = list.length ? '' :
      '<p class="review-empty">아직 방문 이야기가 없어요. 다녀오셨다면 첫 한 줄을 남겨 주세요.</p>' +
      '<article class="review-card sample">' +
        '<span class="review-face" aria-hidden="true"><span class="friend green"></span></span>' +
        '<div class="review-copy">' +
          '<p class="review-meta"><em class="sample-tag">예시</em> 36개월 · 2026.10 방문</p>' +
          '<p class="review-text">주차가 넉넉하고 화장실이 가까워서 아기랑 다녀오기 편했어요.</p>' +
        '</div>' +
      '</article>';

    return '<section class="reviews" id="detailReviews">' +
      '<div class="block-head"><h4 class="block-title">🧸 다녀온 부모들의 이야기</h4>' +
        '<span class="block-count">' + list.length + '개</span></div>' +
      '<div class="review-list">' + cards + '</div>' + empty +
      '<form class="review-form" id="reviewForm"' + (list.length && state.visited.has(p.id) ? '' : ' hidden') + '>' +
        '<input type="text" id="rvAge" maxlength="16" placeholder="아이 나이 (예: 36개월)" autocomplete="off">' +
        '<input type="text" id="rvText" maxlength="120" placeholder="한 줄로 남겨 주세요" autocomplete="off">' +
        '<button type="submit">후기 남기기</button>' +
      '</form>' +
    '</section>';
  }

  function quickActions(p) {
    var saved = state.favorites.has(p.id);
    var been = state.visited.has(p.id);
    return '<div class="quick-actions">' +
      '<button type="button" class="qa' + (saved ? ' on' : '') + '" data-fav="' + esc(p.id) + '" aria-pressed="' + saved + '">' + HEART_SVG + '<span>저장</span></button>' +
      '<button type="button" class="qa visited' + (been ? ' on' : '') + '" data-visited="' + esc(p.id) + '" aria-pressed="' + been + '"><b>✓</b><span>다녀왔어요</span></button>' +
    '</div>';
  }

  function detailHTML(p) {
    var d = distOf(p);
    var quotes = (p.notes && p.notes.length ? p.notes : (p.tip ? [p.tip] : [])).map(function (t) {
      return '<p class="quote">' + esc(t) + '</p>';
    }).join('');

    return (p.photo
        ? '<img class="detail-photo" src="' + esc(p.photo) + '" alt="' + esc(p.name) + ' 사진">'
        : '<div class="detail-photo photo-soon"><span class="friend purple"></span><b>사진 준비 중</b><em>캡처를 올리면 이 자리에 사진이 들어가요</em></div>') +
      '<h3 class="detail-name">' + esc(p.name) + '</h3>' +
      '<div class="detail-sub">' +
        '<span class="detail-chip dist">' + fmtDist(d) + '</span>' +
        '<span class="detail-chip">' + (KIND_LABEL[p.kind] || '야외') + '</span>' +
        (p.fee === 'free' ? '<span class="detail-chip">무료</span>' : '') +
        (!isOpenToday(p) ? '<span class="detail-chip warn">오늘 휴무</span>' : '') +
      '</div>' +
      summaryGrid(p) +
      infoBlocks(p) +
      (quotes ? '<h4 class="block-title">🖊 이용정보</h4><div class="quotes">' + quotes + '</div>' : '') +
      quickActions(p) +
      reviewsHTML(p) +
      '<div class="detail-foot">' +
        '<p class="detail-source">' + (p.sourceName === '공식 안내 확인' ? '공식 안내 확인' : '출처 · ' + esc(p.sourceName || '공식 안내 확인')) + ' (' + esc(p.sourceChecked || '2026-12-03') + ' 기준). ' + (p.photo ? (p.photoCredit ? '사진 출처 · ' + (p.photoSource ? '<a href="' + esc(p.photoSource) + '" target="_blank" rel="noopener">' + esc(p.photoCredit) + '</a>' : esc(p.photoCredit)) + '. ' : '사진은 공식 홈페이지·공공기관 제공 이미지예요. ') : '') + '운영 시간·요금·휴무일은 시기와 업체 사정에 따라 달라질 수 있으니, 방문 전 공식 안내를 한 번 더 확인해 주세요.</p>' +
        '<button type="button" class="fix-link" id="fixBtn">정보가 달라요</button>' +
      '</div>' +
      '<form class="fix-form" id="fixForm" hidden>' +
        '<label for="fixText">어떤 점이 달라졌나요?</label>' +
        '<textarea id="fixText" rows="3" maxlength="300" placeholder="예) 주말은 17시에 닫아요 · 주차비가 올랐어요"></textarea>' +
        '<button type="submit">알려주기</button>' +
      '</form>';
  }

  function openDetail(id) {
    var p = (window.PLACES || []).filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    detailId = id;
    $('#detailBody').innerHTML = detailHTML(p);
    var sheetEl = $('#detailSheet .sheet');
    if (sheetEl) sheetEl.setAttribute('aria-label', p.name + ' 정보');
    $('#detailKakao').href = kakaoTo(p);
    $('#detailNaver').href = naverSearch(p);
    openSheet('detailSheet');
  }

  function repaintDetail() {
    var p = currentPlace();
    if (!p) return;
    var sheet = $('#detailSheet .sheet');
    var keep = sheet ? sheet.scrollTop : 0;
    $('#detailBody').innerHTML = detailHTML(p);
    if (sheet) sheet.scrollTop = keep;
  }

  function sharePlace(p) {
    var text = p.name + ' · ' + (p.region || '') + '\n' + location.origin + location.pathname;
    if (navigator.share) {
      navigator.share({ title: p.name, text: text }).catch(function () { /* 사용자가 닫음 */ });
      return;
    }
    copyText(text, '주소를 복사했어요. 붙여넣어 보내 주세요.');
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }).catch(function () { fallbackCopy(text, okMsg); });
      return;
    }
    fallbackCopy(text, okMsg);
  }

  function fallbackCopy(text, okMsg) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(okMsg); } catch (e) { toast('복사하지 못했어요'); }
    ta.remove();
  }

  function toggleVisited(id) {
    if (state.visited.has(id)) state.visited.delete(id);
    else state.visited.add(id);
    save();
    repaintDetail();
    var form = $('#reviewForm');
    if (state.visited.has(id)) {
      toast('다녀온 곳으로 기록했어요');
      if (form) { form.hidden = false; var input = $('#rvAge'); if (input) input.focus(); }
    }
  }

  function submitReview(e) {
    e.preventDefault();
    var p = currentPlace();
    if (!p) return;
    var text = ($('#rvText').value || '').trim();
    if (!text) { toast('한 줄 후기를 적어 주세요'); $('#rvText').focus(); return; }
    var now = new Date();
    var when = now.getFullYear() + '.' + String(now.getMonth() + 1).padStart(2, '0');
    var list = reviewsOf(p.id).slice();
    list.unshift({ age: ($('#rvAge').value || '').trim(), when: when, text: text });
    state.reviews[p.id] = list.slice(0, 20);
    state.visited.add(p.id);
    save();
    repaintDetail();
    toast('후기를 남겼어요');
  }

  function submitFix(e) {
    e.preventDefault();
    var p = currentPlace();
    if (!p) return;
    var text = ($('#fixText').value || '').trim();
    if (!text) { toast('달라진 점을 적어 주세요'); $('#fixText').focus(); return; }
    var msg = '[' + p.name + '] 정보가 달라요\n' + text;
    try {
      var saved = JSON.parse(localStorage.getItem('kidsToday.fixes') || '[]');
      saved.push({ id: p.id, name: p.name, text: text, at: new Date().toISOString() });
      localStorage.setItem('kidsToday.fixes', JSON.stringify(saved.slice(-30)));
    } catch (err) { /* 기록 저장 실패는 무시 */ }
    if (navigator.share) {
      navigator.share({ title: '정보 정정 · ' + p.name, text: msg })
        .then(function () { toast('알려주셔서 고마워요. 확인해서 반영할게요.'); })
        .catch(function () { copyText(msg, '이 내용을 복사했어요. 메일이나 카톡으로 보내 주세요.'); });
    } else {
      copyText(msg, '이 내용을 복사했어요. 메일이나 카톡으로 보내 주세요.');
    }
  }

  /* ── 내 장소 추가 ── */
  function resetAddForm() {
    state.photoDraft = null;
    state.tags = new Set();
    $('#inName').value = '';
    $('#inRegion').value = '';
    $('#inMemo').value = '';
    $('#photoInput').value = '';
    $('#photoImg').removeAttribute('src');
    $('#photoPreview').classList.add('hidden');
    $('#photoEmpty').classList.remove('hidden');
    $$('#tagPicks [data-tag]').forEach(function (b) { b.classList.remove('on'); });
  }

  function applyPhoto(data) {
    state.photoDraft = data;
    if (data) {
      $('#photoImg').src = data;
      $('#photoPreview').classList.remove('hidden');
      $('#photoEmpty').classList.add('hidden');
    } else {
      $('#photoImg').removeAttribute('src');
      $('#photoPreview').classList.add('hidden');
      $('#photoEmpty').classList.remove('hidden');
    }
  }

  function readPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) return reject(new Error('type'));
      if (file.size > 15 * 1024 * 1024) return reject(new Error('size'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var max = 1000;
          var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          var w = Math.max(1, Math.round(img.naturalWidth * scale));
          var h = Math.max(1, Math.round(img.naturalHeight * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('read')); };
      img.src = url;
    });
  }

  function saveNewPlace() {
    var name = $('#inName').value.trim();
    if (!name) {
      toast('장소 이름을 적어주세요');
      $('#inName').focus();
      return;
    }
    var place = {
      id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: name,
      region: $('#inRegion').value.trim(),
      memo: $('#inMemo').value.trim(),
      tags: Array.from(state.tags),
      photo: state.photoDraft || null,
      createdAt: new Date().toISOString()
    };
    state.userPlaces.unshift(place);
    if (!save()) {
      state.userPlaces.shift();
      return;
    }
    closeSheet('addSheet');
    toast('내 장소에 담았어요');
    switchView('mine');
    requestAnimationFrame(function () { highlightCard(place.id); });
  }

  /* ── 백업 ── */
  function dateStamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function exportJSON() {
    var data = {
      app: 'kids-today',
      version: 1,
      exportedAt: new Date().toISOString(),
      userPlaces: state.userPlaces,
      favorites: Array.from(state.favorites)
    };
    var text = JSON.stringify(data, null, 2);
    var filename = 'kids-today-backup-' + dateStamp() + '.json';

    // iOS에서는 파일 공유 시트가 저장·전송에 더 편해요.
    try {
      if (window.File && navigator.canShare && navigator.share) {
        var file = new File([text], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: '아이와 오늘 어디가지? 백업' }).then(function () {
            toast('백업 파일을 내보냈어요');
          }).catch(function () { /* 사용자가 취소함 */ });
          return;
        }
      }
    } catch (e) { /* 공유 미지원 → 다운로드로 */ }

    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast(state.userPlaces.length ? state.userPlaces.length + '곳을 백업 파일로 내려받았어요' : '백업 파일을 내려받았어요');
  }

  function importJSON(file) {
    file.text().then(function (text) {
      var data = JSON.parse(text);
      var incoming = Array.isArray(data) ? data : (data && Array.isArray(data.userPlaces) ? data.userPlaces : null);
      if (!incoming) throw new Error('format');

      var before = JSON.parse(JSON.stringify(state.userPlaces));
      var beforeFav = new Set(state.favorites);
      var map = new Map(state.userPlaces.map(function (p) { return [p.id, p]; }));
      var added = 0, updated = 0;

      incoming.forEach(function (p) {
        if (!p || !p.id || !p.name) return;
        if (map.has(p.id)) { Object.assign(map.get(p.id), p); updated += 1; }
        else { map.set(p.id, p); added += 1; }
      });

      state.userPlaces = Array.from(map.values()).sort(function (a, b) {
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
      if (data && Array.isArray(data.favorites)) data.favorites.forEach(function (id) { state.favorites.add(id); });

      if (!save()) {
        state.userPlaces = before;
        state.favorites = beforeFav;
        return;
      }
      renderMine();
      updateBadges();
      toast(added + '곳을 더했어요' + (updated ? ' · ' + updated + '곳은 최신 내용으로 바꿨어요' : ''));
    }).catch(function () {
      toast('백업 파일을 읽지 못했어요');
    });
  }

  /* ── 위치 ── */
  function useMyLocation() {
    if (!navigator.geolocation) { toast('이 브라우저에서는 위치를 쓸 수 없어요'); return; }
    $('#geoBtn').classList.add('loading');
    $('#geoBtn2').classList.add('loading');
    navigator.geolocation.getCurrentPosition(function (pos) {
      state.base = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        name: '내 위치',
        user: true
      };
      save();
      syncBase();
      renderExplore();
      renderSaved();
      toast('내 위치 기준으로 거리를 다시 계산했어요');
    }, function (err) {
      syncBase();
      if (err && err.code === 1) {
        toast('위치 권한이 꺼져 있어요. 아이폰 설정에서 위치를 허용하면 내 주변으로 볼 수 있어요.');
      } else {
        toast('위치를 못 찾았어요. 삼송역 기준으로 보여드릴게요.');
      }
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }

  /* ── 로그인 (Supabase · 카카오) ── */
  var SUPABASE_URL = 'https://xrrnmfztrpwfqxbkdxqi.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhycm5tZnp0cnB3ZnF4YmtkeHFpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1OTQyMjksImV4cCI6MjExMjE3MDIyOX0.joneGpvE6uEJeQwtPsVeAG8jMTMS28nOgqlds1V_AfI';
  /* 카카오 로그인 후 돌아올 주소 (GitHub Pages 기준 location에서 계산) */
  var AUTH_REDIRECT = location.origin + location.pathname.replace(/index\.html$/, '');

  var auth = {
    client: null,
    session: null,
    checked: false,
    /* 카카오에서 돌아온 첫 로드인지 (supabase-js가 주소를 지우기 전에 기록) */
    fromRedirect: /(?:^|[#?&])(code|access_token)=/.test(location.search + location.hash)
  };

  function authClient() {
    if (auth.client) return auth.client;
    var lib = window.supabase;
    if (!lib || typeof lib.createClient !== 'function') return null;
    try {
      auth.client = lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce'
        }
      });
    } catch (e) {
      auth.client = null;
    }
    return auth.client;
  }

  function userLabel(user) {
    var md = (user && user.user_metadata) || {};
    return md.nickname || md.name || md.preferred_username || md.user_name || md.full_name ||
      (user && user.email ? String(user.email).split('@')[0] : '카카오 사용자');
  }

  function userPhoto(user) {
    var md = (user && user.user_metadata) || {};
    var src = md.avatar_url || md.picture || md.profile_image || md.thumbnail_image_url || '';
    return /^https:\/\//.test(src) ? src : '';
  }

  /* ── 사람별 캐릭터 ──
     로그인한 사람(카카오 id)마다 한 마리를 localStorage에 정해 두고,
     MY 헤더와 이름 옆에 같은 친구를 보여준다. */
  function personScope() {
    var u = auth.session && auth.session.user;
    return (u && u.id) ? 'u:' + u.id : 'guest';
  }

  function friendMap() {
    try {
      var raw = JSON.parse(localStorage.getItem(FRIEND_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) {
      return {};
    }
  }

  function personColor() {
    var scope = personScope();
    if (friendPicked && friendPicked.scope === scope) return friendPicked.color;
    var map = friendMap();
    if (FRIEND_COLORS.indexOf(map[scope]) === -1) {
      map[scope] = FRIEND_COLORS[Math.floor(Math.random() * FRIEND_COLORS.length)];
      try { localStorage.setItem(FRIEND_KEY, JSON.stringify(map)); } catch (e) { /* 저장 불가 시 이번 화면만 */ }
    }
    friendPicked = { scope: scope, color: map[scope] };
    return map[scope];
  }

  function paintPersonFriend() {
    var color = personColor();
    var mark = '<span class="friend ' + color + '"></span>';
    var head = $('#mineFriend');
    if (head) head.innerHTML = mark;
    var avatar = $('#accountAvatar');
    if (avatar) avatar.innerHTML = mark;
  }

  function renderAccount() {
    var box = $('#accountBox');
    if (!box) return;
    var s = auth.session;
    var title = $('#accountTitle');
    var sub = $('#accountSub');
    var btn = $('#authBtn');
    var label = $('#authBtnText');
    var signed = !!(s && s.user);

    box.classList.toggle('on', signed);
    btn.disabled = false;

    /* 이름 옆 캐릭터와 MY 헤더 캐릭터는 같은 한 마리 (사람별 랜덤) */
    paintPersonFriend();

    if (signed) {
      var name = userLabel(s.user);
      title.textContent = name;
      sub.textContent = '카카오로 로그인됐어요.';
      label.textContent = '로그아웃';
      btn.classList.add('ghost');
      btn.setAttribute('aria-label', name + ' 로그아웃');
    } else {
      title.textContent = '카카오로 로그인';
      sub.textContent = '카카오 계정으로 간편하게 로그인해요.';
      label.textContent = '로그인';
      btn.classList.remove('ghost');
      btn.setAttribute('aria-label', '카카오로 로그인');
    }
  }

  /* 카카오 provider가 Supabase에서 켜져 있는지 (설정 전이면 오류 페이지 대신 안내) */
  function providerReady() {
    return fetch(SUPABASE_URL + '/auth/v1/settings?apikey=' + encodeURIComponent(SUPABASE_ANON_KEY) + '&t=' + Date.now(), { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (cfg) {
        return !(cfg && cfg.external && cfg.external.kakao === false);
      })
      .catch(function () { return true; });
  }

  function startOAuth(client, btn) {
    var pending = client.auth.signInWithOAuth({
      provider: 'kakao',
      options: {
        redirectTo: AUTH_REDIRECT,
        /* Supabase GoTrue는 카카오 인가 요청에 account_email profile_image profile_nickname을
           기본으로 붙이고 scopes 옵션은 그 뒤에 덧붙이기만 한다. 카카오 디벨로퍼스 동의항목에
           설정되지 않은 항목이 섞이면 KOE205(invalid_scope)가 나므로, scope 파라미터를
           동의항목과 같은 값(profile_nickname)으로 넘겨 기본 scope를 덮어쓴다. */
        queryParams: { scope: 'profile_nickname' }
      }
    });
    if (pending && typeof pending.then === 'function') {
      pending.then(function (res) {
        if (res && res.error) {
          if (btn) btn.disabled = false;
          toast('로그인을 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
        }
      }).catch(function () {
        if (btn) btn.disabled = false;
        toast('로그인을 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
      });
    }
  }

  function signIn() {
    var client = authClient();
    var btn = $('#authBtn');
    if (!client) {
      toast('지금은 로그인을 열 수 없어요. 잠시 뒤 다시 눌러 주세요.');
      return;
    }
    if (btn) btn.disabled = true;
    providerReady().then(function (ready) {
      if (ready === false) {
        if (btn) btn.disabled = false;
        toast('지금은 카카오 로그인을 준비 중이에요. 조금 뒤 다시 눌러 주세요.');
        return;
      }
      startOAuth(client, btn);
    });
  }

  function signOut() {
    var client = authClient();
    var btn = $('#authBtn');
    if (!client) {
      auth.session = null;
      renderAccount();
      return;
    }
    if (btn) btn.disabled = true;
    var pending = client.auth.signOut();
    if (pending && typeof pending.then === 'function') {
      pending.then(function (res) {
        if (res && res.error) {
          auth.session = null;
          renderAccount();
          toast('로그아웃했어요');
        }
      }).catch(function () {
        auth.session = null;
        renderAccount();
        toast('로그아웃했어요');
      }).then(function () {
        if (btn) btn.disabled = false;
      });
    } else {
      if (btn) btn.disabled = false;
    }
  }

  function initAuth() {
    var client = authClient();
    if (!client) {
      auth.checked = true;
      renderAccount();
      return;
    }
    client.auth.getSession().then(function (res) {
      auth.session = (res && res.data) ? res.data.session : null;
      auth.checked = true;
      renderAccount();
      if (auth.session && auth.fromRedirect) {
        auth.fromRedirect = false;
        toast('카카오로 로그인했어요');
      }
    }).catch(function () {
      auth.checked = true;
      renderAccount();
    });

    client.auth.onAuthStateChange(function (event, session) {
      var wasSigned = !!auth.session;
      auth.session = session || null;
      auth.checked = true;
      renderAccount();
      if (event === 'SIGNED_IN' && !wasSigned && auth.fromRedirect) {
        auth.fromRedirect = false;
        toast('카카오로 로그인했어요');
      }
      if (event === 'SIGNED_OUT' && wasSigned) toast('로그아웃했어요');
    });
  }

  /* ── 이벤트 ── */
  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target;

      var viewBtn = t.closest('.bottom-nav [data-view]');
      if (viewBtn) { switchView(viewBtn.getAttribute('data-view')); return; }

      var radiusBtn = t.closest('#radiusOpts [data-radius]');
      if (radiusBtn) {
        state.radius = radiusBtn.getAttribute('data-radius');
        save(); syncRadius(); renderExplore();
        return;
      }

      var favBtn = t.closest('[data-fav]');
      if (favBtn) {
        e.preventDefault();
        toggleFav(favBtn.getAttribute('data-fav'), favBtn);
        return;
      }

      var detailBtn = t.closest('[data-detail]');
      if (detailBtn) { openDetail(detailBtn.getAttribute('data-detail')); return; }

      var visitedBtn = t.closest('[data-visited]');
      if (visitedBtn) { toggleVisited(visitedBtn.getAttribute('data-visited')); return; }

      if (t.closest('#detailShare')) { var sp = currentPlace(); if (sp) sharePlace(sp); return; }
      if (t.closest('#fixBtn')) {
        var ff = $('#fixForm');
        if (ff) { ff.hidden = !ff.hidden; if (!ff.hidden) $('#fixText').focus(); }
        return;
      }

      var delBtn = t.closest('[data-del]');
      if (delBtn) {
        var id = delBtn.getAttribute('data-del');
        var target = state.userPlaces.filter(function (p) { return p.id === id; })[0];
        if (!target) return;
        if (confirm('“' + target.name + '”을(를) 목록에서 지울까요?')) {
          var backup = state.userPlaces.slice();
          state.userPlaces = state.userPlaces.filter(function (p) { return p.id !== id; });
          state.favorites.delete(id);
          if (!save()) { state.userPlaces = backup; return; }
          renderMine();
          if (state.view === 'saved') renderSaved();
          updateBadges();
          toast('목록에서 지웠어요');
        }
        return;
      }

      var go = t.closest('[data-go]');
      if (go) {
        var to = go.getAttribute('data-go');
        if (to === 'add') openAdd();
        else switchView(to);
        return;
      }

      var emptyFix = t.closest('[data-empty-fix]');
      if (emptyFix) {
        if (emptyFix.getAttribute('data-empty-fix') === 'radius') state.radius = 'all';
        else resetFilters();
        save(); syncRadius(); syncFilters(); renderExplore();
        return;
      }

      var tagBtn = t.closest('#tagPicks [data-tag]');
      if (tagBtn) {
        var tag = tagBtn.getAttribute('data-tag');
        if (state.tags.has(tag)) { state.tags.delete(tag); tagBtn.classList.remove('on'); }
        else { state.tags.add(tag); tagBtn.classList.add('on'); }
        return;
      }

      var closeBtn = t.closest('[data-close]');
      if (closeBtn) { closeSheet(closeBtn.getAttribute('data-close')); return; }
    });

    function openFilter(focusAge) {
      syncFilters();
      openSheet('filterSheet');
      if (focusAge) {
        requestAnimationFrame(function () {
          var el = $('#filterSheet [data-group="age"]');
          if (el) el.scrollIntoView({ block: 'center' });
        });
      }
    }

    $('#filterBtn').addEventListener('click', function () { openFilter(false); });

    $('#geoBtn').addEventListener('click', useMyLocation);
    $('#geoBtn2').addEventListener('click', useMyLocation);

    $('#locBtn').addEventListener('click', function () {
      syncRadius();
      openSheet('locSheet');
    });
    $('#locCurrent').addEventListener('click', useMyLocation);
    $('#locSamsong').addEventListener('click', function () {
      state.base = Object.assign({}, DEFAULT_BASE);
      save(); syncBase(); renderExplore(); renderSaved();
      toast('삼송역 기준으로 돌아왔어요');
    });
    $('#locApply').addEventListener('click', function () { closeSheet('locSheet'); });

    $$('#filterSheet .options button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.closest('.options').getAttribute('data-group');
        var val = btn.getAttribute('data-fv');
        state.filters[key] = key === 'parking' ? val === '1' : val;
        save(); syncFilters(); renderExplore();
      });
    });

    $('#resetFilters').addEventListener('click', function () {
      resetFilters();
      save(); syncFilters(); renderExplore();
    });

    $('#applyFilters').addEventListener('click', function () { closeSheet('filterSheet'); });

    $('#addBtn').addEventListener('click', openAdd);

    $('#photoDrop').addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      $('#photoInput').click();
    });
    $('#photoChange').addEventListener('click', function (e) {
      e.stopPropagation();
      $('#photoInput').click();
    });
    $('#photoRemove').addEventListener('click', function (e) {
      e.stopPropagation();
      applyPhoto(null);
      $('#photoInput').value = '';
    });
    $('#photoInput').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      readPhoto(file).then(function (data) {
        applyPhoto(data);
      }).catch(function (err) {
        toast(err && err.message === 'size' ? '사진이 너무 커요 (15MB 이하)' : '사진을 읽지 못했어요');
      });
    });

    $('#savePlace').addEventListener('click', saveNewPlace);

    $('#authBtn').addEventListener('click', function () {
      if (auth.session) signOut();
      else signIn();
    });

    $('#exportBtn').addEventListener('click', exportJSON);
    $('#importBtn').addEventListener('click', function () { $('#importInput').click(); });
    $('#importInput').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      importJSON(file);
      this.value = '';
    });

    document.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'reviewForm') submitReview(e);
      if (e.target && e.target.id === 'fixForm') submitFix(e);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllSheets();
    });
  }

  function openAdd() {
    resetAddForm();
    openSheet('addSheet');
  }

  /* ── 시작 ── */
  load();
  bind();
  syncBase();
  syncRadius();
  syncFilters();
  renderExplore();
  updateBadges();
  initAuth();

  // 테스트/디버그용 (읽기 전용)
  window.__kidsToday = {
    state: state,
    auth: auth,
    render: function () { renderExplore(); renderSaved(); renderMine(); updateBadges(); }
  };
})();

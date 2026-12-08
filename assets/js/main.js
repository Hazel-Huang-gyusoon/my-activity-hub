/**
 * EasyEasy Community Portal - メインスクリプト
 */

document.addEventListener('DOMContentLoaded', () => {
  initLocalFileDetection();
  initYouTubePlayer();
  initEventFilter();
  initSpeakerSearch();
  initSpeakerSort();
  initSpeakerPagination();
});

/**
 * file:// プロトコルの検出
 * ローカルファイルではiframe埋め込み（Speaker Deck, Docswell等）が
 * 動作しないため、CSSクラスを付与してリンク表示にフォールバックする
 */
function initLocalFileDetection() {
  if (window.location.protocol === 'file:') {
    document.body.classList.add('is-local-file');
  }
}

/**
 * YouTube埋め込みプレーヤー
 * 公開ページ（http/https）ではクリックでiframe埋め込み再生に切り替え、
 * ローカル（file://）やJS無効時は<a>タグのデフォルト動作でYouTubeページへ遷移
 */
function initYouTubePlayer() {
  const players = document.querySelectorAll('.youtube-player-wrapper');
  if (!players.length) return;

  const isLocal = window.location.protocol === 'file:';
  if (isLocal) return; // ローカルでは<a>タグのデフォルト動作に任せる

  players.forEach(wrapper => {
    const videoId = wrapper.dataset.videoId;
    if (!videoId) return;

    wrapper.addEventListener('click', (e) => {
      e.preventDefault();

      // 公開ページではiframe埋め込みに差し替え
      const iframe = document.createElement('iframe');
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + videoId + '?autoplay=1&rel=0';
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
      iframe.setAttribute('allowfullscreen', '');
      iframe.className = 'youtube-iframe';
      iframe.title = 'YouTube video player';

      wrapper.innerHTML = '';
      wrapper.appendChild(iframe);
      wrapper.style.cursor = 'default';
    });
  });
}

/**
 * 活动筛选（年度 + 分类 + 地区 + 预算 + 签证 + 参与方式）
 * 各维度之间是 AND 关系；年度选「すべて」时启用分页，其余情况全量展示。
 */
function initEventFilter() {
  const grid = document.getElementById('eventsGrid');
  const yearBar = document.getElementById('yearFilter');
  if (!grid || !yearBar) return;

  const PAGE_SIZE = 12;
  const allCards = Array.from(grid.querySelectorAll('.event-card'));
  const loadMoreWrapper = document.getElementById('loadMoreWrapper');
  const loadMoreBtn = document.getElementById('loadMoreBtn');
  const yearNav = document.getElementById('yearNav');
  const panel = document.getElementById('filterPanel');
  const countEl = document.getElementById('filterCount');
  const banner = document.querySelector('.upcoming-banner');
  const resetBtn = document.getElementById('filterReset');

  const yearButtons = Array.from(yearBar.querySelectorAll('.filter-btn'));
  const years = yearButtons
    .filter(b => b.dataset.year !== 'all')
    .map(b => b.dataset.year);

  const state = {
    year: 'all', cat: 'all', region: 'all',
    budget: 'all', visa: 'all', online: 'all'
  };

  const initialBtn = yearBar.querySelector('.filter-btn.active');
  if (initialBtn) state.year = initialBtn.dataset.year;

  let matched = [];
  let visibleCount = 0;

  function val(card, key) {
    return card.dataset[key] || '';
  }

  function matches(card) {
    if (state.year !== 'all' && val(card, 'year') !== state.year) return false;
    if (state.cat !== 'all' && val(card, 'cat') !== state.cat) return false;
    if (state.region !== 'all' && val(card, 'region') !== state.region) return false;
    if (state.budget !== 'all' && val(card, 'budget') !== state.budget) return false;
    if (state.visa !== 'all' && val(card, 'visa') !== state.visa) return false;
    if (state.online === 'online' && val(card, 'online') !== 'true') return false;
    return true;
  }

  function apply() {
    matched = allCards.filter(matches);
    allCards.forEach(card => { card.style.display = 'none'; });

    visibleCount = state.year === 'all'
      ? Math.min(PAGE_SIZE, matched.length)
      : matched.length;

    for (let i = 0; i < visibleCount; i++) {
      matched[i].style.display = '';
    }

    updateLoadMore();
    updateYearNav();
    updateCount();
    updateBanner();
  }

  // 有维度筛选时隐藏「次回開催」横幅，避免它和筛选结果矛盾
  function updateBanner() {
    if (!banner) return;
    const hasDim = ['cat', 'region', 'budget', 'visa', 'online']
      .some(k => state[k] !== 'all');
    banner.style.display = hasDim ? 'none' : '';
  }

  function showMore() {
    const next = Math.min(visibleCount + PAGE_SIZE, matched.length);
    for (let i = visibleCount; i < next; i++) {
      matched[i].style.display = '';
    }
    visibleCount = next;
    updateLoadMore();
  }

  function updateLoadMore() {
    if (!loadMoreWrapper) return;
    loadMoreWrapper.style.display =
      (state.year === 'all' && visibleCount < matched.length) ? '' : 'none';
  }

  function updateCount() {
    if (!countEl) return;
    const active = ['cat', 'region', 'budget', 'visa', 'online']
      .filter(k => state[k] !== 'all').length;
    countEl.textContent = matched.length === 0
      ? '没有符合条件的活动'
      : '筛选结果：' + matched.length + ' 个' + (active ? '（' + active + ' 个条件）' : '');
  }

  function updateYearNav() {
    if (!yearNav) return;
    yearNav.innerHTML = '';
    if (state.year === 'all') {
      yearNav.style.display = 'none';
      return;
    }
    yearNav.style.display = '';
    const idx = years.indexOf(state.year);
    if (idx > 0) {
      const y = years[idx - 1];
      const b = document.createElement('button');
      b.className = 'btn btn-outline year-nav-btn';
      b.textContent = '← ' + y + '年';
      b.addEventListener('click', () => switchYear(y));
      yearNav.appendChild(b);
    }
    if (idx < years.length - 1) {
      const y = years[idx + 1];
      const b = document.createElement('button');
      b.className = 'btn btn-outline year-nav-btn';
      b.style.marginLeft = 'auto';
      b.textContent = y + '年 →';
      b.addEventListener('click', () => switchYear(y));
      yearNav.appendChild(b);
    }
  }

  function switchYear(year) {
    state.year = year;
    yearButtons.forEach(b => {
      b.classList.toggle('active', b.dataset.year === year);
    });
    apply();
    window.scrollTo({ top: grid.offsetTop - 80, behavior: 'smooth' });
  }

  yearButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      yearButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.year = btn.dataset.year;
      apply();
    });
  });

  if (panel) {
    panel.querySelectorAll('.filter-row').forEach(row => {
      const key = row.dataset.filter;
      const chips = Array.from(row.querySelectorAll('.filter-chip'));
      chips.forEach(chip => {
        chip.addEventListener('click', () => {
          chips.forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          state[key] = chip.dataset.value;
          apply();
        });
      });
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      ['cat', 'region', 'budget', 'visa', 'online'].forEach(key => {
        state[key] = 'all';
      });
      if (panel) {
        panel.querySelectorAll('.filter-row').forEach(row => {
          const chips = Array.from(row.querySelectorAll('.filter-chip'));
          chips.forEach(c => {
            c.classList.toggle('active', c.dataset.value === 'all');
          });
        });
      }
      apply();
    });
  }

  if (loadMoreBtn) loadMoreBtn.addEventListener('click', showMore);

  apply();
}

/**
 * 登壇者検索
 */
function initSpeakerSearch() {
  const input = document.getElementById('speakerSearch');
  const grid = document.getElementById('speakersGrid');
  if (!input || !grid) return;

  // 各タイトル要素の元テキストを保持
  const titleElements = grid.querySelectorAll('.speaker-talk-title');
  const originalTexts = new Map();
  titleElements.forEach(el => originalTexts.set(el, el.textContent));

  input.addEventListener('input', () => {
    const query = input.value.toLowerCase().trim();
    const cards = grid.querySelectorAll('.speaker-card');

    cards.forEach(card => {
      const name = (card.dataset.name || '').toLowerCase();
      const id = (card.dataset.id || '').toLowerCase();
      const twitter = (card.dataset.twitter || '').toLowerCase();
      const github = (card.dataset.github || '').toLowerCase();

      // ハイライトをリセット
      card.querySelectorAll('.speaker-talk-title').forEach(el => {
        el.textContent = originalTexts.get(el) || el.textContent;
      });

      // 折りたたみを閉じる
      const details = card.querySelector('.speaker-talks-more');
      if (details) details.removeAttribute('open');

      if (!query) {
        card.dataset.filtered = '';
        return;
      }

      // タイトルマッチを検索しハイライト
      let titleMatch = false;
      card.querySelectorAll('.speaker-talk-title').forEach(el => {
        const original = originalTexts.get(el) || el.textContent;
        if (original.toLowerCase().includes(query)) {
          titleMatch = true;
          const regex = new RegExp('(' + query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
          el.innerHTML = original.replace(regex, '<mark class="search-highlight">$1</mark>');
        }
      });

      const matched = name.includes(query) || id.includes(query) || twitter.includes(query) || github.includes(query) || titleMatch;
      card.dataset.filtered = matched ? '' : 'hidden';

      // タイトルマッチ時に折りたたみ内にヒットがあれば展開
      if (titleMatch && details) {
        const hasHiddenMatch = details.querySelector('.search-highlight');
        if (hasHiddenMatch) details.setAttribute('open', '');
      }
    });

    // 検索後にページネーションをリセット
    if (window.speakerPagination) window.speakerPagination.reset();
  });
}

/**
 * 登壇者ソート
 */
function initSpeakerSort() {
  const buttons = document.querySelectorAll('.sort-buttons .filter-btn');
  const grid = document.getElementById('speakersGrid');
  if (!buttons.length || !grid) return;

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const sortBy = btn.dataset.sort;

      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const cards = Array.from(grid.querySelectorAll('.speaker-card'));

      cards.sort((a, b) => {
        if (sortBy === 'count') {
          const diff = parseInt(b.dataset.count || 0) - parseInt(a.dataset.count || 0);
          if (diff !== 0) return diff;
          return (b.dataset.latest || '').localeCompare(a.dataset.latest || '');
        } else if (sortBy === 'latest') {
          const diff = (b.dataset.latest || '').localeCompare(a.dataset.latest || '');
          if (diff !== 0) return diff;
          return parseInt(b.dataset.count || 0) - parseInt(a.dataset.count || 0);
        } else {
          return (a.dataset.name || '').localeCompare(b.dataset.name || '', 'ja');
        }
      });

      const fragment = document.createDocumentFragment();
      cards.forEach(card => fragment.appendChild(card));
      grid.appendChild(fragment);

      // ソート後にページネーションをリセット
      if (window.speakerPagination) window.speakerPagination.reset();
    });
  });
}

/**
 * 登壇者ページネーション
 */
function initSpeakerPagination() {
  const grid = document.getElementById('speakersGrid');
  const loadMoreWrapper = document.getElementById('speakerLoadMoreWrapper');
  const loadMoreBtn = document.getElementById('speakerLoadMoreBtn');
  if (!grid || !loadMoreWrapper || !loadMoreBtn) return;

  const PAGE_SIZE = 20;
  let visibleCount = 0;

  function getVisibleCards() {
    return Array.from(grid.querySelectorAll('.speaker-card'))
      .filter(card => card.dataset.filtered !== 'hidden');
  }

  function reset() {
    const cards = getVisibleCards();
    visibleCount = Math.min(PAGE_SIZE, cards.length);

    grid.querySelectorAll('.speaker-card').forEach(card => {
      card.style.display = card.dataset.filtered === 'hidden' ? 'none' : 'none';
    });

    const visible = getVisibleCards();
    for (let i = 0; i < Math.min(visibleCount, visible.length); i++) {
      visible[i].style.display = '';
    }

    updateBtn();
  }

  function showMore() {
    const cards = getVisibleCards();
    const nextCount = Math.min(visibleCount + PAGE_SIZE, cards.length);
    for (let i = visibleCount; i < nextCount; i++) {
      cards[i].style.display = '';
    }
    visibleCount = nextCount;
    updateBtn();
  }

  function updateBtn() {
    const total = getVisibleCards().length;
    loadMoreWrapper.style.display = visibleCount < total ? '' : 'none';
  }

  loadMoreBtn.addEventListener('click', showMore);

  window.speakerPagination = { reset };
  reset();
}

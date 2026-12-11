var searchTerm = null;
var lastSearchResult = null;

summaryInclude = 60;
var fuseOptions = {
  shouldSort: true,
  includeMatches: true,
  includeScore: true,
  threshold: 0.3,
  location: 0,
  distance: 100,
  minMatchCharLength: 1,
  ignoreLocation: true,
  ignoreDiacritics: true,
  keys: [
    { name: "title", weight: 0.8 },
    { name: "contents", weight: 0.5 },
    { name: "tags", weight: 0.3 },
    { name: "categories", weight: 0.3 }
  ]
};

// Show alert to user (prefer non-blocking toast banner when available)
function showAlert(message) {
  const alertEl = document.getElementById('alert');
  if (alertEl) {
    alertEl.textContent = message;
    alertEl.classList.remove('hidden', 'alert-success');
    alertEl.classList.add('alert-error');
    clearTimeout(alertEl._hideTimer);
    alertEl._hideTimer = setTimeout(() => {
      alertEl.classList.add('hidden');
    }, 2600);
    return;
  }
  if (typeof alert === 'function') {
    alert(message);
  } else {
    console.error('Alert:', message);
  }
}

function pluralizePolishRecipes(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (n === 1) return 'przepis';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'przepisy';
  return 'przepisów';
}

function clearSearchResults() {
  lastSearchResult = null;
  searchTerm = null;
  u('#searchResults').addClass('hidden');
  u('#content').removeClass('hidden');
  u('#searchResultsCol').empty();
  const emptyEl = document.getElementById('searchNoResults');
  if (emptyEl) emptyEl.classList.add('hidden');
  const mainInput = document.getElementById('searchTerm');
  const mobileInput = document.getElementById('mobileSearchTerm');
  if (mainInput) mainInput.value = '';
  if (mobileInput) mobileInput.value = '';
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    url.searchParams.delete('query');
    url.searchParams.delete('search');
    window.history.replaceState({}, '', url.toString());
  } catch (e) {
    // ignore
  }
}

// On load: if URL has a query param (?q= or ?search=), prefill and run search
function getQueryParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('q') || params.get('query') || params.get('search') || null;
  } catch (e) {
    return null;
  }
}

document.addEventListener('DOMContentLoaded', function () {
  // Attach event listeners now that DOM is ready
  u('#searchTerm').on('change keyup', function () { // Set the search value on keyup for the input
    searchTerm = this.value;
  })

  u('#searchButton').handle('click', function (e) { //use handle to automatically prevent default
    const current = (u('#searchTerm').first() && u('#searchTerm').first().value) || searchTerm;
    if (current && current.trim()) {
      searchTerm = current.trim();
      if (u('#searchTerm').first()) { u('#searchTerm').first().value = searchTerm; }
      u('#searchButton').addClass("is-loading");
      executeSearch(searchTerm);
    } else {
      showAlert("Wpisz szukaną frazę!")
    }
  })

  // Allow pressing Enter in the input to run search without reloading the page
  u('#searchTerm').on('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      u('#searchButton').trigger('click');
    }
  });

  const clearBtn = document.getElementById('clearSearchBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', clearSearchResults);
  }

  const q = getQueryParam();
  if (q && q.trim()) {
    const decoded = decodeURIComponent(q).trim();
    searchTerm = decoded;
    if (u('#searchTerm').first()) { u('#searchTerm').first().value = decoded; }
    u('#searchButton').addClass("is-loading");
    executeSearch(decoded);
  }
});

function closeHamburgerMenu() {
  // Use the global closeMobileMenu from navbar.js if available (handles state properly)
  if (typeof window.closeMobileMenu === 'function') {
    window.closeMobileMenu();
  } else {
    // Fallback: check data attribute instead of is-active class
    const navBarButton = u('#navBarButton').first();
    const navBarMenu = u('#navBarMenu').first();
    if (navBarButton && navBarButton.hasAttribute('data-active')) {
      navBarButton.removeAttribute('data-active');
      if (navBarMenu) navBarMenu.classList.add('hidden');
    }
  }
}

function executeSearch(searchQuery) {
  closeHamburgerMenu();

  // Get the correct base URL for index.json
  const baseUrl = window.baseUrl || '/CookBook';
  const timestamp = new Date().getTime();
  // normalize query
  const normalizedQuery = (searchQuery || '').toString().trim();
  // update browser URL without reloading so searches are shareable
  try {
    const url = new URL(window.location.href);
    if (normalizedQuery) {
      url.searchParams.set('q', normalizedQuery);
    } else {
      url.searchParams.delete('q');
    }
    window.history.replaceState({}, '', url.toString());
  } catch (e) {
    // ignore
  }
  fetch(`${baseUrl}/index.json?v=${timestamp}`)
    .then(r => {
      if (!r.ok) throw new Error(`Failed to load index.json: ${r.status}`);
      return r.json();
    })
    .then(function (data) {
      if (!Array.isArray(data)) {
        console.warn('Search index is not an array. Raw data:', data);
      }
      var pages = Array.isArray(data) ? data : [];
      var fuse = new Fuse(pages, fuseOptions);
      var result = fuse.search(searchQuery);

      // Prioritize results where the title contains the exact query word (diacritics-insensitive)
      try {
        const normalize = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[\u0300-\u036f]/g, '');
        const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const qNorm = normalize(searchQuery);
        if (qNorm) {
          // Use substring match (no word boundaries) so partial titles like 'schabowy' match 'schab'
          const exactRe = new RegExp(escapeRegExp(qNorm), 'i');
          const exact = [];
          const others = [];
          result.forEach(r => {
            const title = (r && r.item && r.item.title) ? r.item.title : '';
            const titleNorm = normalize(title);
            if (exactRe.test(titleNorm)) {
              exact.push(r);
            } else {
              others.push(r);
            }
          });
          // keep original relative ordering within groups
          result = exact.concat(others);
        }
      } catch (e) {
        // if anything goes wrong, fall back to the original ordering
        console.warn('Error prioritizing title matches', e);
      }

      lastSearchResult = result;
      u('#content').addClass("hidden");
      u('#searchResultsCol').empty();
      u('#searchButton').removeClass("is-loading");
      u('#searchResults').removeClass("hidden");

      const metaEl = document.getElementById('searchResultsMeta');
      const emptyEl = document.getElementById('searchNoResults');
      if (metaEl) {
        metaEl.textContent = `${result.length} ${pluralizePolishRecipes(result.length)} dla „${normalizedQuery}”`;
      }

      if (result.length > 0) {
        if (emptyEl) emptyEl.classList.add('hidden');
        populateResults(result, normalizedQuery);
      } else {
        if (emptyEl) emptyEl.classList.remove('hidden');
      }
    })
    .catch(err => {
      console.error('Search error:', err);
      showAlert('Wystąpił problem podczas ładowania wyszukiwarki.');
      u('#searchButton').removeClass("is-loading");
    });
}

function extractCleanSnippet(item, val) {
  // Prefer clean editorial tagline when available
  if (item.tagline && item.tagline.trim()) {
    return item.tagline.trim();
  }
  const contents = (item.contents || '').replace(/\s+/g, ' ').trim();
  if (!contents) return '';

  let start = 0;
  let end = Math.min(contents.length, 130);

  if (val && Array.isArray(val.matches)) {
    const contentMatch = val.matches.find(m => m && m.key === 'contents' && Array.isArray(m.indices) && m.indices[0]);
    if (contentMatch) {
      const matchStart = contentMatch.indices[0][0];
      const matchEnd = contentMatch.indices[0][1];
      start = Math.max(0, matchStart - 45);
      end = Math.min(contents.length, matchEnd + 85);
    }
  }

  // Snap start forward to a clean word boundary if mid-word
  if (start > 0) {
    const nextSpace = contents.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < end - 20) {
      start = nextSpace + 1;
    }
  }
  // Snap end backward to a clean word boundary
  if (end < contents.length) {
    const prevSpace = contents.lastIndexOf(' ', end);
    if (prevSpace > start + 25) {
      end = prevSpace;
    }
  }

  let snippet = contents.slice(start, end).trim();
  if (start > 0) snippet = '…' + snippet;
  if (end < contents.length) snippet = snippet + '…';
  return snippet;
}

function populateResults(result) {
  u('#searchResultsCol').empty();

  const fodmapLabels = { yes: 'Tak', depends: 'Zależy', no: 'Nie' };

  Object.entries(result).forEach(entry => {
    const [idx, val] = entry;
    const item = (val && val.item) ? val.item : {};

    const snippet = extractCleanSnippet(item, val);
    const defaultImage = (window.baseUrl || '/CookBook') + '/images/defaultImage.avif';
    const imageUrl = item.imageLink || defaultImage;
    const title = item.title || 'Bez tytułu';
    const link = item.permalink || '#';
    const slug = item.slug || '';
    const calories = item.calories ?? '–';
    const protein = item.protein ?? '–';
    const fat = item.fat ?? '–';
    const carbohydrate = item.carbohydrate ?? '–';

    // Match summary.html card structure 1:1
    const col = document.createElement('div');
    col.className = 'recipe-grid-item search-result-item';
    col.id = 'summary-' + idx;

    const a = document.createElement('a');
    a.href = link;
    a.className = 'block h-full no-underline text-inherit';
    if (slug) a.dataset.recipeSlug = slug;
    col.appendChild(a);

    const card = document.createElement('div');
    card.className = 'card bg-base-100 shadow-md hover:shadow-xl h-full flex flex-col cursor-pointer transition-all duration-200 hover:-translate-y-1 rounded-2xl overflow-hidden';
    a.appendChild(card);

    const figure = document.createElement('figure');
    figure.className = 'relative aspect-square w-full';
    card.appendChild(figure);

    const img = document.createElement('img');
    img.className = 'rounded-t-2xl w-full h-full object-cover';
    img.alt = 'Zdjęcie przepisu ' + title;
    img.loading = 'lazy';
    img.src = imageUrl;
    figure.appendChild(img);

    if (item.queued) {
      const priorityBadge = document.createElement('div');
      priorityBadge.className = 'priority-badge';
      const stars = Math.max(1, Number(item.priority) || 1);
      for (let s = 0; s < stars; s++) {
        const starI = document.createElement('i');
        starI.className = 'fas fa-star';
        priorityBadge.appendChild(starI);
      }
      figure.appendChild(priorityBadge);
    }

    // Hydrated rating badge (hidden when unrated, matching summary.html)
    const ratingData = (window.recipeRatings && slug) ? window.recipeRatings[slug] : null;
    const hasScore = ratingData && ratingData.averageRating > 0;
    const ratingBadge = document.createElement('div');
    ratingBadge.className = 'rating-badge' + (hasScore ? '' : ' rating-badge--empty');
    if (slug) ratingBadge.dataset.recipeSlug = slug;
    if (!hasScore) ratingBadge.hidden = true;
    const rStar = document.createElement('i');
    rStar.className = (hasScore ? 'fas' : 'far') + ' fa-star rating-badge__star';
    rStar.setAttribute('aria-hidden', 'true');
    const rVal = document.createElement('span');
    rVal.className = 'rating-badge__value';
    rVal.textContent = hasScore ? ratingData.averageRating.toFixed(1) : '–';
    ratingBadge.appendChild(rStar);
    ratingBadge.appendChild(rVal);
    figure.appendChild(ratingBadge);

    if (Array.isArray(item.tags) && item.tags.length > 0) {
      const tagOverlay = document.createElement('div');
      tagOverlay.className = 'card-tags-overlay';
      item.tags.forEach(function (t) {
        if (!t) return;
        const tagSlug = t.toString().toLowerCase().trim().replace(/\s+/g, '-');
        const span = document.createElement('span');
        span.className = 'recipe-tag tag-link';
        span.dataset.tag = tagSlug;
        span.textContent = '#' + t;
        tagOverlay.appendChild(span);
      });
      figure.appendChild(tagOverlay);
    }

    const cardBody = document.createElement('div');
    cardBody.className = 'card-body flex-grow flex flex-col p-4';
    card.appendChild(cardBody);

    const titleRow = document.createElement('div');
    titleRow.className = 'flex items-center justify-between gap-2 min-h-[3.25rem]';
    const titleP = document.createElement('p');
    titleP.className = 'text-lg font-heading text-center flex-1 m-0 line-clamp-2';
    titleP.textContent = title;
    titleRow.appendChild(titleP);

    if (item.fodmapStatus) {
      const fodmapWrap = document.createElement('span');
      fodmapWrap.className = 'fodmap-indicator flex-shrink-0';
      const badge = document.createElement('span');
      badge.className = 'fodmap-badge fodmap--' + item.fodmapStatus;
      const statusText = fodmapLabels[item.fodmapStatus] || item.fodmapStatus;
      const fullLabel = 'Low FODMAP: ' + statusText;
      badge.title = fullLabel;
      badge.setAttribute('aria-label', fullLabel);
      const leaf = document.createElement('i');
      leaf.className = 'fas fa-leaf';
      leaf.setAttribute('aria-hidden', 'true');
      badge.appendChild(leaf);
      fodmapWrap.appendChild(badge);
      titleRow.appendChild(fodmapWrap);
    }
    cardBody.appendChild(titleRow);

    if (snippet) {
      const snippetP = document.createElement('p');
      snippetP.className = 'search-card-snippet';
      snippetP.textContent = snippet;
      cardBody.appendChild(snippetP);
    }

    const macrosWrapOuter = document.createElement('div');
    macrosWrapOuter.className = 'mt-auto pt-2 flex justify-center items-center';
    const macrosWrap = document.createElement('div');
    macrosWrap.className = 'recipe-card-macros';

    const makeMetric = (iconClass, color, value, suffix, spaceSuffix) => {
      const span = document.createElement('span');
      span.className = 'flex items-center gap-1';
      const i = document.createElement('i');
      i.className = iconClass;
      i.style.color = color;
      i.setAttribute('aria-hidden', 'true');
      const strong = document.createElement('strong');
      strong.textContent = spaceSuffix ? String(value) : (String(value) + (suffix || ''));
      span.appendChild(i);
      span.appendChild(strong);
      if (spaceSuffix && suffix) {
        span.appendChild(document.createTextNode(' ' + suffix));
      }
      return span;
    };

    macrosWrap.appendChild(makeMetric('fas fa-fire', '#ff6b35', calories, 'kcal', true));
    macrosWrap.appendChild(makeMetric('fas fa-dumbbell', '#4ecdc4', protein, 'g', false));
    macrosWrap.appendChild(makeMetric('fas fa-droplet', '#687935', fat, 'g', false));
    macrosWrap.appendChild(makeMetric('fas fa-wheat-awn', '#f9ca24', carbohydrate, 'g', false));

    macrosWrapOuter.appendChild(macrosWrap);
    cardBody.appendChild(macrosWrapOuter);

    u('#searchResultsCol').append(col);
  });
}


function param(name) {
  return decodeURIComponent((location.search.split(name + '=')[1] || '').split('&')[0]).replace(/\+/g, ' ');
}

// (removed) legacy string-template renderer; now building DOM directly for reliability

// Navigate when clicking tag badges (both static Hugo-rendered and search results)
document.addEventListener('click', function (e) {
  var target = e.target;
  if (target.classList && target.classList.contains('tag-link')) {
    // Stop the card anchor from triggering
    e.stopPropagation();
    e.preventDefault();
    var slug = target.getAttribute('data-tag');
    if (slug) {
      // Detect base path (works for local dev under /CookBook/ subpath)
      var url = (window.baseUrl || '/CookBook') + '/tags/' + slug + '/';
      // Support ctrl/cmd/middle click to open in new tab
      if (e.metaKey || e.ctrlKey || e.button === 1) {
        window.open(url, '_blank');
      } else {
        window.location.href = url;
      }
    }
  }
});

// Re-render search results when filter changes
if (document.getElementById('showTestCheckbox')) {
  u('#showTestCheckbox').on('change', function () {
    if (lastSearchResult && !u('#searchResults').hasClass('hidden')) {
      populateResults(lastSearchResult);
    }
  });
}

// Service Worker Registration
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register((window.baseUrl || '/CookBook') + '/sw.js').then(registration => {
      console.log('ServiceWorker registration successful with scope: ', registration.scope);
    }, err => {
      console.log('ServiceWorker registration failed: ', err);
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const rootElement = document.documentElement;
  let activeVideoModal = null;

  const closeVideoModal = (modal) => {
    if (!modal) { return; }
    const videoEl = modal.querySelector('[data-video-modal-player]');
    // Use native dialog close
    if (modal.close) {
      modal.close();
    }
    if (videoEl) {
      videoEl.pause();
      videoEl.currentTime = 0;
    }
    if (activeVideoModal === modal) {
      activeVideoModal = null;
    }
  };

  const openVideoModal = (modal) => {
    if (!modal) { return; }
    // Use native dialog showModal
    if (modal.showModal) {
      modal.showModal();
    }
    const videoEl = modal.querySelector('[data-video-modal-player]');
    if (videoEl) {
      videoEl.currentTime = 0;
      videoEl.play();
    }
    activeVideoModal = modal;
  };

  document.querySelectorAll('[data-video-modal-trigger]').forEach((trigger) => {
    const modalId = trigger.getAttribute('data-video-modal-trigger');
    if (!modalId) { return; }
    const modal = document.getElementById(modalId);
    if (!modal) { return; }

    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      openVideoModal(modal);
    });

    // Handle dialog close event to pause video
    modal.addEventListener('close', () => {
      const videoEl = modal.querySelector('[data-video-modal-player]');
      if (videoEl) {
        videoEl.pause();
        videoEl.currentTime = 0;
      }
      if (activeVideoModal === modal) {
        activeVideoModal = null;
      }
    });

    modal.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeVideoModal(modal);
      }
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeVideoModal) {
      closeVideoModal(activeVideoModal);
    }
  });

  const fodmapToggleIcon = document.getElementById('fodmap-toggle-icon');
  if (fodmapToggleIcon) {
    const body = document.body;
    const preference = localStorage.getItem('fodmap-view-enabled');

    if (preference === 'true') {
      body.classList.add('fodmap-view-enabled');
    }

    fodmapToggleIcon.addEventListener('click', (e) => {
      e.preventDefault();
      body.classList.toggle('fodmap-view-enabled');
      if (body.classList.contains('fodmap-view-enabled')) {
        localStorage.setItem('fodmap-view-enabled', 'true');
      } else {
        localStorage.setItem('fodmap-view-enabled', 'false');
      }
    });
  }
});
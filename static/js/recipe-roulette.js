/**
 * Test Recipe Roulette for CookBook
 * 1-click randomizer for queued/test recipes with category filtering,
 * session no-repeat memory, undo history, and "Odkurz najstarsze" weighting.
 */
(function () {
    'use strict';

    const SEEN_STORAGE_KEY = 'cookbook_roulette_seen_v1';
    const MODE_STORAGE_KEY = 'cookbook_roulette_dust_off_v1';
    const MAX_HISTORY = 30;

    const CATEGORY_ORDER = [
        'śniadania',
        'obiady',
        'kolacje',
        'sałatki',
        'desery',
        'napoje',
        'sosy',
        'przekąski'
    ];

    const CATEGORY_META = {
        wszystkie: { label: 'Wszystkie', emoji: '🎲' },
        'śniadania': { label: 'Śniadania', emoji: '☕' },
        obiady: { label: 'Obiady', emoji: '🍽️' },
        kolacje: { label: 'Kolacje', emoji: '🌙' },
        'sałatki': { label: 'Sałatki', emoji: '🥗' },
        desery: { label: 'Desery', emoji: '🍰' },
        napoje: { label: 'Napoje', emoji: '🥤' },
        sosy: { label: 'Sosy', emoji: '🫙' },
        'przekąski': { label: 'Przekąski', emoji: '🍿' }
    };

    const CATEGORY_ALIASES = {
        salatki: 'sałatki',
        sniadania: 'śniadania',
        przekaski: 'przekąski',
        'przekąska': 'przekąski',
        przekaska: 'przekąski'
    };

    let allQueuedRecipes = null;
    let loadingPromise = null;
    let availableCategories = [];
    let categoryCounts = {};
    let activeCategory = 'wszystkie';
    let seenSlugs = loadSeenSlugs();
    let historyStack = [];
    let currentRecipe = null;
    let lastTriggerEl = null;
    let noticeTimer = null;

    // DOM refs (bound on DOMContentLoaded)
    let backdropEl;
    let modalEl;
    let diceBadgeEl;
    let closeBtnEl;
    let catsWrapEl;
    let noticeEl;
    let cardEl;
    let dustOffEl;
    let poolStatusEl;
    let undoBtnEl;
    let rerollBtnEl;
    let openBtnEl;

    function normalizeCategory(raw) {
        if (!raw) return '';
        const cleaned = raw.toString().trim().toLowerCase();
        return CATEGORY_ALIASES[cleaned] || cleaned;
    }

    function extractRecipeCategories(item) {
        const raw = item && item.categories;
        const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
        const out = [];
        list.forEach(entry => {
            const norm = normalizeCategory(entry);
            if (norm && !out.includes(norm)) {
                out.push(norm);
            }
        });
        return out;
    }

    function getCategoryDisplay(catKey) {
        if (CATEGORY_META[catKey]) {
            return CATEGORY_META[catKey];
        }
        const label = catKey ? catKey.charAt(0).toUpperCase() + catKey.slice(1) : 'Inne';
        return { label: label, emoji: '📋' };
    }

    function loadSeenSlugs() {
        try {
            const raw = sessionStorage.getItem(SEEN_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    return new Set(parsed.filter(Boolean));
                }
            }
        } catch (e) {
            // sessionStorage unavailable
        }
        return new Set();
    }

    function saveSeenSlugs() {
        try {
            sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(seenSlugs)));
        } catch (e) {
            // ignore storage errors
        }
    }

    function loadDustOffPreference() {
        try {
            const raw = localStorage.getItem(MODE_STORAGE_KEY);
            if (raw === '0') return false;
            if (raw === '1') return true;
        } catch (e) {
            // ignore
        }
        return true; // Default: "Odkurz najstarsze"
    }

    function saveDustOffPreference(enabled) {
        try {
            localStorage.setItem(MODE_STORAGE_KEY, enabled ? '1' : '0');
        } catch (e) {
            // ignore
        }
    }

    function getBaseUrl() {
        if (typeof window.baseUrl === 'string') {
            return window.baseUrl.replace(/\/$/, '');
        }
        return '/CookBook';
    }

    function fetchQueuedRecipes() {
        if (allQueuedRecipes !== null) {
            return Promise.resolve(allQueuedRecipes);
        }
        if (loadingPromise) {
            return loadingPromise;
        }

        const url = `${getBaseUrl()}/index.json`;
        loadingPromise = fetch(url)
            .then(res => {
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                return res.json();
            })
            .then(data => {
                const items = Array.isArray(data) ? data : [];
                allQueuedRecipes = items
                    .filter(item => {
                        if (!item || item.draft) return false;
                        if (item.section) return item.section === 'queued';
                        return Boolean(item.readyToTest || item.queued);
                    })
                    .map(item => {
                        const cats = extractRecipeCategories(item);
                        const slug = item.slug || item.permalink || item.title || '';
                        const hasCustomImage = typeof item.hasCustomImage === 'boolean'
                            ? item.hasCustomImage
                            : Boolean(item.imageLink && !item.imageLink.includes('defaultImage.avif'));
                        return {
                            title: item.title || 'Bez tytułu',
                            slug: slug,
                            date: item.date || '',
                            tagline: (item.tagline || '').trim(),
                            categories: cats,
                            primaryCategory: cats[0] || '',
                            ingredients: Array.isArray(item.ingredients) ? item.ingredients.filter(Boolean) : [],
                            permalink: item.permalink || '#',
                            imageLink: item.imageLink || '',
                            hasCustomImage: hasCustomImage,
                            calories: item.calories,
                            protein: item.protein,
                            fat: item.fat,
                            carbohydrate: item.carbohydrate
                        };
                    });

                buildCategoryIndex();
                loadingPromise = null;
                return allQueuedRecipes;
            })
            .catch(err => {
                loadingPromise = null;
                throw err;
            });

        return loadingPromise;
    }

    function buildCategoryIndex() {
        const counts = { wszystkie: allQueuedRecipes.length };
        const seenExtra = [];

        allQueuedRecipes.forEach(recipe => {
            recipe.categories.forEach(cat => {
                counts[cat] = (counts[cat] || 0) + 1;
                if (!CATEGORY_ORDER.includes(cat) && !seenExtra.includes(cat)) {
                    seenExtra.push(cat);
                }
            });
        });

        categoryCounts = counts;
        const ordered = CATEGORY_ORDER.filter(cat => (counts[cat] || 0) > 0);
        seenExtra.sort();
        availableCategories = ['wszystkie'].concat(ordered, seenExtra);
    }

    function getPool(catKey) {
        if (!allQueuedRecipes) return [];
        if (!catKey || catKey === 'wszystkie') return allQueuedRecipes;
        return allQueuedRecipes.filter(r => r.categories.includes(catKey));
    }

    function formatQueueAge(dateStr) {
        if (!dateStr) return 'W kolejce';
        const parsed = Date.parse(dateStr);
        if (Number.isNaN(parsed)) return 'W kolejce';
        const diffDays = Math.max(0, Math.round((Date.now() - parsed) / 86400000));
        if (diffDays < 14) return 'Dodano niedawno';
        if (diffDays < 45) return 'W kolejce od ~1 mies.';
        const months = Math.round(diffDays / 30);
        return `W kolejce od ${months} mies.`;
    }

    function pickRecipeFromCandidates(candidates, dustOff) {
        if (candidates.length === 0) return null;
        if (!dustOff || candidates.length === 1) {
            return candidates[Math.floor(Math.random() * candidates.length)];
        }

        const now = Date.now();
        const weights = candidates.map(r => {
            const parsed = r.date ? Date.parse(r.date) : NaN;
            if (Number.isNaN(parsed)) return 1.5;
            const ageDays = Math.max(0, (now - parsed) / 86400000);
            // Weight ranges smoothly from 1.0 (fresh) up to 3.5 (~2+ years old)
            return 1 + Math.min(2.5, (ageDays / 365) * 1.4);
        });

        const total = weights.reduce((sum, w) => sum + w, 0);
        let rnd = Math.random() * total;
        for (let i = 0; i < candidates.length; i++) {
            rnd -= weights[i];
            if (rnd <= 0) return candidates[i];
        }
        return candidates[candidates.length - 1];
    }

    function showNotice(message) {
        if (!noticeEl) return;
        noticeEl.textContent = message;
        noticeEl.hidden = false;
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => {
            if (noticeEl) noticeEl.hidden = true;
        }, 3200);
    }

    function hideNotice() {
        if (!noticeEl) return;
        clearTimeout(noticeTimer);
        noticeEl.hidden = true;
    }

    function renderCategoryChips() {
        if (!catsWrapEl) return;
        catsWrapEl.textContent = '';

        availableCategories.forEach(catKey => {
            const meta = getCategoryDisplay(catKey);
            const isActive = catKey === activeCategory;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'roulette-chip' + (isActive ? ' roulette-chip--active' : '');
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            btn.dataset.catKey = catKey;

            const labelSpan = document.createElement('span');
            labelSpan.textContent = `${meta.emoji} ${meta.label}`;
            btn.appendChild(labelSpan);

            const countSpan = document.createElement('span');
            countSpan.className = 'roulette-chip__count';
            countSpan.textContent = String(categoryCounts[catKey] || 0);
            btn.appendChild(countSpan);

            btn.addEventListener('click', function () {
                if (activeCategory === catKey) {
                    rollNext();
                } else {
                    activeCategory = catKey;
                    renderCategoryChips();
                    rollNext();
                }
            });

            catsWrapEl.appendChild(btn);
        });

        // Keep active category chip scrolled cleanly into view (especially on mobile)
        const activeChip = catsWrapEl.querySelector('.roulette-chip--active');
        if (activeChip && typeof activeChip.scrollIntoView === 'function') {
            requestAnimationFrame(() => {
                activeChip.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
            });
        }
    }

    function createFallbackHeader(catMeta, ageLabel) {
        const wrap = document.createElement('div');
        wrap.className = 'roulette-card__fallback';

        const emblem = document.createElement('div');
        emblem.className = 'roulette-card__fallback-emblem';

        const emojiBox = document.createElement('span');
        emojiBox.className = 'roulette-card__fallback-emoji';
        emojiBox.setAttribute('aria-hidden', 'true');
        emojiBox.textContent = catMeta.emoji;
        emblem.appendChild(emojiBox);

        const textWrap = document.createElement('div');
        textWrap.className = 'roulette-card__fallback-text';
        const strong = document.createElement('strong');
        strong.textContent = `${catMeta.label} • Do przetestowania`;
        const sub = document.createElement('span');
        sub.textContent = 'Brak zdjęcia w kolejce';
        textWrap.appendChild(strong);
        textWrap.appendChild(sub);
        emblem.appendChild(textWrap);

        const agePill = document.createElement('span');
        agePill.className = 'roulette-card__pill roulette-card__pill--age';
        agePill.textContent = `⏳ ${ageLabel}`;

        wrap.appendChild(emblem);
        wrap.appendChild(agePill);
        return wrap;
    }

    function formatMacro(val, suffix) {
        if (val === undefined || val === null || val === '') return '–';
        return suffix ? `${val}${suffix}` : String(val);
    }

    function renderRecipeCard(recipe, animate) {
        if (!cardEl) return;
        cardEl.textContent = '';

        if (!recipe) {
            const empty = document.createElement('div');
            empty.className = 'roulette-empty';
            empty.textContent = 'Brak przepisów testowych do wylosowania.';
            cardEl.appendChild(empty);
            if (openBtnEl) {
                openBtnEl.href = '#';
                openBtnEl.setAttribute('aria-disabled', 'true');
            }
            return;
        }

        if (animate) {
            if (diceBadgeEl) {
                diceBadgeEl.classList.remove('is-spinning');
                void diceBadgeEl.offsetWidth;
                diceBadgeEl.classList.add('is-spinning');
            }
            cardEl.classList.remove('is-rolling');
            void cardEl.offsetWidth;
            cardEl.classList.add('is-rolling');
        }

        const catMeta = getCategoryDisplay(recipe.primaryCategory || 'inne');
        const ageLabel = formatQueueAge(recipe.date);

        // Media header: photo OR compact fallback banner
        if (recipe.hasCustomImage && recipe.imageLink) {
            const media = document.createElement('div');
            media.className = 'roulette-card__media';

            const img = document.createElement('img');
            img.src = recipe.imageLink;
            img.alt = `Zdjęcie przepisu: ${recipe.title}`;
            img.loading = 'eager';
            img.addEventListener('error', function () {
                const fallback = createFallbackHeader(catMeta, ageLabel);
                media.replaceWith(fallback);
            });
            media.appendChild(img);

            const overlay = document.createElement('div');
            overlay.className = 'roulette-card__badges';

            const catPill = document.createElement('span');
            catPill.className = 'roulette-card__pill';
            catPill.textContent = `${catMeta.emoji} ${catMeta.label}`;
            overlay.appendChild(catPill);

            const agePill = document.createElement('span');
            agePill.className = 'roulette-card__pill roulette-card__pill--age';
            agePill.textContent = `⏳ ${ageLabel}`;
            overlay.appendChild(agePill);

            media.appendChild(overlay);
            cardEl.appendChild(media);
        } else {
            cardEl.appendChild(createFallbackHeader(catMeta, ageLabel));
        }

        // Body content
        const body = document.createElement('div');
        body.className = 'roulette-card__body';

        const titleEl = document.createElement('h3');
        titleEl.className = 'roulette-card__title';
        titleEl.textContent = recipe.title;
        body.appendChild(titleEl);

        if (recipe.tagline) {
            const taglineEl = document.createElement('p');
            taglineEl.className = 'roulette-card__tagline';
            taglineEl.textContent = recipe.tagline;
            body.appendChild(taglineEl);
        }

        if (recipe.ingredients.length > 0) {
            const ingLabel = document.createElement('div');
            ingLabel.className = 'roulette-card__ings-label';
            ingLabel.textContent = 'Główne składniki';
            body.appendChild(ingLabel);

            const ingWrap = document.createElement('div');
            ingWrap.className = 'roulette-card__ings';
            recipe.ingredients.slice(0, 6).forEach(ing => {
                const chip = document.createElement('span');
                chip.className = 'roulette-ing-chip';
                chip.textContent = ing;
                ingWrap.appendChild(chip);
            });
            body.appendChild(ingWrap);
        }

        // Macros grid (kcal, protein, fat, carbs)
        const macros = document.createElement('div');
        macros.className = 'roulette-card__macros';
        const macroDefs = [
            { val: formatMacro(recipe.calories, ''), lbl: 'kcal', icon: 'fas fa-fire', color: '#ff6b35' },
            { val: formatMacro(recipe.protein, 'g'), lbl: 'białko', icon: 'fas fa-dumbbell', color: '#4ecdc4' },
            { val: formatMacro(recipe.fat, 'g'), lbl: 'tłuszcz', icon: 'fas fa-droplet', color: '#687935' },
            { val: formatMacro(recipe.carbohydrate, 'g'), lbl: 'węgle', icon: 'fas fa-wheat-awn', color: '#e6b422' }
        ];
        macroDefs.forEach(m => {
            const cell = document.createElement('div');
            cell.className = 'roulette-macro';

            const valRow = document.createElement('div');
            valRow.className = 'roulette-macro__val';
            const icon = document.createElement('i');
            icon.className = m.icon;
            icon.style.color = m.color;
            icon.setAttribute('aria-hidden', 'true');
            const valText = document.createElement('span');
            valText.textContent = m.val;
            valRow.appendChild(icon);
            valRow.appendChild(valText);

            const lbl = document.createElement('div');
            lbl.className = 'roulette-macro__lbl';
            lbl.textContent = m.lbl;

            cell.appendChild(valRow);
            cell.appendChild(lbl);
            macros.appendChild(cell);
        });
        body.appendChild(macros);

        cardEl.appendChild(body);

        // Update footer actions & pool status
        if (openBtnEl) {
            openBtnEl.href = recipe.permalink;
            openBtnEl.removeAttribute('aria-disabled');
        }
        updatePoolAndControls();
    }

    function updatePoolAndControls() {
        const pool = getPool(activeCategory);
        const seenCount = pool.filter(r => seenSlugs.has(r.slug)).length;
        if (poolStatusEl) {
            poolStatusEl.textContent = `Obejrzano ${seenCount}/${pool.length}`;
        }
        if (undoBtnEl) {
            undoBtnEl.disabled = historyStack.length === 0;
        }
    }

    function rollNext() {
        const pool = getPool(activeCategory);
        if (pool.length === 0) {
            renderRecipeCard(null, false);
            return;
        }

        let candidates = pool.filter(r => !seenSlugs.has(r.slug));
        if (candidates.length === 0) {
            // Reset seen state only for this category
            pool.forEach(r => seenSlugs.delete(r.slug));
            candidates = pool.filter(r => !currentRecipe || r.slug !== currentRecipe.slug);
            if (candidates.length === 0) {
                candidates = pool;
            }
            const catMeta = getCategoryDisplay(activeCategory);
            showNotice(`Przejrzano wszystkie w „${catMeta.label}” — losuję od nowa!`);
        }

        if (currentRecipe) {
            historyStack.push(currentRecipe);
            if (historyStack.length > MAX_HISTORY) {
                historyStack.shift();
            }
        }

        const dustOff = dustOffEl ? dustOffEl.checked : true;
        const picked = pickRecipeFromCandidates(candidates, dustOff);
        if (picked) {
            seenSlugs.add(picked.slug);
            saveSeenSlugs();
            currentRecipe = picked;
        }
        renderRecipeCard(currentRecipe, true);
    }

    function stepBack() {
        if (historyStack.length === 0) return;
        currentRecipe = historyStack.pop();
        hideNotice();
        renderRecipeCard(currentRecipe, true);
    }

    function closeMobileNavIfOpen() {
        if (typeof window.closeMobileMenu === 'function') {
            window.closeMobileMenu();
        }
        const active = document.activeElement;
        if (active && active.closest && active.closest('#mobileMenu')) {
            active.blur();
        }
    }

    function openModal(requestedCategory, triggerEl) {
        if (!backdropEl) return;
        closeMobileNavIfOpen();
        lastTriggerEl = triggerEl || document.activeElement;
        hideNotice();

        backdropEl.hidden = false;
        requestAnimationFrame(() => {
            backdropEl.classList.add('is-open');
        });
        document.body.classList.add('roulette-open');

        if (allQueuedRecipes === null) {
            renderLoadingState();
        }

        fetchQueuedRecipes()
            .then(() => {
                const normalized = normalizeCategory(requestedCategory || 'wszystkie') || 'wszystkie';
                if (normalized !== 'wszystkie' && !(categoryCounts[normalized] > 0)) {
                    activeCategory = 'wszystkie';
                    const requestedMeta = getCategoryDisplay(normalized);
                    showNotice(`Brak testowych w kategorii „${requestedMeta.label}” — losuję ze wszystkich.`);
                } else {
                    activeCategory = normalized;
                }

                renderCategoryChips();
                rollNext();

                if (rerollBtnEl) {
                    rerollBtnEl.focus();
                }
            })
            .catch(err => {
                console.error('Roulette index load error:', err);
                renderErrorState();
            });
    }

    function renderLoadingState() {
        if (!cardEl) return;
        cardEl.textContent = '';
        const box = document.createElement('div');
        box.className = 'roulette-loading';
        const icon = document.createElement('i');
        icon.className = 'fas fa-dice fa-spin';
        icon.setAttribute('aria-hidden', 'true');
        const txt = document.createElement('span');
        txt.textContent = 'Ładowanie kolejki przepisów...';
        box.appendChild(icon);
        box.appendChild(txt);
        cardEl.appendChild(box);
    }

    function renderErrorState() {
        if (!cardEl) return;
        cardEl.textContent = '';
        const box = document.createElement('div');
        box.className = 'roulette-empty';
        box.textContent = 'Nie udało się załadować listy przepisów. Spróbuj ponownie za chwilę.';
        cardEl.appendChild(box);
    }

    function closeModal() {
        if (!backdropEl || backdropEl.hidden) return;
        backdropEl.classList.remove('is-open');
        document.body.classList.remove('roulette-open');
        backdropEl.hidden = true;
        hideNotice();

        if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
            lastTriggerEl.focus();
        }
    }

    function isModalOpen() {
        return Boolean(backdropEl && !backdropEl.hidden);
    }

    function handleKeydown(e) {
        if (!isModalOpen()) return;

        if (e.key === 'Escape') {
            e.preventDefault();
            closeModal();
            return;
        }

        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        const isInteractiveControl = tag === 'input' || tag === 'textarea' || tag === 'select';
        if (isInteractiveControl) return;

        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            stepBack();
            return;
        }

        if (e.key === 'r' || e.key === 'R') {
            e.preventDefault();
            rollNext();
            return;
        }

        if (e.key === ' ') {
            // Avoid hijacking Space when user deliberately focuses a category chip or close button
            const isChipOrClose = e.target && (
                e.target.classList.contains('roulette-chip') ||
                e.target.id === 'rouletteCloseBtn' ||
                e.target.id === 'rouletteUndoBtn' ||
                e.target.id === 'rouletteOpenBtn'
            );
            if (!isChipOrClose) {
                e.preventDefault();
                rollNext();
            }
            return;
        }

        if (e.key === 'Enter' && currentRecipe && currentRecipe.permalink) {
            const isOtherButton = e.target && (
                e.target.tagName.toLowerCase() === 'button' ||
                e.target.tagName.toLowerCase() === 'a'
            );
            if (!isOtherButton) {
                e.preventDefault();
                window.location.href = currentRecipe.permalink;
            }
        }
    }

    function init() {
        backdropEl = document.getElementById('rouletteBackdrop');
        modalEl = document.getElementById('rouletteModal');
        diceBadgeEl = document.getElementById('rouletteDiceBadge');
        closeBtnEl = document.getElementById('rouletteCloseBtn');
        catsWrapEl = document.getElementById('rouletteCategoryChips');
        noticeEl = document.getElementById('rouletteNotice');
        cardEl = document.getElementById('rouletteCard');
        dustOffEl = document.getElementById('rouletteDustOffToggle');
        poolStatusEl = document.getElementById('roulettePoolStatus');
        undoBtnEl = document.getElementById('rouletteUndoBtn');
        rerollBtnEl = document.getElementById('rouletteRerollBtn');
        openBtnEl = document.getElementById('rouletteOpenBtn');

        if (!backdropEl || !modalEl) return;

        if (dustOffEl) {
            dustOffEl.checked = loadDustOffPreference();
            dustOffEl.addEventListener('change', function () {
                saveDustOffPreference(dustOffEl.checked);
            });
        }

        // Bind all triggers (navbar button + /queued/ banner CTA + /queued/ category chips)
        document.addEventListener('click', function (e) {
            const trigger = e.target && e.target.closest ? e.target.closest('[data-roulette-trigger]') : null;
            if (!trigger) return;
            e.preventDefault();
            const cat = trigger.getAttribute('data-roulette-category') || 'wszystkie';
            openModal(cat, trigger);
        });

        if (closeBtnEl) {
            closeBtnEl.addEventListener('click', closeModal);
        }
        if (rerollBtnEl) {
            rerollBtnEl.addEventListener('click', rollNext);
        }
        if (undoBtnEl) {
            undoBtnEl.addEventListener('click', stepBack);
        }

        backdropEl.addEventListener('click', function (e) {
            if (e.target === backdropEl) {
                closeModal();
            }
        });

        document.addEventListener('keydown', handleKeydown);

        // Expose lightweight API for debugging / extensions
        window.CookBookRoulette = {
            open: openModal,
            close: closeModal,
            roll: rollNext
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

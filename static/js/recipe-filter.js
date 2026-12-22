// Recipe Filter for Recipe Cookbook
// Handles multi-select category & ingredient filtering, recipe type toggles, and custom sort dropdown

(function () {
    'use strict';

    let allIngredients = new Set();
    let selectedIngredients = new Set();
    let allCategories = new Set();
    let selectedCategories = new Set();
    let allRecipeCards = [];
    let totalRecipes = 0;
    let isExpanded = false;
    let defaultShowTest = false;
    let showOfficialRecipes = true;
    let showTestRecipes = false;
    let currentSortValue = 'default';

    const SORT_LABELS = {
        'default': 'Domyślnie',
        'rating-desc': 'Ocena: od najwyższej',
        'rating-asc': 'Ocena: od najniższej'
    };

    // Initialize the filter on page load
    function init() {
        allRecipeCards = document.querySelectorAll('.recipe-grid > .recipe-grid-item[data-ingredients]');
        totalRecipes = allRecipeCards.length;

        if (totalRecipes === 0) {
            return;
        }

        const filterContainer = document.getElementById('filterContainer');
        defaultShowTest = Boolean(filterContainer && filterContainer.getAttribute('data-default-show-test') === 'true');
        showTestRecipes = defaultShowTest;
        showOfficialRecipes = true;

        const officialCheckbox = document.getElementById('showOfficialCheckbox');
        const testCheckbox = document.getElementById('showTestCheckbox');
        if (officialCheckbox) {
            officialCheckbox.checked = showOfficialRecipes;
        }
        if (testCheckbox) {
            testCheckbox.checked = showTestRecipes;
        }
        syncTypePillStates();

        extractAllIngredients();
        extractAllCategories();
        populateIngredientsDropdown();
        populateCategoriesDropdown();
        attachEventListeners();

        const sortSelect = document.getElementById('sortSelect');
        if (sortSelect && sortSelect.value) {
            currentSortValue = sortSelect.value;
            syncSortDropdownUI(currentSortValue);
        }

        updateAllFilterUI();
    }

    // Extract all unique ingredients from recipe cards
    function extractAllIngredients() {
        allRecipeCards.forEach(card => {
            const ingredientsAttr = card.getAttribute('data-ingredients');
            if (ingredientsAttr && ingredientsAttr !== 'null') {
                try {
                    const ingredients = JSON.parse(ingredientsAttr);
                    if (Array.isArray(ingredients)) {
                        ingredients.forEach(ingredient => {
                            if (ingredient && ingredient.trim()) {
                                allIngredients.add(ingredient.trim().toLowerCase());
                            }
                        });
                    }
                } catch (e) {
                    console.error('Error parsing ingredients:', e);
                }
            }
        });
    }

    // Extract all unique categories from recipe cards
    function extractAllCategories() {
        allRecipeCards.forEach(card => {
            const categoriesAttr = card.getAttribute('data-categories');
            if (categoriesAttr && categoriesAttr !== 'null') {
                try {
                    const categories = JSON.parse(categoriesAttr);
                    if (Array.isArray(categories)) {
                        categories.forEach(category => {
                            if (category && category.trim()) {
                                allCategories.add(category.trim().toLowerCase());
                            }
                        });
                    }
                } catch (e) {
                    console.error('Error parsing categories:', e);
                }
            }
        });
    }

    // Create a modern checkbox option label for dropdowns
    function createDropdownOption(value, onToggle) {
        const label = document.createElement('label');
        label.className = 'filter-dropdown__option';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'filter-dropdown__checkbox';
        checkbox.value = value;

        const text = document.createElement('span');
        text.className = 'filter-dropdown__option-text';
        text.textContent = capitalizeFirst(value);

        label.appendChild(checkbox);
        label.appendChild(text);

        checkbox.addEventListener('change', function () {
            label.classList.toggle('is-selected', this.checked);
            onToggle(this.value, this.checked);
            updateAllFilterUI();
        });

        return label;
    }

    // Populate the ingredients dropdown with checkboxes
    function populateIngredientsDropdown() {
        const ingredientList = document.getElementById('ingredientList');
        if (!ingredientList) return;

        ingredientList.innerHTML = '';

        if (allIngredients.size === 0) {
            ingredientList.innerHTML = '<div class="filter-dropdown__empty">Brak składników do filtrowania</div>';
            return;
        }

        const sortedIngredients = Array.from(allIngredients).sort((a, b) => a.localeCompare(b, 'pl'));
        sortedIngredients.forEach(ingredient => {
            const option = createDropdownOption(ingredient, (val, checked) => {
                if (checked) {
                    selectedIngredients.add(val);
                } else {
                    selectedIngredients.delete(val);
                }
            });
            ingredientList.appendChild(option);
        });
    }

    // Populate the categories dropdown with checkboxes
    function populateCategoriesDropdown() {
        const categoryList = document.getElementById('categoryList');
        if (!categoryList) return;

        categoryList.innerHTML = '';

        if (allCategories.size === 0) {
            categoryList.innerHTML = '<div class="filter-dropdown__empty">Brak kategorii do filtrowania</div>';
            return;
        }

        const sortedCategories = Array.from(allCategories).sort((a, b) => a.localeCompare(b, 'pl'));
        sortedCategories.forEach(category => {
            const option = createDropdownOption(category, (val, checked) => {
                if (checked) {
                    selectedCategories.add(val);
                } else {
                    selectedCategories.delete(val);
                }
            });
            categoryList.appendChild(option);
        });
    }

    // Sync active visual state on recipe type pill labels
    function syncTypePillStates() {
        ['showOfficialCheckbox', 'showTestCheckbox'].forEach(id => {
            const input = document.getElementById(id);
            if (input && input.parentElement && input.parentElement.classList.contains('filter-type-pill')) {
                input.parentElement.classList.toggle('is-checked', input.checked);
            }
        });
    }

    // Close all dropdowns except the optional excluded one
    function closeAllDropdowns(exceptDropdown = null) {
        const ids = ['categoryDropdown', 'ingredientDropdown', 'sortDropdown'];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (el && el !== exceptDropdown && el.open) {
                el.open = false;
            }
        });
    }

    // Sync custom sort dropdown UI from the select value
    function syncSortDropdownUI(value) {
        const normalized = SORT_LABELS[value] ? value : 'default';
        currentSortValue = normalized;

        const sortDropdown = document.getElementById('sortDropdown');
        const sortLabel = document.getElementById('sortDropdownLabel');
        if (sortLabel) {
            sortLabel.textContent = SORT_LABELS[normalized];
        }
        if (sortDropdown) {
            sortDropdown.classList.toggle('has-selection', normalized !== 'default');
            sortDropdown.querySelectorAll('.filter-sort-option').forEach(btn => {
                const isSelected = btn.getAttribute('data-sort-value') === normalized;
                btn.classList.toggle('is-selected', isSelected);
                btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
            });
        }
    }

    // Attach event listeners to UI controls
    function attachEventListeners() {
        const ingredientDropdown = document.getElementById('ingredientDropdown');
        const categoryDropdown = document.getElementById('categoryDropdown');
        const sortDropdown = document.getElementById('sortDropdown');
        const ingredientSearch = document.getElementById('ingredientSearch');
        const categorySearch = document.getElementById('categorySearch');
        const sortSelect = document.getElementById('sortSelect');

        // Official recipes checkbox
        const officialCheckbox = document.getElementById('showOfficialCheckbox');
        if (officialCheckbox) {
            officialCheckbox.addEventListener('change', function () {
                showOfficialRecipes = this.checked;
                syncTypePillStates();
                updateAllFilterUI();
            });
        }

        // Test recipes checkbox (readyToTest)
        const testCheckbox = document.getElementById('showTestCheckbox');
        if (testCheckbox) {
            testCheckbox.addEventListener('change', function () {
                showTestRecipes = this.checked;
                syncTypePillStates();
                updateAllFilterUI();
            });
        }

        // Toggle filter expand/collapse
        const filterToggle = document.getElementById('filterToggle');
        if (filterToggle) {
            filterToggle.addEventListener('click', toggleFilter);
        }

        // Close filter button
        const closeFilter = document.getElementById('closeFilter');
        if (closeFilter) {
            closeFilter.addEventListener('click', collapseFilter);
        }

        // Dropdown mutual exclusion & focus management
        [
            { el: categoryDropdown, search: categorySearch },
            { el: ingredientDropdown, search: ingredientSearch },
            { el: sortDropdown, search: null }
        ].forEach(({ el, search }) => {
            if (!el) return;

            el.addEventListener('toggle', function () {
                if (el.open) {
                    closeAllDropdowns(el);
                    if (search) {
                        setTimeout(() => search.focus(), 60);
                    }
                }
            });

            const menu = el.querySelector('.filter-dropdown__menu');
            if (menu) {
                menu.addEventListener('click', function (e) {
                    e.stopPropagation();
                });
            }
        });

        // Close dropdowns when clicking outside
        document.addEventListener('click', function (e) {
            [categoryDropdown, ingredientDropdown, sortDropdown].forEach(dd => {
                if (dd && dd.open && !dd.contains(e.target)) {
                    dd.open = false;
                }
            });
        });

        // Close open dropdown on Escape and return focus to its summary
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            const openDropdown = [categoryDropdown, ingredientDropdown, sortDropdown].find(dd => dd && dd.open);
            if (openDropdown) {
                openDropdown.open = false;
                const summary = openDropdown.querySelector('summary');
                if (summary) summary.focus();
            }
        });

        // Custom sort option clicks
        if (sortDropdown) {
            sortDropdown.querySelectorAll('.filter-sort-option').forEach(btn => {
                btn.addEventListener('click', function () {
                    const value = this.getAttribute('data-sort-value') || 'default';
                    syncSortDropdownUI(value);
                    sortDropdown.open = false;
                    if (sortSelect && sortSelect.value !== value) {
                        sortSelect.value = value;
                        sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                    updateAllFilterUI();
                });
            });
        }

        // Keep custom sort dropdown synced if native select changes elsewhere
        if (sortSelect) {
            sortSelect.addEventListener('change', function () {
                syncSortDropdownUI(this.value);
                updateQuickStatus();
                updateControlStates();
            });
        }

        // Clear all filters button
        const clearButton = document.getElementById('clearFilters');
        if (clearButton) {
            clearButton.addEventListener('click', clearAllFilters);
        }

        // Clear individual dropdown buttons in footer
        document.querySelectorAll('[data-clear-dropdown]').forEach(btn => {
            btn.addEventListener('click', function () {
                const target = this.getAttribute('data-clear-dropdown');
                if (target === 'category') {
                    clearCategories();
                } else if (target === 'ingredient') {
                    clearIngredients();
                }
            });
        });

        // Close ("Gotowe") buttons in dropdown footers
        document.querySelectorAll('[data-close-dropdown]').forEach(btn => {
            btn.addEventListener('click', function () {
                const dd = document.getElementById(this.getAttribute('data-close-dropdown'));
                if (dd) {
                    dd.open = false;
                    const summary = dd.querySelector('summary');
                    if (summary) summary.focus();
                }
            });
        });

        // Search input clear buttons
        document.querySelectorAll('[data-clear-search]').forEach(btn => {
            btn.addEventListener('click', function () {
                const inputId = this.getAttribute('data-clear-search');
                const input = document.getElementById(inputId);
                if (!input) return;
                input.value = '';
                this.hidden = true;
                if (inputId === 'categorySearch') {
                    filterCategoryList();
                } else if (inputId === 'ingredientSearch') {
                    filterIngredientList();
                }
                input.focus();
            });
        });

        // Search inputs
        if (ingredientSearch) {
            ingredientSearch.addEventListener('input', filterIngredientList);
            ingredientSearch.addEventListener('click', e => e.stopPropagation());
        }

        if (categorySearch) {
            categorySearch.addEventListener('input', filterCategoryList);
            categorySearch.addEventListener('click', e => e.stopPropagation());
        }
    }

    // Toggle filter panel
    function toggleFilter() {
        if (isExpanded) {
            collapseFilter();
        } else {
            expandFilter();
        }
    }

    // Expand filter panel
    function expandFilter() {
        const filterExpanded = document.getElementById('filterExpanded');
        const filterToggle = document.getElementById('filterToggle');

        if (filterExpanded && filterToggle) {
            filterExpanded.style.display = 'block';
            filterToggle.setAttribute('data-expanded', 'true');
            filterToggle.setAttribute('aria-expanded', 'true');
            filterToggle.classList.add('is-active');
            isExpanded = true;
        }
    }

    // Collapse filter panel
    function collapseFilter() {
        const filterExpanded = document.getElementById('filterExpanded');
        const filterToggle = document.getElementById('filterToggle');

        closeAllDropdowns();

        if (filterExpanded && filterToggle) {
            filterExpanded.style.display = 'none';
            filterToggle.removeAttribute('data-expanded');
            filterToggle.setAttribute('aria-expanded', 'false');
            filterToggle.classList.remove('is-active');
            isExpanded = false;
        }
    }

    // Count how many non-default filters/sort are currently active
    function getActiveFilterCount() {
        let count = selectedCategories.size + selectedIngredients.size;
        if (showOfficialRecipes !== true) count++;
        if (showTestRecipes !== defaultShowTest) count++;
        if (currentSortValue !== 'default') count++;
        return count;
    }

    // Update trigger badges, dropdown footers, toggle badge, and clear button state
    function updateControlStates() {
        const catCount = selectedCategories.size;
        const ingCount = selectedIngredients.size;
        const activeCount = getActiveFilterCount();

        const catBadge = document.getElementById('categoryBadge');
        const catDropdown = document.getElementById('categoryDropdown');
        const catFooter = document.getElementById('categoryFooter');
        const catFooterCount = document.getElementById('categoryFooterCount');
        if (catBadge) {
            catBadge.textContent = String(catCount);
            catBadge.hidden = catCount === 0;
        }
        if (catDropdown) {
            catDropdown.classList.toggle('has-selection', catCount > 0);
        }
        if (catFooter) {
            catFooter.hidden = catCount === 0;
        }
        if (catFooterCount) {
            catFooterCount.textContent = `Wybrano: ${catCount}`;
        }

        const ingBadge = document.getElementById('ingredientBadge');
        const ingDropdown = document.getElementById('ingredientDropdown');
        const ingFooter = document.getElementById('ingredientFooter');
        const ingFooterCount = document.getElementById('ingredientFooterCount');
        if (ingBadge) {
            ingBadge.textContent = String(ingCount);
            ingBadge.hidden = ingCount === 0;
        }
        if (ingDropdown) {
            ingDropdown.classList.toggle('has-selection', ingCount > 0);
        }
        if (ingFooter) {
            ingFooter.hidden = ingCount === 0;
        }
        if (ingFooterCount) {
            ingFooterCount.textContent = `Wybrano: ${ingCount}`;
        }

        const filterActiveCount = document.getElementById('filterActiveCount');
        const filterToggle = document.getElementById('filterToggle');
        if (filterActiveCount) {
            filterActiveCount.textContent = String(activeCount);
            filterActiveCount.hidden = activeCount === 0;
        }
        if (filterToggle) {
            filterToggle.classList.toggle('has-filters', activeCount > 0);
        }

        const clearBtn = document.getElementById('clearFilters');
        if (clearBtn) {
            clearBtn.disabled = activeCount === 0;
        }

        const activeBar = document.getElementById('filterActiveBar');
        if (activeBar) {
            activeBar.hidden = (catCount + ingCount) === 0;
        }
    }

    // Update quick status pills next to the toggle button
    function updateQuickStatus() {
        const quickStatus = document.getElementById('quickFilterStatus');
        if (!quickStatus) return;

        const pills = [];

        if (selectedCategories.size > 0) {
            const count = selectedCategories.size;
            pills.push(`<span class="filter-status-pill"><i class="fas fa-folder-open" aria-hidden="true"></i>${count} ${pluralizeCategory(count)}</span>`);
        }

        if (selectedIngredients.size > 0) {
            const count = selectedIngredients.size;
            pills.push(`<span class="filter-status-pill"><i class="fas fa-carrot" aria-hidden="true"></i>${count} ${pluralizeIngredient(count)}</span>`);
        }

        if (showOfficialRecipes !== true || showTestRecipes !== defaultShowTest) {
            if (showOfficialRecipes && showTestRecipes) {
                pills.push('<span class="filter-status-pill"><i class="fas fa-layer-group" aria-hidden="true"></i>Oficjalne + testowe</span>');
            } else if (!showOfficialRecipes && showTestRecipes) {
                pills.push('<span class="filter-status-pill"><i class="fas fa-flask" aria-hidden="true"></i>Tylko testowe</span>');
            } else if (showOfficialRecipes && !showTestRecipes) {
                pills.push('<span class="filter-status-pill"><i class="fas fa-check-circle" aria-hidden="true"></i>Tylko oficjalne</span>');
            } else {
                pills.push('<span class="filter-status-pill"><i class="fas fa-eye-slash" aria-hidden="true"></i>Wszystkie ukryte</span>');
            }
        }

        if (currentSortValue !== 'default') {
            pills.push(`<span class="filter-status-pill"><i class="fas fa-arrow-down-wide-short" aria-hidden="true"></i>${SORT_LABELS[currentSortValue]}</span>`);
        }

        quickStatus.innerHTML = pills.join('');
    }

    // Create a removable chip element
    function createChip(labelText, modifierClass, onRemove) {
        const chip = document.createElement('span');
        chip.className = `filter-chip ${modifierClass}`;

        const text = document.createElement('span');
        text.textContent = labelText;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'filter-chip__remove';
        removeBtn.setAttribute('aria-label', `Usuń filtr: ${labelText}`);
        removeBtn.innerHTML = '<i class="fas fa-times" aria-hidden="true"></i>';
        removeBtn.addEventListener('click', onRemove);

        chip.appendChild(text);
        chip.appendChild(removeBtn);
        return chip;
    }

    // Update the display of selected ingredients as removable chips
    function updateSelectedDisplay() {
        const container = document.getElementById('selectedIngredients');
        if (!container) return;

        container.innerHTML = '';
        selectedIngredients.forEach(ingredient => {
            const chip = createChip(capitalizeFirst(ingredient), 'filter-chip--ingredient', () => removeIngredient(ingredient));
            container.appendChild(chip);
        });
    }

    // Update the display of selected categories as removable chips
    function updateSelectedCategoriesDisplay() {
        const container = document.getElementById('selectedCategories');
        if (!container) return;

        container.innerHTML = '';
        selectedCategories.forEach(category => {
            const chip = createChip(capitalizeFirst(category), 'filter-chip--category', () => removeCategory(category));
            container.appendChild(chip);
        });
    }

    // Refresh all filter UI pieces and re-filter recipe cards
    function updateAllFilterUI() {
        updateSelectedCategoriesDisplay();
        updateSelectedDisplay();
        updateQuickStatus();
        updateControlStates();
        filterRecipes();
    }

    // Remove a specific ingredient from selection
    function removeIngredient(ingredient) {
        selectedIngredients.delete(ingredient);

        document.querySelectorAll('#ingredientList input[type="checkbox"]').forEach(checkbox => {
            if (checkbox.value === ingredient) {
                checkbox.checked = false;
                const option = checkbox.closest('.filter-dropdown__option');
                if (option) option.classList.remove('is-selected');
            }
        });

        updateAllFilterUI();
    }

    // Remove a specific category from selection
    function removeCategory(category) {
        selectedCategories.delete(category);

        document.querySelectorAll('#categoryList input[type="checkbox"]').forEach(checkbox => {
            if (checkbox.value === category) {
                checkbox.checked = false;
                const option = checkbox.closest('.filter-dropdown__option');
                if (option) option.classList.remove('is-selected');
            }
        });

        updateAllFilterUI();
    }

    // Clear only categories
    function clearCategories() {
        selectedCategories.clear();
        document.querySelectorAll('#categoryList input[type="checkbox"]').forEach(checkbox => {
            checkbox.checked = false;
            const option = checkbox.closest('.filter-dropdown__option');
            if (option) option.classList.remove('is-selected');
        });
        updateAllFilterUI();
    }

    // Clear only ingredients
    function clearIngredients() {
        selectedIngredients.clear();
        document.querySelectorAll('#ingredientList input[type="checkbox"]').forEach(checkbox => {
            checkbox.checked = false;
            const option = checkbox.closest('.filter-dropdown__option');
            if (option) option.classList.remove('is-selected');
        });
        updateAllFilterUI();
    }

    // Clear all selected filters, reset recipe type toggles to page defaults, and reset sort
    function clearAllFilters() {
        selectedIngredients.clear();
        selectedCategories.clear();

        document.querySelectorAll('#ingredientList input[type="checkbox"], #categoryList input[type="checkbox"]').forEach(checkbox => {
            checkbox.checked = false;
            const option = checkbox.closest('.filter-dropdown__option');
            if (option) option.classList.remove('is-selected');
        });

        // Clear search inputs inside dropdowns
        const categorySearch = document.getElementById('categorySearch');
        const ingredientSearch = document.getElementById('ingredientSearch');
        if (categorySearch) {
            categorySearch.value = '';
            filterCategoryList();
        }
        if (ingredientSearch) {
            ingredientSearch.value = '';
            filterIngredientList();
        }

        // Reset recipe type toggles to page defaults
        showOfficialRecipes = true;
        showTestRecipes = defaultShowTest;
        const officialCheckbox = document.getElementById('showOfficialCheckbox');
        const testCheckbox = document.getElementById('showTestCheckbox');
        if (officialCheckbox) officialCheckbox.checked = showOfficialRecipes;
        if (testCheckbox) testCheckbox.checked = showTestRecipes;
        syncTypePillStates();

        // Reset sort to default without reloading the page
        const sortSelect = document.getElementById('sortSelect');
        if (sortSelect && sortSelect.value !== 'default') {
            sortSelect.value = 'default';
            syncSortDropdownUI('default');
            sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
            syncSortDropdownUI('default');
        }

        updateAllFilterUI();
    }

    // Filter a dropdown option list based on search input
    function filterDropdownList(inputId, listSelector, emptyId) {
        const searchInput = document.getElementById(inputId);
        if (!searchInput) return;

        const clearBtn = document.querySelector(`[data-clear-search="${inputId}"]`);
        const rawValue = searchInput.value;
        if (clearBtn) {
            clearBtn.hidden = rawValue.length === 0;
        }

        const searchTerm = rawValue.toLowerCase().trim();
        const items = document.querySelectorAll(`${listSelector} .filter-dropdown__option`);
        let visibleCount = 0;

        items.forEach(item => {
            const text = item.textContent.toLowerCase();
            const matches = text.includes(searchTerm);
            item.style.display = matches ? '' : 'none';
            if (matches) visibleCount++;
        });

        const emptyEl = document.getElementById(emptyId);
        if (emptyEl) {
            emptyEl.hidden = items.length === 0 || visibleCount > 0;
        }
    }

    function filterCategoryList() {
        filterDropdownList('categorySearch', '#categoryList', 'categoryEmpty');
    }

    function filterIngredientList() {
        filterDropdownList('ingredientSearch', '#ingredientList', 'ingredientEmpty');
    }

    // Filter recipes based on selected categories, ingredients AND recipe type (official/test)
    function filterRecipes() {
        let visibleCount = 0;

        allRecipeCards.forEach(card => {
            const ingredientsAttr = card.getAttribute('data-ingredients');
            const categoriesAttr = card.getAttribute('data-categories');
            const isDraft = card.getAttribute('data-draft') === 'true';
            const readyToTestAttr = card.getAttribute('data-ready-to-test');
            const isReadyToTest = readyToTestAttr === 'true' || readyToTestAttr === 'True';
            let shouldShow = true;

            if (isDraft) {
                shouldShow = false;
            } else if (isReadyToTest) {
                if (!showTestRecipes) shouldShow = false;
            } else {
                if (!showOfficialRecipes) shouldShow = false;
            }

            if (shouldShow && selectedCategories.size > 0) {
                if (!categoriesAttr || categoriesAttr === 'null') {
                    shouldShow = false;
                } else {
                    try {
                        const recipeCategories = JSON.parse(categoriesAttr);
                        if (!Array.isArray(recipeCategories)) {
                            shouldShow = false;
                        } else {
                            const normalized = recipeCategories.map(c => c.trim().toLowerCase());
                            shouldShow = Array.from(selectedCategories).some(cat => normalized.includes(cat));
                        }
                    } catch (e) {
                        shouldShow = false;
                    }
                }
            }

            if (shouldShow && selectedIngredients.size > 0) {
                if (!ingredientsAttr || ingredientsAttr === 'null') {
                    shouldShow = false;
                } else {
                    try {
                        const recipeIngredients = JSON.parse(ingredientsAttr);
                        if (!Array.isArray(recipeIngredients)) {
                            shouldShow = false;
                        } else {
                            const normalized = recipeIngredients.map(i => i.trim().toLowerCase());
                            shouldShow = Array.from(selectedIngredients).every(ing => normalized.includes(ing));
                        }
                    } catch (e) {
                        shouldShow = false;
                    }
                }
            }

            if (shouldShow) {
                card.style.display = '';
                visibleCount++;
            } else {
                card.style.setProperty('display', 'none', 'important');
            }
        });

        updateResultsCount(visibleCount);
    }

    // Update the results count pill in the panel header
    function updateResultsCount(visibleCount = null) {
        const resultsCount = document.getElementById('resultsCount');
        const resultsPill = document.getElementById('filterResults');
        if (!resultsCount) return;

        const count = visibleCount !== null ? visibleCount : totalRecipes;

        let statusText = '';
        if (showOfficialRecipes && showTestRecipes) {
            statusText = 'Wszystkie';
        } else if (showOfficialRecipes && !showTestRecipes) {
            statusText = 'Oficjalne';
        } else if (!showOfficialRecipes && showTestRecipes) {
            statusText = 'Testowe';
        } else {
            statusText = 'Ukryte';
        }

        const hasSelection = selectedIngredients.size > 0 || selectedCategories.size > 0;

        if (count === 0) {
            resultsCount.textContent = 'Brak pasujących przepisów';
            if (resultsPill) resultsPill.classList.add('is-warning');
        } else if (!hasSelection) {
            resultsCount.textContent = `${statusText}: ${count}`;
            if (resultsPill) resultsPill.classList.remove('is-warning');
        } else {
            resultsCount.textContent = `${count} z ${totalRecipes}`;
            if (resultsPill) resultsPill.classList.remove('is-warning');
        }
    }

    function pluralizeIngredient(count) {
        const mod10 = count % 10;
        const mod100 = count % 100;
        if (count === 1) return 'składnik';
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'składniki';
        return 'składników';
    }

    function pluralizeCategory(count) {
        const mod10 = count % 10;
        const mod100 = count % 100;
        if (count === 1) return 'kategoria';
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'kategorie';
        return 'kategorii';
    }

    function capitalizeFirst(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();

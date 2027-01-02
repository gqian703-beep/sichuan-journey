(() => {
  'use strict';

  const categoryNames = {
    itineraries: 'Itineraries',
    'seasonal-travel': 'Seasonal Travel',
    'travel-planning': 'Travel Planning',
    'culture-history': 'Culture & History',
    'food-culture': 'Food & Local Life'
  };

  const pathParts = window.location.pathname
    .split('/')
    .filter(Boolean);

  const grid =
    document.getElementById('all-articles-container') ||
    document.getElementById('category-articles-container') ||
    document.getElementById('article-directory');

  if (!grid) return;

  const isHomeListing =
    grid.id === 'all-articles-container';

  const isCategoryTopic =
    grid.id === 'category-articles-container';

  const isCategoryArchive =
    grid.id === 'article-directory' &&
    pathParts[0] === 'travel-articles' &&
    pathParts[2] === 'all';

  const currentCategory =
    isCategoryTopic || isCategoryArchive
      ? pathParts[1]
      : null;

  if (
    (isCategoryTopic || isCategoryArchive) &&
    !categoryNames[currentCategory]
  ) {
    console.error('Unknown article category:', currentCategory);
    return;
  }

  const search = document.getElementById('article-search');
  const categoryFilter = document.getElementById('article-category-filter');
  const sort = document.getElementById('article-sort');
  const count = document.getElementById('article-results-count');
  const pagination = document.getElementById('article-pagination');

  const pageSize = 12;
  const previewLimit = 4;

  let cards = [];
  let page = 1;

  function formatDate(value) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return '';
    }

    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(date);
  }

  function createCard(article) {
    if (
      !article.url ||
      !article.title ||
      !article.category ||
      !article.url.startsWith('/travel-articles/')
    ) {
      throw new Error('Invalid article record: ' + JSON.stringify(article));
    }

    const card = document.createElement('a');
    card.className = 'article';
    card.href = article.url;
    card.dataset.category = article.category;
    card.dataset.date = article.date || '';
    card.setAttribute('aria-label', 'Read ' + article.title);

    const copy = document.createElement('div');
    copy.className = 'artcopy';

    const meta = document.createElement('p');
    meta.className = 'meta';

    const dateText = formatDate(article.date);
    meta.textContent =
      (categoryNames[article.category] || article.category) +
      (dateText ? ' · ' + dateText : '');

    const heading = document.createElement('h3');
    heading.textContent = article.title;

    const description = document.createElement('p');
    description.textContent = article.description || '';

    const readMore = document.createElement('span');
    readMore.className = 'read-more';
    readMore.textContent = 'Read Article →';

    copy.append(meta, heading, description, readMore);
    card.appendChild(copy);

    return card;
  }

  function sortArticles(items) {
    return [...items].sort((a, b) => {
      const dateA = a.date || '';
      const dateB = b.date || '';

      if (dateA !== dateB) {
        return dateB.localeCompare(dateA);
      }

      return a.title.localeCompare(b.title);
    });
  }

  function updateViewAll(total) {
    const marker = document.querySelector(
      '.category-view-all[data-generated-view-all] a'
    );

    if (!marker) {
      throw new Error('Category View All link not found.');
    }

    marker.textContent =
      `View all ${total} ${categoryNames[currentCategory]} articles →`;
  }

  function replaceCards(items) {
    // Remove only article cards. Preserve pagination and other page elements.
    Array.from(grid.children).forEach(element => {
      if (element.classList.contains('article')) {
        element.remove();
      }
    });

    cards = items.map(createCard);

    cards.forEach(card => grid.appendChild(card));
  }

  function filteredCards() {
    const term = (search?.value || '').toLocaleLowerCase().trim();
    const selectedCategory = categoryFilter?.value || 'all';

    const result = cards.filter(card => {
      const matchesCategory =
        selectedCategory === 'all' ||
        card.dataset.category === selectedCategory;

      const matchesSearch =
        !term ||
        card.textContent.toLocaleLowerCase().includes(term);

      return matchesCategory && matchesSearch;
    });

    result.sort((a, b) => {
      const dateA = a.dataset.date || '';
      const dateB = b.dataset.date || '';

      if (!dateA && dateB) return 1;
      if (dateA && !dateB) return -1;

      const comparison = dateA.localeCompare(dateB);

      return sort?.value === 'oldest'
        ? comparison
        : -comparison;
    });

    return result;
  }

  function render() {
    const results = filteredCards();
    const totalPages = Math.max(
      1,
      Math.ceil(results.length / pageSize)
    );

    page = Math.min(page, totalPages);

    const start = (page - 1) * pageSize;
    const visible = new Set(
      results.slice(start, start + pageSize)
    );

    cards.forEach(card => {
      card.hidden = !visible.has(card);
    });

    if (count) {
      count.textContent = results.length
        ? `Showing ${start + 1}–${Math.min(start + pageSize, results.length)} of ${results.length} articles`
        : 'No articles match your search. Try another keyword or category.';
    }

    if (!pagination) return;

    pagination.innerHTML = '';

    function addButton(label, target, disabled, current = false) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = disabled;

      if (current) {
        button.setAttribute('aria-current', 'page');
      }

      button.addEventListener('click', () => {
        page = target;
        render();
      });

      pagination.appendChild(button);
    }

    if (totalPages > 1) {
      addButton('Previous', page - 1, page === 1);

      for (let number = 1; number <= totalPages; number++) {
        addButton(
          String(number),
          number,
          false,
          number === page
        );
      }

      addButton('Next', page + 1, page === totalPages);
    }
  }

  async function initialize() {
    try {
      const response = await fetch('/data/articles.json', {
        cache: 'no-store'
      });

      if (!response.ok) {
        throw new Error('Unable to load articles.json: ' + response.status);
      }

      const source = await response.json();

      if (!Array.isArray(source)) {
        throw new Error('articles.json must contain an array.');
      }

      let articles = source.filter(
        article => article && article.status === 'published'
      );

      if (currentCategory) {
        articles = articles.filter(
          article => article.category === currentCategory
        );
      }

      articles = sortArticles(articles);

      if (isCategoryTopic) {
        updateViewAll(articles.length);
        articles = articles.slice(0, previewLimit);
      }

      replaceCards(articles);

      [search, categoryFilter, sort]
        .filter(Boolean)
        .forEach(control => {
          control.addEventListener(
            control === search ? 'input' : 'change',
            () => {
              page = 1;
              render();
            }
          );
        });

      render();

      console.info(
        '[Article Directory] Loaded',
        articles.length,
        'cards for',
        window.location.pathname
      );

    } catch (error) {
      console.error('[Article Directory] Loading failed:', error);
    }
  }

  initialize();
})();

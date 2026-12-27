(() => {
  const grid =
    document.getElementById('all-articles-container') ||
    document.getElementById('article-directory');

  if (!grid) return;

  let cards = [];
  const search = document.getElementById('article-search');
  const category = document.getElementById('article-category-filter');
  const sort = document.getElementById('article-sort');
  const count = document.getElementById('article-results-count');
  const pagination = document.getElementById('article-pagination');
  const pageSize = 12;
  let page = 1;

  const normalize = value => (value || '').toLocaleLowerCase().trim();

  const categoryNames = {
    'itineraries': 'Itineraries',
    'seasonal-travel': 'Seasonal Travel',
    'travel-planning': 'Travel Planning',
    'culture-history': 'Culture & History',
    'food-culture': 'Food & Local Life'
  };

  function formatDate(value) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const date = new Date(value + 'T00:00:00');
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  function createCard(article) {
    if (!article.url || !article.title || !article.category) return null;
    if (!article.url.startsWith('/travel-articles/')) return null;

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

    const categoryName = categoryNames[article.category] || article.category;
    const dateText = formatDate(article.date);
    meta.textContent = categoryName + (dateText ? ' · ' + dateText : '');

    const heading = document.createElement('h3');
    heading.textContent = article.title;

    const description = document.createElement('p');
    description.textContent = article.description || '';

    const readMore = document.createElement('span');
    readMore.className = 'read-more';
    readMore.textContent = 'Read Article →';

    copy.appendChild(meta);
    copy.appendChild(heading);
    copy.appendChild(description);
    copy.appendChild(readMore);
    card.appendChild(copy);

    return card;
  }

  function filteredCards() {
    const term = normalize(search && search.value);
    const cat = category ? category.value : 'all';

    const result = cards.filter(card => {
      const matchesCategory = cat === 'all' || card.dataset.category === cat;
      const matchesSearch = !term || normalize(card.textContent).includes(term);
      return matchesCategory && matchesSearch;
    });

    result.sort((a, b) => {
      const ad = a.dataset.date || '';
      const bd = b.dataset.date || '';

      if (!ad && bd) return 1;
      if (ad && !bd) return -1;

      const comparison = ad.localeCompare(bd);
      return sort && sort.value === 'oldest' ? comparison : -comparison;
    });

    return result;
  }

  function render() {
    const results = filteredCards();
    const pages = Math.max(1, Math.ceil(results.length / pageSize));

    page = Math.min(page, pages);

    const start = (page - 1) * pageSize;
    const visible = new Set(results.slice(start, start + pageSize));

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

    const addButton = (label, target, disabled, current = false) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.disabled = disabled;

      if (current) button.setAttribute('aria-current', 'page');

      button.addEventListener('click', () => {
        page = target;
        render();
      });

      pagination.appendChild(button);
    };

    if (pages > 1) {
      addButton('Previous', page - 1, page === 1);

      for (let number = 1; number <= pages; number++) {
        addButton(String(number), number, false, number === page);
      }

      addButton('Next', page + 1, page === pages);
    }
  }

  async function initialize() {
    const existingCards = Array.from(grid.querySelectorAll('.article'));
    const existingUrls = new Set(
      existingCards.map(card => card.getAttribute('href'))
    );

    cards = existingCards;

    try {
      const response = await fetch('/data/articles.json', {
        cache: 'no-store'
      });

      if (!response.ok) {
        throw new Error('Unable to load articles.json');
      }

      const articles = await response.json();

      const pathParts = window.location.pathname.split('/').filter(Boolean);
      const isCategoryArchive =
        pathParts[0] === 'travel-articles' &&
        pathParts.length >= 3 &&
        pathParts[2] === 'all';

      const currentCategory = isCategoryArchive ? pathParts[1] : null;

      articles
        .filter(article => article.status === 'published')
        .filter(article => !currentCategory || article.category === currentCategory)
        .forEach(article => {
          if (existingUrls.has(article.url)) return;

          const card = createCard(article);
          if (!card) return;

          grid.appendChild(card);
          cards.push(card);
          existingUrls.add(article.url);
        });

    } catch (error) {
      console.error('Article directory loading error:', error);
    }

    [search, category, sort].filter(Boolean).forEach(control => {
      control.addEventListener(
        control === search ? 'input' : 'change',
        () => {
          page = 1;
          render();
        }
      );
    });

    render();
  }

  initialize();
})();

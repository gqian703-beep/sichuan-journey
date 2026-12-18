(() => {
  const grid = document.getElementById('all-articles-container') || document.getElementById('article-directory');
  if (!grid) return;
  const cards = Array.from(grid.querySelectorAll('.article'));
  const search = document.getElementById('article-search');
  const category = document.getElementById('article-category-filter');
  const sort = document.getElementById('article-sort');
  const count = document.getElementById('article-results-count');
  const pagination = document.getElementById('article-pagination');
  const pageSize = 12;
  let page = 1;
  const normalize = value => (value || '').toLocaleLowerCase().trim();

  function filteredCards() {
    const term = normalize(search && search.value);
    const cat = category ? category.value : 'all';
    const result = cards.filter(card => {
      const matchesCategory = cat === 'all' || card.dataset.category === cat;
      const matchesSearch = !term || normalize(card.textContent).includes(term);
      return matchesCategory && matchesSearch;
    });
    result.sort((a,b) => {
      const ad = a.dataset.date || '', bd = b.dataset.date || '';
      if (!ad && bd) return 1;
      if (ad && !bd) return -1;
      const cmp = ad.localeCompare(bd);
      return sort && sort.value === 'oldest' ? cmp : -cmp;
    });
    return result;
  }
  function render() {
    const results = filteredCards();
    const pages = Math.max(1, Math.ceil(results.length / pageSize));
    page = Math.min(page, pages);
    const start = (page - 1) * pageSize;
    const visible = new Set(results.slice(start, start + pageSize));
    cards.forEach(card => { card.hidden = !visible.has(card); });
    if (count) count.textContent = results.length ? `Showing ${start + 1}–${Math.min(start + pageSize, results.length)} of ${results.length} articles` : 'No articles match your search. Try another keyword or category.';
    if (!pagination) return;
    pagination.innerHTML = '';
    const addButton = (label, target, disabled, current = false) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label; button.disabled = disabled;
      if (current) button.setAttribute('aria-current','page');
      button.addEventListener('click', () => { page = target; render(); });
      pagination.appendChild(button);
    };
    addButton('Previous', page - 1, page === 1);
    for (let n = 1; n <= pages; n++) addButton(String(n), n, false, n === page);
    addButton('Next', page + 1, page === pages);
  }
  [search, category, sort].filter(Boolean).forEach(control => control.addEventListener(control === search ? 'input' : 'change', () => { page = 1; render(); }));
  render();
})();

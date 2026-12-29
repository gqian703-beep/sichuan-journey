import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const dataFile = path.join(publicDir, 'data', 'articles.json');

const categoryNames = {
  'itineraries': 'Itineraries',
  'seasonal-travel': 'Seasonal Travel',
  'travel-planning': 'Travel Planning',
  'culture-history': 'Culture & History',
  'food-culture': 'Food & Local Life'
};

const PREVIEW_LIMIT = 4;

function fail(message) {
  console.error(`ARTICLE LIST GENERATOR ERROR: ${message}`);
  process.exit(1);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function formatDate(value) {
  if (!validDate(value)) return '';

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(date);
}

function categoryName(category) {
  return categoryNames[category] || category;
}

function sortArticles(items) {
  return [...items].sort((a, b) => {
    const dateA = validDate(a.date) ? a.date : '';
    const dateB = validDate(b.date) ? b.date : '';

    if (dateA !== dateB) return dateB.localeCompare(dateA);

    return a.title.localeCompare(b.title);
  });
}

function createCard(article) {
  const category = escapeHtml(categoryName(article.category));
  const title = escapeHtml(article.title);
  const url = escapeHtml(article.url);
  const description = escapeHtml(article.description || '');
  const date = escapeHtml(article.date || '');
  const dateText = formatDate(article.date);
  const meta = category + (dateText ? ' · ' + dateText : '');

  return [
    `<a class="article" href="${url}" data-category="${escapeHtml(article.category)}" data-date="${date}" aria-label="Read ${title}">`,
    '<div class="artcopy">',
    `<p class="meta">${escapeHtml(meta)}</p>`,
    `<h3>${title}</h3>`,
    `<p>${description}</p>`,
    '<span class="read-more">Read Article →</span>',
    '</div>',
    '</a>'
  ].join('');
}

function findDivRange(html, id) {
  const openTagRegex = /<div\b[^>]*>/gi;
  const idRegex = new RegExp(
    `\\bid\\s*=\\s*(["'])${escapeRegExp(id)}\\1`,
    'i'
  );

  let opening = null;
  let match;

  while ((match = openTagRegex.exec(html)) !== null) {
    if (idRegex.test(match[0])) {
      opening = match;
      break;
    }
  }

  if (!opening) {
    throw new Error(`Container not found: ${id}`);
  }

  const contentStart = opening.index + opening[0].length;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = contentStart;

  let depth = 1;
  let closingStart = -1;

  while ((match = tagRegex.exec(html)) !== null) {
    if (/^<\/div/i.test(match[0])) {
      depth--;
    } else if (!/\/\s*>$/.test(match[0])) {
      depth++;
    }

    if (depth === 0) {
      closingStart = match.index;
      break;
    }
  }

  if (closingStart < 0) {
    throw new Error(`Closing div not found for: ${id}`);
  }

  return {
    contentStart,
    closingStart
  };
}

function replaceContainer(html, id, cardsHtml) {
  const range = findDivRange(html, id);

  return (
    html.slice(0, range.contentStart) +
    '\n' + cardsHtml + '\n' +
    html.slice(range.closingStart)
  );
}

function updateViewAll(html, category, count) {
  const markerRegex =
    /<p\b[^>]*data-generated-view-all[^>]*>[\s\S]*?<\/p>/i;

  const marker = html.match(markerRegex);

  if (!marker) {
    throw new Error(`View-all marker not found: ${category}`);
  }

  const label = `View all ${count} ${categoryName(category)} articles →`;
  let linkFound = false;

  const updated = marker[0].replace(
    /(<a\b[^>]*>)[\s\S]*?(<\/a>)/i,
    (_, opening, closing) => {
      linkFound = true;
      return opening + escapeHtml(label) + closing;
    }
  );

  if (!linkFound) {
    throw new Error(`View-all link not found: ${category}`);
  }

  return html.replace(marker[0], updated);
}

function readHtml(relativePath) {
  const file = path.join(publicDir, relativePath);

  if (!fs.existsSync(file)) {
    throw new Error(`Required page not found: ${relativePath}`);
  }

  return {
    file,
    html: fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  };
}

function verifyCards(html, id, items) {
  const range = findDivRange(html, id);
  const content = html.slice(range.contentStart, range.closingStart);

  for (const article of items) {
    const escapedUrl = escapeRegExp(article.url);
    const matches = content.match(
      new RegExp(`href="${escapedUrl}"`, 'g')
    ) || [];

    if (matches.length !== 1) {
      throw new Error(
        `Card verification failed: ${article.url}; found ${matches.length}`
      );
    }
  }

  const actualCount = (content.match(/class="article"/g) || []).length;

  if (actualCount !== items.length) {
    throw new Error(
      `Card count mismatch in ${id}: expected ${items.length}, found ${actualCount}`
    );
  }
}

const raw = fs.readFileSync(dataFile, 'utf8').replace(/^\uFEFF/, '');
let allArticles;

try {
  allArticles = JSON.parse(raw);
} catch (error) {
  fail(`Invalid articles.json: ${error.message}`);
}

if (!Array.isArray(allArticles)) {
  fail('articles.json must contain an array.');
}

const published = allArticles.filter(
  article => article && article.status === 'published'
);

const seenUrls = new Set();
const seenIds = new Set();

for (const article of published) {
  if (!article.id || !article.title || !article.url || !article.category) {
    fail('A published article is missing id, title, url or category.');
  }

  if (!article.url.startsWith(
    `/travel-articles/${article.category}/`
  )) {
    fail(`Article URL/category mismatch: ${article.url}`);
  }

  if (seenUrls.has(article.url) || seenIds.has(article.id)) {
    fail(`Duplicate published article: ${article.url}`);
  }

  seenUrls.add(article.url);
  seenIds.add(article.id);

  const articlePath = path.join(
    publicDir,
    article.url.replace(/^\/|\/$/g, ''),
    'index.html'
  );

  if (!fs.existsSync(articlePath)) {
    fail(`Published article page does not exist: ${articlePath}`);
  }
}

const sorted = sortArticles(published);
const categories = [...new Set(
  published.map(article => article.category)
)].sort();

const targets = [
  {
    file: 'travel-articles/index.html',
    id: 'all-articles-container',
    items: sorted
  }
];

for (const category of categories) {
  const categoryArticles = sorted.filter(
    article => article.category === category
  );

  targets.push({
    file: `travel-articles/${category}/index.html`,
    id: 'category-articles-container',
    items: categoryArticles.slice(0, PREVIEW_LIMIT),
    category,
    total: categoryArticles.length
  });

  targets.push({
    file: `travel-articles/${category}/all/index.html`,
    id: 'article-directory',
    items: categoryArticles,
    category
  });
}

/* Preflight every page before changing any file. */
for (const target of targets) {
  const page = readHtml(target.file);
  findDivRange(page.html, target.id);

  if (target.total !== undefined &&
      !/data-generated-view-all/i.test(page.html)) {
    throw new Error(
      `View-all marker missing in ${target.file}`
    );
  }
}

/* Generate all article lists from the same JSON source. */
const results = [];

for (const target of targets) {
  const page = readHtml(target.file);
  const cardsHtml = target.items.length
    ? target.items.map(createCard).join('\n')
    : '<p class="articles-empty">No published articles yet.</p>';

  let nextHtml = replaceContainer(
    page.html,
    target.id,
    cardsHtml
  );

  if (target.total !== undefined) {
    nextHtml = updateViewAll(
      nextHtml,
      target.category,
      target.total
    );
  }

  verifyCards(nextHtml, target.id, target.items);

  if (nextHtml !== page.html) {
    fs.writeFileSync(page.file, nextHtml, 'utf8');
  }

  results.push({
    file: target.file,
    cards: target.items.length,
    total: target.total ?? target.items.length
  });
}

console.log('\nARTICLE LIST GENERATION PASSED');
console.log(`Published articles: ${published.length}`);
console.log(`Categories: ${categories.length}`);

for (const result of results) {
  console.log(
    `${result.file} | displayed: ${result.cards} | total: ${result.total}`
  );
}

console.log('\nAll article listings are synchronized with articles.json.');

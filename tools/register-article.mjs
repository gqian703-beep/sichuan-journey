import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);

function arg(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : '';
}

function fail(message) {
  console.error(`ARTICLE REGISTRATION ERROR: ${message}`);
  process.exit(1);
}

function decodeHtml(value) {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    )
    .trim();
}

function attr(tag, name) {
  const regex = new RegExp(
    `\\b${name}\\s*=\\s*(["'])(.*?)\\1`,
    'i'
  );
  return tag.match(regex)?.[2] ?? '';
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

const input = arg('--file');
const suppliedDate = arg('--date');

if (!input) fail('Missing --file argument.');

if (suppliedDate && !validDate(suppliedDate)) {
  fail('Date must be a real calendar date in YYYY-MM-DD format.');
}

const absoluteFile = path.resolve(root, input);
const publicRoot = path.resolve(root, 'public');

if (!absoluteFile.startsWith(publicRoot + path.sep)) {
  fail('Article must be inside the public directory.');
}
if (!fs.existsSync(absoluteFile)) fail(`File not found: ${input}`);
if (path.basename(absoluteFile).toLowerCase() !== 'index.html') {
  fail('Article file must be named index.html.');
}

const relative = path.relative(publicRoot, absoluteFile).split(path.sep);
if (
  relative.length !== 4 ||
  relative[0] !== 'travel-articles' ||
  relative[3] !== 'index.html'
) {
  fail('Expected public/travel-articles/<category>/<slug>/index.html');
}

const category = relative[1];
const slug = relative[2];

const allowed = [
  'itineraries',
  'seasonal-travel',
  'travel-planning',
  'culture-history',
  'food-culture'
];

if (!allowed.includes(category)) fail(`Unknown category: ${category}`);
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  fail('Article folder must use a lowercase hyphenated slug.');
}

const html = fs.readFileSync(absoluteFile, 'utf8').replace(/^\uFEFF/, '');

const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
if (!h1) fail('Article H1 not found.');

const title = decodeHtml(h1.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
if (!title) fail('Article H1 is empty.');

const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
const descriptionTag = metaTags.find(tag =>
  attr(tag, 'name').toLowerCase() === 'description'
);
const description = decodeHtml(attr(descriptionTag || '', 'content'));

if (!description) fail('Meta description not found or empty.');

const linkTags = html.match(/<link\b[^>]*>/gi) || [];
const canonicalTag = linkTags.find(tag =>
  attr(tag, 'rel').toLowerCase().split(/\s+/).includes('canonical')
);

const url = `/travel-articles/${category}/${slug}/`;
const canonical = attr(canonicalTag || '', 'href');
const expectedCanonical = `https://sichuanjourney.com${url}`;

if (canonical !== expectedCanonical) {
  fail(`Canonical mismatch. Expected: ${expectedCanonical}; found: ${canonical || 'missing'}`);
}

const dataFile = path.join(root, 'public', 'data', 'articles.json');
const raw = fs.readFileSync(dataFile, 'utf8').replace(/^\uFEFF/, '');

let articles;
try {
  articles = JSON.parse(raw);
} catch (error) {
  fail(`Invalid articles.json: ${error.message}`);
}

if (!Array.isArray(articles)) fail('articles.json must contain an array.');

if (articles.some(item => item.id === slug)) {
  fail(`Article ID already exists: ${slug}`);
}
if (articles.some(item => item.url === url)) {
  fail(`Article URL already exists: ${url}`);
}

const record = {
  id: slug,
  title,
  url,
  category,
  description,
  image: '',
  date: suppliedDate || '',
  status: 'published'
};

const updated = [...articles, record];
const backup = `${dataFile}.backup-before-auto-publish-${Date.now()}`;

fs.copyFileSync(dataFile, backup);
fs.writeFileSync(dataFile, JSON.stringify(updated, null, 2) + '\n', 'utf8');

console.log('\nARTICLE REGISTERED');
console.log(JSON.stringify(record, null, 2));
console.log(`Previous records: ${articles.length}`);
console.log(`New records: ${updated.length}`);
console.log(`Backup: ${backup}`);

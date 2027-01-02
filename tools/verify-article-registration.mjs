import fs from "node:fs";
import path from "node:path";

const [category, slug, date] = process.argv.slice(2);

if (!category || !slug || !date) {
  throw new Error("Missing category, slug or date argument.");
}

const data = JSON.parse(
  fs.readFileSync("public/data/articles.json", "utf8")
);

const url = `/travel-articles/${category}/${slug}/`;

if (!Array.isArray(data)) {
  throw new Error("articles.json is not an array.");
}

const matches = data.filter(a => a.id === slug && a.url === url);

if (matches.length !== 1) {
  throw new Error(`Expected exactly one article record; found ${matches.length}`);
}

if (matches[0].date !== date) {
  throw new Error(`Article date mismatch: expected ${date}, found ${matches[0].date}`);
}

const detailFile = path.join(
  "public",
  url.replace(/^\/+/, ""),
  "index.html"
);

if (!fs.existsSync(detailFile)) {
  throw new Error("Article detail page is missing.");
}

function checkLink(file, required, label) {
  if (!fs.existsSync(file)) throw new Error(`${label} file is missing.`);

  const html = fs.readFileSync(file, "utf8");
  const found = html.includes(`href="${url}"`);

  if (required && !found) throw new Error(`${label} does not contain the article link.`);
  if (!required && found) throw new Error(`${label} unexpectedly contains the article link.`);

  console.log(`PASS: ${label}`);
}

checkLink("public/travel-articles/index.html", true, "Main listing");

checkLink(
  `public/travel-articles/${category}/all/index.html`,
  true,
  "Category All"
);

const categoryArticles = data
  .filter(a => a.category === category && a.status === "published")
  .sort((a, b) => {
    const dateA = typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : "";
    const dateB = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : "";

    if (dateA !== dateB) return dateB.localeCompare(dateA);

    return a.title.localeCompare(b.title);
  });

const shouldAppearInPreview =
  categoryArticles.slice(0, 4).some(a => a.id === slug);

checkLink(
  `public/travel-articles/${category}/index.html`,
  shouldAppearInPreview,
  shouldAppearInPreview
    ? "Category preview"
    : "Category preview (correctly outside latest four)"
);

console.log("PASS: JSON records:", data.length);
console.log("PASS: Detail page exists.");
console.log("PASS: Registration and listing verification complete.");
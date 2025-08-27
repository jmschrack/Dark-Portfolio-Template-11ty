let pluginRss = null;
try { pluginRss = require("@11ty/eleventy-plugin-rss"); } catch (_) {}

const eleventyNavigation = require("@11ty/eleventy-navigation");
let Image = null; try { Image = require("@11ty/eleventy-img"); } catch (_) {}
const { DateTime } = require("luxon");
const path = require("path");

function filterTagList(tags) {
  return (tags || []).filter(tag => ["all", "nav", "post", "posts"].indexOf(tag) === -1);
}

function deTemplateSrc(src) {
  if (typeof src !== "string") return src;
  const m = src.trim().match(/^\{\{\s*'([^']+)'\s*\|\s*url\s*\}\}$/);
  return m ? m[1] : src.trim();
}

async function imageShortcode(src, alt = "", sizes = "(max-width: 900px) 100vw, 900px") {
  src = deTemplateSrc(src);
  if (!alt) {
    alt = path.basename(src).replace(/\.(avif|webp|jpe?g|png|gif|svg)$/i, "").replace(/[-_]+/g, " ");
  }
  if (!Image || /\.svg(\?.*)?$/i.test(src) || /^https?:\/\//i.test(src)) {
    return `<img src="${src}" alt="${alt}" loading="lazy" decoding="async">`;
  }
  let fsPath = src;
  if (/^\/(?!\/)/.test(src)) fsPath = "." + src;

  const metadata = await Image(fsPath, {
    widths: [320, 640, 900, 1200, 1600],
    formats: ["avif", "webp", "jpeg"],
    outputDir: "_site/img/optimized/",
    urlPath: "/img/optimized/",
    sharpJpeg: { quality: 78, mozjpeg: true },
    sharpWebp: { quality: 74 },
    sharpAvif: { quality: 60 },
    cacheOptions: { duration: "1y" }
  });

  const imageAttributes = { alt, sizes, loading: "lazy", decoding: "async" };
  return Image.generateHTML(metadata, imageAttributes, { whitespaceMode: "inline" });
}

module.exports = function(eleventyConfig) {
  // سجّل الفلتر دايمًا كـ fallback
  eleventyConfig.addFilter("absoluteUrl", (p, base) => {
    try { return new URL(p, base).toString(); } catch { return p; }
  });
  // ولو البلجن متاح فعّله (هيعيد تسجيل نفس الفلاتر—عادي)
  if (pluginRss) eleventyConfig.addPlugin(pluginRss);

  eleventyConfig.addPlugin(eleventyNavigation);

  eleventyConfig.addFilter("htmlDateString", (d) =>
    DateTime.fromJSDate(d, { zone: "utc" }).toISODate()
  );
  eleventyConfig.addFilter("readableDate", (d, fmt = "dd LLL yyyy") =>
    DateTime.fromJSDate(d, { zone: "utc" }).toFormat(fmt)
  );

  eleventyConfig.addNunjucksAsyncShortcode("img", imageShortcode);
  eleventyConfig.addLiquidShortcode("img", (src, alt, sizes) => imageShortcode(src, alt, sizes));
  eleventyConfig.addJavaScriptFunction("img", imageShortcode);

  eleventyConfig.addCollection("tagList", (collectionApi) => {
    const tagSet = new Set();
    collectionApi.getAll().forEach(item => (item.data.tags || []).forEach(tag => tagSet.add(tag)));
    return Array.from(tagSet).filter(t => !["all", "nav", "post", "posts"].includes(t));
  });

  try { eleventyConfig.addPassthroughCopy("assets"); } catch (_) {}
  try { eleventyConfig.addPassthroughCopy("images"); } catch (_) {}

  return { dir: { input: ".", output: "_site" } };
};

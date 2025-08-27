// Plugin imports with fallback handling
let pluginRss = null;
try { pluginRss = require("@11ty/eleventy-plugin-rss"); } catch (_) {}

const eleventyNavigation = require("@11ty/eleventy-navigation");

let Image = null; 
try { Image = require("@11ty/eleventy-img"); } catch (_) {}

const { DateTime } = require("luxon");
const path = require("path");
const fs = require("fs");

// Utility Functions
function filterTagList(tags) {
  return (tags || []).filter(tag => !["all", "nav", "post", "posts", "draft"].includes(tag));
}

function deTemplateSrc(src) {
  if (typeof src !== "string") return src;
  const m = src.trim().match(/^\{\{\s*'([^']+)'\s*\|\s*url\s*\}\}$/);
  return m ? m[1] : src.trim();
}

function sortByDisplayOrder(values) {
  let vals = [...values];
  return vals.sort((a, b) => Math.sign(a.data.displayOrder - b.data.displayOrder));
}

function getNewestCollectionItemDate(collection) {
  if (!collection || !collection.length) return new Date();
  return new Date(Math.max(...collection.map(item => item.date ? new Date(item.date) : new Date())));
}

function absoluteUrl(url, base) {
  try {
    return new URL(url, base).toString();
  } catch (e) {
    console.log(`Warning: could not construct absolute URL for ${url} with base ${base}`);
    return url;
  }
}

function htmlToAbsoluteUrls(htmlContent, base) {
  if (!htmlContent || !base) return htmlContent;
  
  const urlRegex = /(href|src)="([^"]*)"?/g;
  return htmlContent.replace(urlRegex, (match, attr, url) => {
    if (url.startsWith('http') || url.startsWith('//') || url.startsWith('#')) {
      return match;
    }
    const absoluteURL = absoluteUrl(url, base);
    return `${attr}="${absoluteURL}"`;
  });
}

// Enhanced Image Shortcode with advanced features
async function imageShortcode(src, alt = "", sizes = "(max-width: 900px) 100vw, 900px", className = "", loading = "lazy") {
  src = deTemplateSrc(src);
  
  if (!alt) {
    alt = path.basename(src).replace(/\.(avif|webp|jpe?g|png|gif|svg)$/i, "").replace(/[-_]+/g, " ");
  }
  
  // Fallback for SVGs, external URLs, or when Image plugin unavailable
  if (!Image || /\.svg(\?.*)?$/i.test(src) || /^https?:\/\//i.test(src)) {
    return `<img src="${src}" alt="${alt}" loading="${loading}" decoding="async" class="${className}">`;
  }
  
  let fsPath = src;
  if (/^\/(?!\/)/.test(src)) fsPath = "." + src;
  
  // Check if file exists before processing
  try {
    if (!fs.existsSync(fsPath)) {
      console.warn(`Warning: Image ${fsPath} not found, using fallback`);
      return `<img src="${src}" alt="${alt}" loading="${loading}" decoding="async" class="${className}">`;
    }
  } catch (e) {
    console.warn(`Warning: Cannot check if ${fsPath} exists, using fallback`);
    return `<img src="${src}" alt="${alt}" loading="${loading}" decoding="async" class="${className}">`;
  }
  
  try {
    const metadata = await Image(fsPath, {
      widths: [320, 480, 640, 900, 1200, 1600, 1920],
      formats: ["avif", "webp", "jpeg"],
      outputDir: "_site/img/optimized/",
      urlPath: "/img/optimized/",
      filenameFormat: function (id, src, width, format) {
        const extension = path.extname(path.basename(src));
        const name = path.basename(src, extension);
        return `${name}-${width}w.${format}`;
      },
      sharpJpeg: { quality: 80, progressive: true, mozjpeg: true },
      sharpWebp: { quality: 75, effort: 4 },
      sharpAvif: { quality: 65, effort: 4 },
      cacheOptions: { duration: "1y", directory: ".cache" }
    });
    
    const imageAttributes = { 
      alt, 
      sizes, 
      loading, 
      decoding: "async",
      class: className,
      style: "height: auto; max-width: 100%;"
    };
    
    return Image.generateHTML(metadata, imageAttributes, { whitespaceMode: "inline" });
  } catch (error) {
    console.error(`Error processing image ${fsPath}:`, error);
    return `<img src="${src}" alt="${alt}" loading="${loading}" decoding="async" class="${className}">`;
  }
}

// Main Configuration Function
module.exports = function(eleventyConfig) {
  // Environment setup
  const isProduction = process.env.NODE_ENV === 'production';
  const baseUrl = process.env.BASE_URL || process.env.URL || 'http://localhost:8080';
  
  // Global data
  eleventyConfig.addGlobalData("baseUrl", baseUrl);
  eleventyConfig.addGlobalData("currentYear", () => new Date().getFullYear());
  eleventyConfig.addGlobalData("buildTime", () => new Date().toISOString());
  eleventyConfig.addGlobalData("isProduction", isProduction);

  // Essential filters (always register these)
  eleventyConfig.addFilter("absoluteUrl", absoluteUrl);
  eleventyConfig.addFilter("htmlToAbsoluteUrls", htmlToAbsoluteUrls);
  eleventyConfig.addFilter("getNewestCollectionItemDate", getNewestCollectionItemDate);
  eleventyConfig.addFilter("sortByDisplayOrder", sortByDisplayOrder);
  
  // Register RSS plugin if available (will override absoluteUrl filter - that's OK)
  if (pluginRss) {
    try {
      eleventyConfig.addPlugin(pluginRss);
    } catch (error) {
      console.warn("RSS plugin failed to load:", error);
    }
  }
  
  // Navigation plugin
  eleventyConfig.addPlugin(eleventyNavigation);
  
  // Date filters
  eleventyConfig.addFilter("htmlDateString", (dateObj) => {
    if (!dateObj) return "";
    return DateTime.fromJSDate(dateObj, { zone: "utc" }).toISODate();
  });
  
  eleventyConfig.addFilter("readableDate", (dateObj, format = "dd LLL yyyy") => {
    if (!dateObj) return "";
    return DateTime.fromJSDate(dateObj, { zone: "utc" }).toFormat(format);
  });
  
  eleventyConfig.addFilter("machineDate", (dateObj) => {
    if (!dateObj) return "";
    return DateTime.fromJSDate(dateObj, { zone: "utc" }).toISO();
  });

  // Content filters
  eleventyConfig.addFilter("slug", (input) => {
    if (!input) return "";
    return input
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim("-");
  });
  
  eleventyConfig.addFilter("excerpt", (post, words = 50) => {
    if (!post || !post.templateContent) return "";
    const content = post.templateContent.replace(/<[^>]*>/g, "");
    return content.split(" ").splice(0, words).join(" ") + (content.split(" ").length > words ? "..." : "");
  });

  eleventyConfig.addFilter("head", (array, n = 5) => {
    if (!Array.isArray(array)) return [];
    return array.slice(0, n);
  });

  eleventyConfig.addFilter("jsonify", (obj) => JSON.stringify(obj));
  
  // Image shortcodes
  eleventyConfig.addNunjucksAsyncShortcode("img", imageShortcode);
  eleventyConfig.addLiquidShortcode("img", (src, alt, sizes, className, loading) => 
    imageShortcode(src, alt, sizes, className, loading));
  eleventyConfig.addJavaScriptFunction("img", imageShortcode);
  
  // Utility shortcodes
  eleventyConfig.addShortcode("year", () => new Date().getFullYear().toString());
  eleventyConfig.addShortcode("buildTime", () => new Date().toISOString());
  
  // Paired shortcodes
  eleventyConfig.addPairedShortcode("callout", function(content, type = "info") {
    return `<div class="callout callout--${type}" role="note">${content}</div>`;
  });
  
  eleventyConfig.addPairedShortcode("details", function(content, summary = "Details") {
    return `<details class="details"><summary class="details__summary">${summary}</summary><div class="details__content">${content}</div></details>`;
  });

  // Enhanced Collections
  eleventyConfig.addCollection("tagList", (collectionApi) => {
    const tagSet = new Set();
    collectionApi.getAll().forEach(item => {
      if (!item.data.tags) return;
      item.data.tags
        .filter(tag => typeof tag === "string")
        .forEach(tag => tagSet.add(tag));
    });
    return filterTagList(Array.from(tagSet)).sort();
  });

  eleventyConfig.addCollection("posts", (collectionApi) => {
    return collectionApi
      .getFilteredByGlob("./posts/**/*.md")
      .filter(post => !post.data.draft && post.data.permalink !== false)
      .sort((a, b) => b.date - a.date);
  });

  eleventyConfig.addCollection("featuredPosts", (collectionApi) => {
    return collectionApi
      .getFilteredByTag("posts")
      .filter(post => post.data.featured && !post.data.draft)
      .sort((a, b) => b.date - a.date);
  });

  eleventyConfig.addCollection("recentPosts", (collectionApi) => {
    return collectionApi
      .getFilteredByTag("posts")
      .filter(post => !post.data.draft)
      .sort((a, b) => b.date - a.date)
      .slice(0, 5);
  });

  // Static file handling with error handling
  const copyFiles = [
    { from: "assets", to: "assets" },
    { from: "images", to: "images" },
    { from: "favicon.ico", to: "favicon.ico" },
    { from: "robots.txt", to: "robots.txt" },
    { from: "manifest.json", to: "manifest.json" },
    { from: "_redirects", to: "_redirects" },
    { from: ".htaccess", to: ".htaccess" }
  ];

  copyFiles.forEach(({ from, to }) => {
    try {
      if (fs.existsSync(from)) {
        if (to === from) {
          eleventyConfig.addPassthroughCopy(from);
        } else {
          eleventyConfig.addPassthroughCopy({ [from]: to });
        }
      }
    } catch (error) {
      console.warn(`Could not copy ${from}:`, error.message);
    }
  });

  // Production optimizations
  if (isProduction) {
    eleventyConfig.addTransform("minifyHTML", function(content, outputPath) {
      if (!outputPath || !outputPath.endsWith(".html")) return content;
      return content
        .replace(/\s+/g, ' ')
        .replace(/>\s+</g, '><')
        .trim();
    });
  }

  // Development server configuration
  eleventyConfig.setServerOptions({
    port: process.env.PORT || 8080,
    showAllHosts: true,
    watch: ["assets/**/*", "images/**/*"],
    showVersion: true
  });

  // Watch targets for development
  eleventyConfig.addWatchTarget("./assets/");
  if (fs.existsSync("./src/")) {
    eleventyConfig.addWatchTarget("./src/");
  }

  // Template formats
  eleventyConfig.setTemplateFormats([
    "md", 
    "njk", 
    "html", 
    "liquid",
    "11ty.js"
  ]);

  // Markdown configuration
  try {
    const markdownIt = require("markdown-it");
    const markdownItAttrs = require("markdown-it-attrs");
    
    eleventyConfig.setLibrary("md", markdownIt({
      html: true,
      breaks: true,
      linkify: true,
      typographer: true
    }).use(markdownItAttrs));
  } catch (error) {
    console.warn("Markdown plugins not available, using default configuration");
  }

  // Error handling for 404s in development
  eleventyConfig.setBrowserSyncConfig({
    ui: false,
    ghostMode: false,
    callbacks: {
      ready: function(err, bs) {
        try {
          bs.addMiddleware("*", (req, res) => {
            let content_404;
            try {
              content_404 = fs.readFileSync('_site/404.html');
            } catch (e) {
              content_404 = '<h1>404 Not Found</h1><p>Page not found.</p>';
            }
            res.writeHead(404, { "Content-Type": "text/html; charset=UTF-8" });
            res.write(content_404);
            res.end();
          });
        } catch (error) {
          console.warn("Could not set up 404 handling:", error);
        }
      }
    }
  });

  // Return configuration
  return {
    templateFormats: ["md", "njk", "html", "liquid", "11ty.js"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dataTemplateEngine: "njk",
    pathPrefix: "/",
    dir: {
      input: ".",
      includes: "_includes",
      data: "_data",
      output: "_site"
    }
  };
};

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const browserDir = path.resolve('dist/spider-math-frontend/browser');
const serverDir = path.resolve('dist/spider-math-frontend/server');

if (!fs.existsSync(browserDir)) {
  console.error('[prepare-browser-index] Browser output directory not found:', browserDir);
  process.exit(1);
}

const files = fs.readdirSync(browserDir);
const stylesFile = files.find((f) => /^styles(?:-[A-Za-z0-9_-]+)?\.css$/.test(f));
const polyfillsFile = files.find((f) => /^polyfills(?:-[A-Za-z0-9_-]+)?\.js$/.test(f));
const mainFile = files.find((f) => /^main(?:-[A-Za-z0-9_-]+)?\.js$/.test(f));

function collectCriticalModulePreloads(includeLandingRoute = true) {
  // Keep modulepreload strictly lean (main + optional landing route entry chunk) so slow 4G
  // connections don't saturate bandwidth with 20+ JS chunks ahead of FCP/LCP image & CSS.
  const preloads = new Set();
  if (mainFile) preloads.add(mainFile);

  if (includeLandingRoute && mainFile) {
    const mainContent = fs.readFileSync(path.join(browserDir, mainFile), 'utf8');
    const dynMatch = mainContent.match(/import\(\s*["']\.\/(chunk-[A-Za-z0-9_-]+\.js)["']\s*\)/);
    if (dynMatch && dynMatch[1]) {
      preloads.add(dynMatch[1]);
    }
  }

  return Array.from(preloads);
}

const criticalPreloads = collectCriticalModulePreloads(true);
const coreOnlyPreloads = collectCriticalModulePreloads(false);

function buildProgressiveBootstrapScript({ stylesHref, fontHref, manifestHref, polyfillsHref, mainHref }) {
  // Progressive post-LCP bootstrapper for prerendered SSG '/' only.
  // Injects styles, Google Fonts, manifest, polyfills, and main immediately when ANY fires:
  //  1. 0ms bypass for returning authenticated (spider_math_jwt) or English (spider_math_lang==='en') users
  //  2. Instant user interaction (pointerdown, touchstart, keydown, scroll — replayed via withEventReplay)
  //  3. Post-LCP hero img decode() + double rAF (with complete/onload fallback)
  //  4. 1000ms failsafe timer
  // Polyfills executes before main (with modulepreload on main for parallel download).
  const actions = [];
  if (stylesHref) {
    actions.push(`l('stylesheet',${JSON.stringify(stylesHref)})`);
  }
  if (fontHref) {
    actions.push(`l('preconnect','https://fonts.gstatic.com',1)`);
    actions.push(`l('stylesheet',${JSON.stringify(fontHref)})`);
  }
  if (manifestHref) {
    actions.push(`l('manifest',${JSON.stringify(manifestHref)})`);
  }
  if (polyfillsHref && mainHref) {
    actions.push(`l('modulepreload',m)`);
    actions.push(`s(${JSON.stringify(polyfillsHref)},()=>s(m))`);
  } else if (mainHref) {
    actions.push(`s(m)`);
  } else if (polyfillsHref) {
    actions.push(`s(${JSON.stringify(polyfillsHref)})`);
  }

  const mDecl = mainHref ? `,m=${JSON.stringify(mainHref)}` : '';
  const body = `(()=>{const d=document,r=requestAnimationFrame${mDecl},e=['pointerdown','touchstart','keydown','scroll'],l=(a,u,c)=>{const x=d.createElement('link');x.rel=a;x.href=u;if(c)x.crossOrigin='';d.head.appendChild(x)},s=(u,f)=>{const x=d.createElement('script');x.type='module';x.src=u;if(f)x.onload=x.onerror=f;d.body.appendChild(x)};let b,t;const g=()=>{if(b)return;b=1;clearTimeout(t);e.forEach(k=>removeEventListener(k,g,!0));${actions.join(';')}};try{const L=localStorage;if(L.getItem('spider_math_jwt')||L.getItem('spider_math_lang')==='en')return g()}catch{}e.forEach(k=>addEventListener(k,g,{capture:!0,once:!0,passive:!0}));t=setTimeout(g,1e3);const i=d.querySelector('img[fetchpriority=high]'),f=()=>r(()=>r(g));!i||i.complete&&i.naturalWidth?f():i.decode?i.decode().then(f,()=>i.complete?f():i.onload=i.onerror=f):i.onload=i.onerror=f})()`;

  return `  <script>${body}</script>`;
}

function injectBundles(html, preloads = criticalPreloads, options = {}) {
  const {
    blockingStyles = false,
    stripLandingHeroPreload = false,
    stripModulePreloads = false,
    lowPriorityScripts = false,
    stripSkeletonCss = false,
    progressiveBootstrap = false,
  } = options;
  let updated = html;

  if (stripLandingHeroPreload) {
    updated = updated.replace(
      /\s*<link[^>]*rel=["']preload["'][^>]*spider-mascot-hero-book[^>]*>/gi,
      ''
    );
  }

  if (stripModulePreloads) {
    updated = updated.replace(
      /\s*<link[^>]*\brel=["']?modulepreload["']?[^>]*>/gi,
      ''
    );
  }

  if (stripSkeletonCss) {
    updated = updated.replace(
      /\s*\/\*spider-skel:start\*\/[\s\S]*?\/\*spider-skel:end\*\//g,
      ''
    );
  }

  if (progressiveBootstrap) {
    // Extract Google Fonts URL & manifest href before stripping eager links
    // Decode HTML entities (&amp; -> &) because Angular SSR serializes attribute ampersands as &amp;
    const fontMatch = updated.match(
      /<link\b[^>]*href=["'](https:\/\/fonts\.googleapis\.com\/css2[^"']+)["'][^>]*>/i
    );
    const fontHref = fontMatch ? fontMatch[1].replace(/&amp;/g, '&') : null;

    const manifestMatch = updated.match(
      /<link\b[^>]*rel=["']manifest["'][^>]*href=["']([^"']+)["'][^>]*>|<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']manifest["'][^>]*>/i
    );
    const manifestHref = manifestMatch ? (manifestMatch[1] || manifestMatch[2]).replace(/&amp;/g, '&') : null;

    // Strip eager Google Fonts preconnects, eager stylesheet link, and SSR-escaped <noscript> font block
    updated = updated.replace(
      /\s*<link\b[^>]*rel=["']preconnect["'][^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi,
      ''
    );
    updated = updated.replace(
      /\s*<link\b(?![^>]*<\/noscript)[^>]*href=["']https:\/\/fonts\.googleapis\.com\/css2[^"']*["'][^>]*onload=[^>]*>/gi,
      ''
    );
    updated = updated.replace(
      /\s*<noscript>[\s\S]*?fonts\.googleapis\.com\/css2[\s\S]*?<\/noscript>/gi,
      ''
    );

    // Strip eager manifest link
    updated = updated.replace(
      /\s*<link\b[^>]*rel=["']manifest["'][^>]*>/gi,
      ''
    );

    // Strip eager styles-*.css links and re-inject clean unescaped <noscript> fallbacks
    const noscriptLinks = [];
    if (fontHref) {
      noscriptLinks.push(`  <noscript><link rel="stylesheet" href="${fontHref.replace(/&/g, '&amp;')}"></noscript>`);
    }
    if (stylesFile) {
      const escapedStyles = stylesFile.replace(/\./g, '\\.');
      updated = updated.replace(
        new RegExp(`\\s*<link[^>]*rel=["']preload["'][^>]*href=["']\\/?${escapedStyles}["'][^>]*>`, 'gi'),
        ''
      );
      updated = updated.replace(
        new RegExp(`\\s*<noscript>\\s*<link[^>]*href=["']\\/?${escapedStyles}["'][^>]*>\\s*<\\/noscript>`, 'gi'),
        ''
      );
      updated = updated.replace(
        new RegExp(`\\s*<link(?:[^>]*rel=["']stylesheet["'][^>]*href=["']\\/?${escapedStyles}["']|[^>]*href=["']\\/?${escapedStyles}["'][^>]*rel=["']stylesheet["'])[^>]*>`, 'gi'),
        ''
      );
      noscriptLinks.push(`  <noscript><link rel="stylesheet" href="/${stylesFile}"></noscript>`);
    }
    if (noscriptLinks.length > 0) {
      updated = updated.replace('</head>', `${noscriptLinks.join('\n')}\n</head>`);
    }

    // Strip eager polyfills & main scripts
    if (polyfillsFile) {
      updated = updated.replace(
        new RegExp(`\\s*<script[^>]*src=["']\\/?${polyfillsFile.replace(/\./g, '\\.')}["'][^>]*><\\/script>`, 'gi'),
        ''
      );
    }
    if (mainFile) {
      updated = updated.replace(
        new RegExp(`\\s*<script[^>]*src=["']\\/?${mainFile.replace(/\./g, '\\.')}["'][^>]*><\\/script>`, 'gi'),
        ''
      );
    }

    // Inject tiny progressive post-LCP bootstrapper
    const bootstrapScript = buildProgressiveBootstrapScript({
      stylesHref: stylesFile ? `/${stylesFile}` : null,
      fontHref,
      manifestHref,
      polyfillsHref: polyfillsFile ? `/${polyfillsFile}` : null,
      mainHref: mainFile ? `/${mainFile}` : null,
    });
    updated = updated.replace('</body>', `\n${bootstrapScript}\n</body>`);

    return updated;
  }

  if (stylesFile) {
    const escapedStyles = stylesFile.replace('.', '\\.');
    if (blockingStyles) {
      // Optional blocking stylesheet mode for server templates
      const blockingCss = `  <link rel="stylesheet" href="/${stylesFile}">`;
      if (!updated.includes(stylesFile)) {
        updated = updated.replace('</head>', `${blockingCss}\n</head>`);
      } else {
        updated = updated.replace(
          new RegExp(`\\s*<link[^>]*rel=["']preload["'][^>]*href=["']\\/?${escapedStyles}["'][^>]*>`, 'gi'),
          ''
        );
        updated = updated.replace(
          new RegExp(`\\s*<noscript>\\s*<link[^>]*href=["']\\/?${escapedStyles}["'][^>]*>\\s*<\\/noscript>`, 'gi'),
          ''
        );
        updated = updated.replace(
          new RegExp(`<link(?:[^>]*rel=["']stylesheet["'][^>]*href=["']\\/?${escapedStyles}["']|[^>]*href=["']\\/?${escapedStyles}["'][^>]*rel=["']stylesheet["'])[^>]*>`, 'gi'),
          `<link rel="stylesheet" href="/${stylesFile}">`
        );
      }
    } else {
      updated = updated.replace(
        new RegExp(`\\s*<link[^>]*rel=["']preload["'][^>]*href=["']\\/?${escapedStyles}["'][^>]*>`, 'gi'),
        ''
      );
      const nonBlockingCss = `  <link rel="stylesheet" href="/${stylesFile}" media="print" onload="this.media='all'">\n  <noscript><link rel="stylesheet" href="/${stylesFile}"></noscript>`;
      const blockingLinkRe = new RegExp(
        `<link(?:[^>]*rel=["']stylesheet["'][^>]*href=["']\\/?${escapedStyles}["']|[^>]*href=["']\\/?${escapedStyles}["'][^>]*rel=["']stylesheet["'])[^>]*>`,
        'i'
      );
      const hasAsyncStyles = new RegExp(
        `<link[^>]*href=["']\\/?${escapedStyles}["'][^>]*onload=`,
        'i'
      ).test(updated);
      if (!updated.includes(stylesFile)) {
        updated = updated.replace('</head>', `${nonBlockingCss}\n</head>`);
      } else if (blockingLinkRe.test(updated) && !hasAsyncStyles) {
        updated = updated.replace(blockingLinkRe, nonBlockingCss.trim());
      }
    }
    // Ensure root-relative href for stylesFile (works on nested routes)
    updated = updated.replace(
      new RegExp(`href=["']${escapedStyles}["']`, 'g'),
      `href="/${stylesFile}"`
    );
  }

  // Inject lean modulepreload links for critical chunks (skipped on prerendered SSG index.html)
  if (!stripModulePreloads) {
    const preloadTags = preloads
      .filter((chunk) => !updated.includes(`href="/${chunk}"`) && !updated.includes(`href="${chunk}"`))
      .map((chunk) => `  <link rel="modulepreload" href="/${chunk}">`);
    if (preloadTags.length > 0) {
      updated = updated.replace('</head>', `${preloadTags.join('\n')}\n</head>`);
    }
  }

  const fetchPriorityAttr = lowPriorityScripts ? ' fetchpriority="low"' : '';
  const scriptsToInject = [];
  if (polyfillsFile) {
    updated = updated.replace(
      new RegExp(`\\s*<script[^>]*src=["']\\/?${polyfillsFile.replace('.', '\\.')}["'][^>]*><\\/script>`, 'gi'),
      ''
    );
    scriptsToInject.push(`  <script type="module" src="/${polyfillsFile}"${fetchPriorityAttr}></script>`);
  }
  if (mainFile) {
    updated = updated.replace(
      new RegExp(`\\s*<script[^>]*src=["']\\/?${mainFile.replace('.', '\\.')}["'][^>]*><\\/script>`, 'gi'),
      ''
    );
    scriptsToInject.push(`  <script type="module" src="/${mainFile}"${fetchPriorityAttr}></script>`);
  }

  if (scriptsToInject.length > 0) {
    updated = updated.replace(
      '</body>',
      `\n${scriptsToInject.join('\n')}\n</body>`
    );
  }

  return updated;
}

const csrPath = path.join(browserDir, 'index.csr.html');
const indexPath = path.join(browserDir, 'index.html');

let csrHtml = '';
if (fs.existsSync(csrPath)) {
  const rawCsrHtml = fs.readFileSync(csrPath, 'utf8');
  csrHtml = injectBundles(rawCsrHtml, coreOnlyPreloads, { stripLandingHeroPreload: true });
  fs.writeFileSync(csrPath, csrHtml, 'utf8');
}

// Preserve prerendered SSG index.html for '/' (do NOT overwrite with CSR skeleton!)
let finalHtml = '';
if (fs.existsSync(indexPath)) {
  const rawIndexHtml = fs.readFileSync(indexPath, 'utf8');
  const isPrerendered = rawIndexHtml.includes('ng-server-context=') || rawIndexHtml.includes('<app-landing-home');
  finalHtml = injectBundles(rawIndexHtml, isPrerendered ? [] : criticalPreloads, {
    blockingStyles: false,
    stripModulePreloads: isPrerendered,
    lowPriorityScripts: isPrerendered,
    stripSkeletonCss: isPrerendered,
    progressiveBootstrap: isPrerendered,
  });
  fs.writeFileSync(indexPath, finalHtml, 'utf8');
  console.log(
    `[prepare-browser-index] Processed ${isPrerendered ? 'PRERENDERED SSG (progressive post-LCP bootstrap)' : 'CSR'} index.html & index.csr.html with bundles: ${[
      stylesFile,
      polyfillsFile,
      mainFile,
    ]
      .filter(Boolean)
      .join(', ')}`
  );
} else if (csrHtml) {
  finalHtml = injectBundles(csrHtml, criticalPreloads);
  fs.writeFileSync(indexPath, finalHtml, 'utf8');
  console.log(
    `[prepare-browser-index] Synced index.html from index.csr.html with bundles: ${[
      stylesFile,
      polyfillsFile,
      mainFile,
    ]
      .filter(Boolean)
      .join(', ')}`
  );
}

// Keep SSR server assets in sync as well
const serverIndexHtmlPath = path.join(serverDir, 'index.server.html');
if (fs.existsSync(serverIndexHtmlPath)) {
  const rawServerHtml = fs.readFileSync(serverIndexHtmlPath, 'utf8');
  const finalServerHtml = injectBundles(rawServerHtml);
  fs.writeFileSync(serverIndexHtmlPath, finalServerHtml, 'utf8');
}

const manifestPath = path.join(serverDir, 'angular-app-manifest.mjs');
const htmlChunkPath = path.join(serverDir, 'assets-chunks', 'index_html.mjs');
const csrChunkPath = path.join(serverDir, 'assets-chunks', 'index_csr_html.mjs');
const serverChunkPath = path.join(serverDir, 'assets-chunks', 'index_server_html.mjs');

function updateManifestAsset(assetKey, htmlContent) {
  if (!fs.existsSync(manifestPath) || !htmlContent) return;
  const size = Buffer.byteLength(htmlContent, 'utf8');
  const hash = crypto.createHash('sha256').update(htmlContent).digest('hex').slice(0, 16);
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const regex = new RegExp(`'${assetKey.replace(/\./g, '\\.')}':\\s*\\{size:\\s*\\d+,\\s*hash:\\s*'[^']+'`);
  manifest = manifest.replace(regex, `'${assetKey}': {size: ${size}, hash: '${hash}'`);
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

function syncPrerenderedHtmlChunk() {
  if (!fs.existsSync(htmlChunkPath) || !finalHtml) return;
  fs.writeFileSync(htmlChunkPath, `export default ${JSON.stringify(finalHtml)};\n`, 'utf8');
  updateManifestAsset('index.html', finalHtml);
}

function updateServerChunk(chunkPath, assetKey, preloads = criticalPreloads, options = {}) {
  if (!fs.existsSync(chunkPath)) return;
  const chunkContent = fs.readFileSync(chunkPath, 'utf8');
  const match = chunkContent.match(/^export default `([\s\S]*)`;\s*$/);
  if (!match) return;
  const updatedHtml = injectBundles(match[1], preloads, options);
  const newChunkContent = `export default \`${updatedHtml.replace(/`/g, '\\`').replace(/\$\{/g, '\\${')}\`;\n`;
  fs.writeFileSync(chunkPath, newChunkContent, 'utf8');
  updateManifestAsset(assetKey, updatedHtml);
}

syncPrerenderedHtmlChunk();
updateServerChunk(csrChunkPath, 'index.csr.html', coreOnlyPreloads, { blockingStyles: true, stripLandingHeroPreload: true });
updateServerChunk(serverChunkPath, 'index.server.html', criticalPreloads, { blockingStyles: true });

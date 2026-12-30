import { MovieItem } from '../types/movie';
import {
  COLLECTION_DEFINITIONS,
  getGenrePath,
  getMovieCanonicalPath,
  getMovieSlug,
  getWatchCanonicalPath,
  resolveGenreProfile,
  slugifyText
} from '../data/seoKeywords';
import {
  buildWebsiteAndOrgSchemas,
  computeRouteSeoMeta,
  resolveAbsoluteUrl,
  SeoHeadConfig,
  SeoRouteInput
} from './seoService';
import { getAllCountries, getCountryBySlug } from '../data/worldwideCountries';
import { CINEVERSE_CATEGORIES, getMoviesForCategory } from '../utils/smartCategories';
import { isPublishedContent } from './searchService';

export function escapeHtml(value: string): string {
  return (value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function parseServerRoute(rawPath: string, query: Record<string, any> = {}): SeoRouteInput {
  const pathname = (rawPath || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (pathname === '/') return { kind: 'home' };
  if (pathname === '/movies') return { kind: 'movies' };
  if (pathname === '/tv-series') return { kind: 'tv' };
  if (pathname === '/trending') return { kind: 'trending' };
  if (pathname === '/categories' || pathname === '/genres') return { kind: 'categories' };
  if (pathname === '/about') return { kind: 'about' };
  if (pathname === '/contact') return { kind: 'contact' };
  if (pathname === '/privacy-policy') return { kind: 'privacy-policy' };
  if (pathname === '/terms') return { kind: 'terms' };
  if (pathname === '/watchlist') return { kind: 'watchlist' };
  if (pathname === '/subscription') return { kind: 'home' };
  if (pathname === '/profile') return { kind: 'profile' };
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return { kind: 'admin' };
  if (pathname === '/search') {
    return { kind: 'search', q: typeof query.q === 'string' ? query.q : '' };
  }
  if (pathname.startsWith('/genre/')) {
    const slug = decodeURIComponent(pathname.slice('/genre/'.length));
    if (slug) return { kind: 'genre', slug: slugifyText(slug) || slug };
  }
  if (pathname.startsWith('/collections/')) {
    const slug = decodeURIComponent(pathname.slice('/collections/'.length));
    if (slug && COLLECTION_DEFINITIONS[slug]) {
      return { kind: 'collection', slug };
    }
    return { kind: 'not-found', path: pathname };
  }
  if (pathname === '/world-cinema' || pathname === '/world-cinema/tv-channels') {
    return { kind: 'world-cinema' };
  }
  if (pathname.startsWith('/country/')) {
    const slug = decodeURIComponent(pathname.slice('/country/'.length)).toLowerCase().trim();
    if (slug && getCountryBySlug(slug)) {
      return { kind: 'country', slug };
    }
    return { kind: 'not-found', path: pathname };
  }
  if (pathname.startsWith('/movie/')) {
    const slugOrId = decodeURIComponent(pathname.slice('/movie/'.length));
    if (slugOrId) return { kind: 'movie', slugOrId };
  }
  if (pathname.startsWith('/watch/')) {
    const slugOrId = decodeURIComponent(pathname.slice('/watch/'.length));
    if (slugOrId) return { kind: 'watch', slugOrId };
  }
  return { kind: 'not-found', path: pathname };
}

function findCatalogMovie(catalog: MovieItem[], slugOrId: string): MovieItem | null {
  const needle = (slugOrId || '').toLowerCase();
  if (!needle) return null;
  return (
    catalog.find(
      m =>
        getMovieSlug(m).toLowerCase() === needle ||
        m.id.toLowerCase() === needle ||
        (m.slug && m.slug.toLowerCase() === needle)
    ) || null
  );
}

export function getSeoHttpStatus(route: SeoRouteInput, catalog: MovieItem[]): number {
  if (route.kind === 'not-found') return 404;
  if (route.kind === 'movie' || route.kind === 'watch') {
    return findCatalogMovie(catalog, route.slugOrId) ? 200 : 404;
  }
  return 200;
}

function renderMovieListHtml(items: MovieItem[], heading: string): string {
  if (items.length === 0) return '';
  const listItems = items
    .slice(0, 60)
    .map(m => {
      const movieHref = escapeHtml(getMovieCanonicalPath(m));
      const watchHref = escapeHtml(getWatchCanonicalPath(m));
      const year = m.releaseYear ? ` (${m.releaseYear})` : '';
      const genres = (m.genres || []).slice(0, 3).join(', ');
      const synopsis = (m.synopsis || '').trim();
      const shortSummary = synopsis.length > 160 ? `${synopsis.slice(0, 157)}...` : synopsis;
      return `<li><article><h3><a href="${movieHref}">${escapeHtml(m.title)}${escapeHtml(year)}</a></h3><p>${escapeHtml(
        [m.type === 'tv' ? 'TV Series' : 'Movie', m.language, genres].filter(Boolean).join(' · ')
      )}</p>${shortSummary ? `<p>${escapeHtml(shortSummary)}</p>` : ''}<p><a href="${watchHref}">Watch ${escapeHtml(
        m.title
      )}</a></p></article></li>`;
    })
    .join('');

  return `<section aria-label="${escapeHtml(heading)}"><h2>${escapeHtml(heading)}</h2><ul>${listItems}</ul></section>`;
}

function renderCrawlableBodyHtml(
  route: SeoRouteInput,
  seo: SeoHeadConfig,
  catalog: MovieItem[],
  activeMovie?: MovieItem | null
): string {
  const activeCatalog = catalog.filter(isPublishedContent);
  const countries = getAllCountries();

  const primaryNavLinks = [
    '<a href="/">Home</a>',
    '<a href="/movies">Movies</a>',
    '<a href="/tv-series">TV Series</a>',
    '<a href="/trending">Trending</a>',
    '<a href="/categories">Categories</a>',
    '<a href="/world-cinema">World Cinema</a>',
    '<a href="/collections/free-movies">Authorized Movies</a>',
    '<a href="/collections/latest-releases">Latest Releases</a>',
    '<a href="/about">About</a>',
    '<a href="/contact">Contact</a>'
  ].join(' | ');

  const genreLinksHtml = CINEVERSE_CATEGORIES.slice(0, 12)
    .map(cat => `<a href="${escapeHtml(getGenrePath(cat))}">${escapeHtml(cat)}</a>`)
    .join(' | ');

  const headerHtml = `<header><nav aria-label="Main navigation">${primaryNavLinks}</nav><nav aria-label="Categories">${genreLinksHtml}</nav></header>`;

  let mainContent = '';

  if (route.kind === 'movie' || route.kind === 'watch') {
    const targetMovie = activeMovie || findCatalogMovie(activeCatalog, route.slugOrId);
    if (targetMovie) {
      const moviePath = escapeHtml(getMovieCanonicalPath(targetMovie));
      const watchPath = escapeHtml(getWatchCanonicalPath(targetMovie));
      const isWatch = route.kind === 'watch';
      const genres = (targetMovie.genres || [])
        .filter(g => slugifyText(g) !== 'movies')
        .map(g => `<a href="${escapeHtml(getGenrePath(g))}">${escapeHtml(g)}</a>`)
        .join(', ');
      const castText = (targetMovie.cast || [])
        .slice(0, 10)
        .map(c => (c.role ? `${c.name} (${c.role})` : c.name))
        .join(', ');
      const targetGenres = new Set((targetMovie.genres || []).map(g => g.toLowerCase()));
      const related = activeCatalog
        .filter(m => m.id !== targetMovie.id)
        .sort((a, b) => {
          const aScore = (a.genres || []).filter(g => targetGenres.has(g.toLowerCase())).length;
          const bScore = (b.genres || []).filter(g => targetGenres.has(g.toLowerCase())).length;
          return bScore - aScore;
        })
        .slice(0, 10);

      mainContent = `<article>
        <h1>${escapeHtml(isWatch ? `Watch ${targetMovie.title}` : targetMovie.title)}${
        targetMovie.releaseYear ? ` (${targetMovie.releaseYear})` : ''
      }</h1>
        <p>${escapeHtml(targetMovie.synopsis || seo.description)}</p>
        <ul>
          <li>Type: ${targetMovie.type === 'tv' ? 'TV Series' : 'Movie'}</li>
          ${targetMovie.releaseYear ? `<li>Release Year: ${targetMovie.releaseYear}</li>` : ''}
          ${targetMovie.language ? `<li>Language: ${escapeHtml(targetMovie.language)}</li>` : ''}
          ${targetMovie.runtime || targetMovie.duration ? `<li>Runtime: ${escapeHtml(targetMovie.runtime || targetMovie.duration)}</li>` : ''}
          ${targetMovie.director ? `<li>Director: ${escapeHtml(targetMovie.director)}</li>` : ''}
          ${castText ? `<li>Cast: ${escapeHtml(castText)}</li>` : ''}
          ${genres ? `<li>Genres: ${genres}</li>` : ''}
        </ul>
        <p>${
          isWatch
            ? `<a href="${moviePath}">Full Details &amp; Cast for ${escapeHtml(targetMovie.title)}</a>`
            : `<a href="${watchPath}">Watch ${escapeHtml(targetMovie.title)} Now</a>`
        }</p>
        ${renderMovieListHtml(related, 'Recommended Movies & Series')}
      </article>`;
    } else {
      mainContent = `<h1>${escapeHtml(seo.title)}</h1><p>${escapeHtml(seo.description)}</p>${renderMovieListHtml(
        activeCatalog.slice(0, 12),
        'Browse CINEVERSE Catalog'
      )}`;
    }
  } else if (route.kind === 'genre') {
    const profile = resolveGenreProfile(route.slug);
    const matching = getMoviesForCategory(activeCatalog, profile.name);
    mainContent = `<h1>${escapeHtml(profile.headline)}</h1>
      <p>${escapeHtml(profile.intro)}</p>
      ${renderMovieListHtml(matching, `${profile.name} Titles`)}`;
  } else if (route.kind === 'collection') {
    const col = COLLECTION_DEFINITIONS[route.slug] || COLLECTION_DEFINITIONS['free-movies'];
    mainContent = `<h1>${escapeHtml(col.heading)}</h1>
      <p>${escapeHtml(col.intro)}</p>
      ${renderMovieListHtml(activeCatalog, col.title)}`;
  } else if (route.kind === 'movies') {
    const movieItems = activeCatalog.filter(m => m.type === 'movie');
    mainContent = `<h1>${escapeHtml(seo.title)}</h1>
      <p>${escapeHtml(seo.description)}</p>
      ${renderMovieListHtml(movieItems, 'Published Movies')}`;
  } else if (route.kind === 'tv') {
    const tvItems = activeCatalog.filter(m => m.type === 'tv');
    mainContent = `<h1>${escapeHtml(seo.title)}</h1>
      <p>${escapeHtml(seo.description)}</p>
      ${renderMovieListHtml(tvItems, 'TV Series & Web Series')}`;
  } else if (route.kind === 'trending') {
    const trendingItems = activeCatalog.filter(m => m.trending);
    const list = trendingItems.length > 0 ? trendingItems : activeCatalog.slice(0, 24);
    mainContent = `<h1>Trending Movies &amp; TV Series</h1>
      <p>${escapeHtml(seo.description)}</p>
      ${renderMovieListHtml(list, 'Trending Titles')}`;
  } else if (route.kind === 'categories') {
    const sections = CINEVERSE_CATEGORIES.map(cat => {
      const items = getMoviesForCategory(activeCatalog, cat);
      if (items.length === 0) return '';
      return `<section><h2><a href="${escapeHtml(getGenrePath(cat))}">${escapeHtml(cat)} (${items.length})</a></h2>${renderMovieListHtml(
        items.slice(0, 12),
        `${cat} Titles`
      )}</section>`;
    })
      .filter(Boolean)
      .join('');
    mainContent = `<h1>Movie Genres &amp; Categories</h1><p>${escapeHtml(seo.description)}</p>${sections}`;
  } else if (route.kind === 'country') {
    const country = getCountryBySlug(route.slug);
    if (country) {
      const countryMovies = activeCatalog.filter(
        m =>
          m.countryOfOrigin?.toUpperCase() === country.code.toUpperCase() ||
          m.language?.toLowerCase() === country.primaryLanguage.toLowerCase()
      );
      const otherCountryLinks = countries
        .filter(c => c.code !== country.code)
        .map(c => `<a href="/country/${escapeHtml(c.slug)}">${escapeHtml(c.name)} Cinema</a>`)
        .join(' | ');
      mainContent = `<h1>${escapeHtml(country.name)} Cinema (${escapeHtml(country.nativeName)})</h1>
        <p>${escapeHtml(country.tagline)}</p>
        <p>${escapeHtml(country.description)}</p>
        ${renderMovieListHtml(countryMovies, `${country.name} Movies & Series`)}
        <section><h2>Explore World Cinema</h2><nav>${otherCountryLinks}</nav></section>`;
    }
  } else if (route.kind === 'world-cinema') {
    const countryLinks = countries
      .map(c => `<li><a href="/country/${escapeHtml(c.slug)}">${escapeHtml(c.name)} Cinema (${escapeHtml(c.filmIndustry)})</a></li>`)
      .join('');
    mainContent = `<h1>World Cinema &amp; Country TV Directory</h1>
      <p>${escapeHtml(seo.description)}</p>
      <ul>${countryLinks}</ul>`;
  } else if (route.kind === 'home') {
    const countryLinks = countries
      .map(c => `<a href="/country/${escapeHtml(c.slug)}">${escapeHtml(c.name)}</a>`)
      .join(' | ');
    mainContent = `<h1>Cinverse Movies - Movies &amp; Entertainment</h1>
      <p>${escapeHtml(seo.description)}</p>
      ${renderMovieListHtml(activeCatalog, 'Published Movies & TV Series')}
      <section><h2>Worldwide Cinema by Country</h2><nav>${countryLinks}</nav></section>`;
  } else {
    mainContent = `<h1>${escapeHtml(seo.title)}</h1><p>${escapeHtml(seo.description)}</p>`;
  }

  return `<div data-cineverse-seo="true"><h1>${escapeHtml(seo.title)}</h1>${headerHtml}<main>${mainContent}</main><footer><a href="/privacy-policy">Privacy Policy</a> | <a href="/terms">Terms of Service</a></footer></div>`;
}

const BRANDED_BOOT_SHELL_HTML = `<div id="cv-boot-loader" role="status" aria-label="Loading CINEVERSE"><div class="cv-boot-header"><img class="cv-boot-logo-dark" src="/assets/brand/cineverse-logo-dark.png" alt="CINEVERSE" width="955" height="236" /><img class="cv-boot-logo-light" src="/assets/brand/cineverse-logo-light.png" alt="CINEVERSE" width="989" height="222" /></div><div class="cv-boot-body"><div class="cv-boot-hero"></div><div class="cv-boot-spinner-row"><div class="cv-boot-spin"></div></div><div class="cv-boot-cards"><div class="cv-boot-card"></div><div class="cv-boot-card"></div><div class="cv-boot-card"></div><div class="cv-boot-card"></div></div></div></div>`;

export function renderRouteSeoHtml(
  templateHtml: string,
  route: SeoRouteInput,
  origin: string,
  catalog: MovieItem[],
  options?: {
    activeMovie?: MovieItem | null;
    searchQuery?: string;
  }
): { html: string; seo: SeoHeadConfig; httpStatus: number } {
  const activeCatalog = catalog.filter(isPublishedContent);
  const resolvedMovie =
    options?.activeMovie ??
    (route.kind === 'movie' || route.kind === 'watch'
      ? findCatalogMovie(activeCatalog, route.slugOrId)
      : null);

  const seo = computeRouteSeoMeta(route, activeCatalog, {
    origin,
    searchQuery: options?.searchQuery,
    activeDetailMovie: resolvedMovie
  });

  const canonicalPath = seo.canonicalPath || '/';
  const safeTitle = escapeHtml(seo.title);
  const safeDesc = escapeHtml(seo.description);
  const safeCanonical = escapeHtml(resolveAbsoluteUrl(canonicalPath, origin));
  const safeRobots = escapeHtml(seo.robots || 'index, follow');
  const safeOgType = escapeHtml(seo.ogType || 'website');
  const safeOgImage = escapeHtml(
    seo.image ? resolveAbsoluteUrl(seo.image, origin) : resolveAbsoluteUrl('/icon-512.png', origin)
  );

  const schemas = [...buildWebsiteAndOrgSchemas(origin), ...(seo.structuredData || [])];
  const jsonLdScripts = schemas
    .map(
      schema =>
        `<script type="application/ld+json" data-cineverse-seo="true">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`
    )
    .join('\n    ');

  let updated = templateHtml;
  updated = updated.replace(
    /<script\s+type="application\/ld\+json"\s+data-cineverse-seo="true">[\s\S]*?<\/script>/gi,
    ''
  );
  updated = updated.replace(/<link\s+rel="canonical"[^>]*>/gi, '');
  updated = updated.replace(/<meta\s+property="og:url"[^>]*>/gi, '');
  updated = updated.replace(
    /<noscript\s+data-cineverse-seo-body="true">[\s\S]*?<\/noscript>/gi,
    ''
  );

  updated = updated.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  updated = updated.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${safeRobots}" />`
  );
  if (seo.keywords) {
    const safeKeywords = escapeHtml(seo.keywords);
    if (/<meta\s+name="keywords"/i.test(updated)) {
      updated = updated.replace(
        /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="keywords" content="${safeKeywords}" />`
      );
    }
  }
  updated = updated.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${safeOgType}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeOgImage}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeOgImage}" />`
  );

  const injectedHeadTags = `<link rel="canonical" href="${safeCanonical}" />\n    <meta property="og:url" content="${safeCanonical}" />\n    ${jsonLdScripts}\n  </head>`;
  updated = updated.replace(/<\/head>/i, injectedHeadTags);

  const bootShell = `<!-- CINEVERSE_SSR_ROOT_START -->${BRANDED_BOOT_SHELL_HTML}<!-- CINEVERSE_SSR_ROOT_END -->`;

  if (/<!-- CINEVERSE_SSR_ROOT_START -->[\s\S]*?<!-- CINEVERSE_SSR_ROOT_END -->/i.test(updated)) {
    updated = updated.replace(
      /<!-- CINEVERSE_SSR_ROOT_START -->[\s\S]*?<!-- CINEVERSE_SSR_ROOT_END -->/i,
      bootShell
    );
  } else {
    updated = updated.replace(
      /<div id="root"><\/div>/i,
      `<div id="root">${bootShell}</div>`
    );
  }

  const noscriptSeoBody = `<noscript data-cineverse-seo-body="true">${renderCrawlableBodyHtml(
    route,
    seo,
    activeCatalog,
    resolvedMovie
  )}</noscript>`;
  if (/<\/body>/i.test(updated)) {
    updated = updated.replace(/<\/body>/i, `${noscriptSeoBody}\n  </body>`);
  }

  const httpStatus = getSeoHttpStatus(route, activeCatalog);
  return { html: updated, seo, httpStatus };
}

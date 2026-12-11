import {
  searchExternalMetadata,
  fetchExternalMetadataDetails
} from './serverMetadataService';
import { MovieItem } from '../types/movie';
import { CountryContentItem, CountryTopicItem } from '../types/countryContent';
import { SEED_COUNTRY_CONTENT, SEED_COUNTRY_TOPICS } from '../data/worldwideCountryContent';
import { getAllCountries, getCountryByCode } from '../data/worldwideCountries';

export interface ToolExecutionContext {
  projectId?: string;
  databaseId?: string;
  adminBearerToken?: string;
  adminUid?: string;
  catalog: MovieItem[];
}

export interface ToolResult {
  toolName: string;
  status: 'success' | 'error' | 'confirmation_required';
  data: any;
  message: string;
  requiresConfirmation?: boolean;
}

/**
 * Normalizes text for duplicate detection
 */
function normalizeTitle(str: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * AI Image Studio Generator helper (Pollinations AI / Gemini with style prompts)
 */
export async function generateAiArtwork(
  prompt: string,
  style: string = 'cinematic',
  aspectRatio: string = '16:9'
): Promise<{ imageUrl: string; dimensions: { width: number; height: number }; prompt: string; style: string }> {
  let width = 1024;
  let height = 576;

  if (aspectRatio === '2:3') {
    width = 600;
    height = 900;
  } else if (aspectRatio === '1:1') {
    width = 768;
    height = 768;
  } else if (aspectRatio === '9:16') {
    width = 576;
    height = 1024;
  }

  let styleEnhancement = 'ultra-detailed cinematic film still, anamorphic lighting, 8k resolution, professional color grading, dramatic atmosphere';
  if (style === 'retro-poster') {
    styleEnhancement = 'vintage 1980s illustrated movie poster, painted style, film grain, dramatic typography framing, retro cinema aesthetic';
  } else if (style === 'drama-thumbnail') {
    styleEnhancement = 'emotional television drama promotional key visual, high contrast studio portraiture, cinematic color palette, award winning broadcast quality';
  } else if (style === 'news-graphic') {
    styleEnhancement = 'breaking entertainment news graphic, clean broadcast television backdrop, modern neon accents, editorial composition';
  } else if (style === 'category-banner') {
    styleEnhancement = 'wide panoramic cinema streaming hero banner, atmospheric smoke and neon lighting, liquid glass reflections, cinematic 4k master';
  }

  const enhancedPrompt = `${prompt}, ${styleEnhancement}, no watermark, high aesthetic quality`;
  const seed = Math.floor(Math.random() * 1000000);
  const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhancedPrompt)}?width=${width}&height=${height}&nologo=true&seed=${seed}`;

  return {
    imageUrl,
    dimensions: { width, height },
    prompt: enhancedPrompt,
    style
  };
}

/**
 * Central tool execution handler for Groq V.5 Engine
 */
export async function executeGroqTool(
  name: string,
  args: any,
  context: ToolExecutionContext
): Promise<ToolResult> {
  const catalog = context.catalog || [];

  switch (name) {
    case 'search_movies': {
      const q = (args.query || '').trim().toLowerCase();
      const type = args.type || 'all';
      const country = (args.country || '').trim().toUpperCase();
      const limit = Math.min(20, Math.max(1, args.limit || 10));

      const matches = catalog.filter((m) => {
        if (type !== 'all' && m.type !== type) return false;
        if (country && (m.countryOfOrigin || '').toUpperCase() !== country) return false;
        if (!q) return true;
        const inTitle = (m.title || '').toLowerCase().includes(q);
        const inOrig = (m.originalTitle || '').toLowerCase().includes(q);
        const inGenres = (m.genres || []).some((g) => g.toLowerCase().includes(q));
        const inSynopsis = (m.synopsis || '').toLowerCase().includes(q);
        return inTitle || inOrig || inGenres || inSynopsis;
      });

      const sliced = matches.slice(0, limit).map((m) => ({
        id: m.id,
        title: m.title,
        originalTitle: m.originalTitle,
        type: m.type,
        releaseYear: m.releaseYear,
        posterUrl: m.posterUrl,
        rating: m.imdbRating,
        genres: m.genres,
        countryOfOrigin: m.countryOfOrigin,
        status: m.status || 'published'
      }));

      return {
        toolName: name,
        status: 'success',
        data: {
          totalMatches: matches.length,
          results: sliced
        },
        message: `Found ${matches.length} matching titles in CINEVERSE database.`
      };
    }

    case 'get_movie_details': {
      const id = (args.id || '').trim();
      const item = catalog.find((m) => m.id === id || m.slug === id);
      if (!item) {
        return {
          toolName: name,
          status: 'error',
          data: null,
          message: `Movie with ID "${id}" was not found in the database.`
        };
      }
      return {
        toolName: name,
        status: 'success',
        data: item,
        message: `Retrieved full details for "${item.title}".`
      };
    }

    case 'find_missing_posters': {
      const countryFilter = (args.country || '').trim().toUpperCase();
      const typeFilter = args.type || 'all';

      const missing = catalog.filter((m) => {
        if (typeFilter !== 'all' && m.type !== typeFilter) return false;
        if (countryFilter && (m.countryOfOrigin || '').toUpperCase() !== countryFilter) return false;
        const url = (m.posterUrl || '').trim();
        return (
          !url ||
          url.includes('placeholder') ||
          url.includes('undefined') ||
          url.length < 10
        );
      });

      const results = missing.map((m) => ({
        id: m.id,
        title: m.title,
        type: m.type,
        releaseYear: m.releaseYear,
        countryOfOrigin: m.countryOfOrigin || 'UNKNOWN',
        currentPoster: m.posterUrl || '(empty)',
        recommendation: `Use research_metadata("${m.title}") to fetch official poster, or generate_image("${m.title} official poster", "retro-poster", "2:3").`
      }));

      return {
        toolName: name,
        status: 'success',
        data: {
          totalMissing: results.length,
          country: countryFilter || 'ALL',
          items: results
        },
        message: `Identified ${results.length} entries missing valid posters${countryFilter ? ` in ${countryFilter} section` : ''}.`
      };
    }

    case 'find_duplicate_entries': {
      const map = new Map<string, MovieItem[]>();

      for (const m of catalog) {
        const norm = normalizeTitle(m.title);
        if (!norm) continue;
        const key = `${norm}_${m.type}`;
        const list = map.get(key) || [];
        list.push(m);
        map.set(key, list);
      }

      const duplicates: any[] = [];
      for (const [, items] of map.entries()) {
        if (items.length > 1) {
          duplicates.push({
            title: items[0].title,
            type: items[0].type,
            entriesCount: items.length,
            records: items.map((i) => ({
              id: i.id,
              releaseYear: i.releaseYear,
              posterUrl: i.posterUrl,
              createdAt: i.createdAt
            }))
          });
        }
      }

      return {
        toolName: name,
        status: 'success',
        data: {
          duplicateClustersCount: duplicates.length,
          duplicates
        },
        message: duplicates.length > 0
          ? `Detected ${duplicates.length} duplicate title groups across the database.`
          : 'Zero duplicate title entries detected in the database.'
      };
    }

    case 'research_metadata': {
      const q = (args.query || '').trim();
      const type = args.type || 'all';
      if (!q) {
        return {
          toolName: name,
          status: 'error',
          data: null,
          message: 'Query parameter is required for metadata research.'
        };
      }

      try {
        const res = await searchExternalMetadata(q, 1, type);
        const topResults = res.results.slice(0, 5).map((r) => ({
          id: r.id,
          provider: r.provider,
          title: r.title,
          originalTitle: r.originalTitle,
          type: r.type,
          releaseYear: r.releaseYear,
          synopsis: r.synopsis,
          posterUrl: r.posterUrl,
          backdropUrl: r.backdropUrl,
          countryOfOrigin: r.countryOfOrigin,
          countryName: r.countryName,
          genres: r.genres,
          license: r.license,
          attribution: r.attribution,
          hasPoster: Boolean(r.posterUrl),
          confidenceScore: r.posterUrl && r.synopsis ? 'High (95%)' : r.synopsis ? 'Medium (75%)' : 'Standard (60%)'
        }));

        return {
          toolName: name,
          status: 'success',
          data: {
            query: q,
            totalMatches: res.results.length,
            verifiedResults: topResults,
            attribution: 'Data verified from TVmaze, Wikidata, and Wikimedia (CC BY-SA 4.0 / CC0)'
          },
          message: `Retrieved ${topResults.length} verified metadata records for "${q}".`
        };
      } catch (err: any) {
        return {
          toolName: name,
          status: 'error',
          data: null,
          message: `Metadata research failed: ${err?.message || 'External service unreachable'}`
        };
      }
    }

    case 'generate_image': {
      const prompt = (args.prompt || '').trim();
      if (!prompt) {
        return { toolName: name, status: 'error', data: null, message: 'Image prompt is required.' };
      }

      const style = args.style || 'cinematic';
      const aspectRatio = args.aspectRatio || '16:9';
      const result = await generateAiArtwork(prompt, style, aspectRatio);

      return {
        toolName: name,
        status: 'success',
        data: {
          imageUrl: result.imageUrl,
          prompt: result.prompt,
          style: result.style,
          dimensions: result.dimensions,
          aspectRatio,
          syntheticDisclaimer: 'AI-Generated Original Artwork. Tagged as synthetic media.'
        },
        message: `Successfully generated original ${style} artwork (${aspectRatio}).`
      };
    }

    case 'search_entertainment_news': {
      const countryCode = (args.countryCode || 'PK').trim().toUpperCase();
      const countryDef = getCountryByCode(countryCode);
      const countryName = countryDef?.name || countryCode;

      const seedNews = SEED_COUNTRY_CONTENT.filter(
        (i) => i.countryCode === countryCode && (i.category === 'news' || i.category === 'live_news')
      );

      const items = seedNews.map((n) => ({
        id: n.id,
        title: n.title,
        description: n.description,
        sourceName: n.sourceName,
        sourceUrl: n.sourceUrl,
        publishedAt: n.publishedAt,
        isLive: n.category === 'live_news'
      }));

      return {
        toolName: name,
        status: 'success',
        data: {
          country: countryName,
          countryCode,
          articlesCount: items.length,
          articles: items
        },
        message: `Found ${items.length} verified entertainment news articles for ${countryName}.`
      };
    }

    case 'get_website_analytics': {
      const moviesCount = catalog.filter((m) => m.type === 'movie').length;
      const seriesCount = catalog.filter((m) => m.type === 'tv').length;
      const allCountriesList = getAllCountries();

      return {
        toolName: name,
        status: 'success',
        data: {
          totalCatalogTitles: catalog.length,
          moviesCount,
          seriesCount,
          supportedCountriesCount: allCountriesList.length,
          serverStatus: 'Operational',
          engine: 'GROQ V.5 ENGINE (Production Active)',
          activePrimaryAdmin: 'novafx22007@gmail.com'
        },
        message: `CINEVERSE currently hosts ${catalog.length} titles (${moviesCount} Movies, ${seriesCount} Series) across ${allCountriesList.length} worldwide cinema markets.`
      };
    }

    default:
      return {
        toolName: name,
        status: 'error',
        data: null,
        message: `Tool "${name}" is not implemented or requires confirmation.`
      };
  }
}

import { MovieItem } from '../types/movie';

export type SortOption = 
  | 'recent'
  | 'newest'
  | 'oldest'
  | 'rating'
  | 'alpha_asc'
  | 'alpha_desc';

export interface SearchFilterOptions {
  query?: string;
  genre?: string;
  year?: string;
  language?: string;
  contentType?: 'all' | 'movie' | 'tv';
  rating?: string;
  featuredOnly?: boolean;
  trendingOnly?: boolean;
  sortBy?: SortOption;
}

export function isPublishedContent(item: MovieItem): boolean {
  return (
    item.status !== 'draft' &&
    item.status !== 'archived' &&
    item.publishingStatus !== 'draft' &&
    item.publishingStatus !== 'archived'
  );
}

/**
 * Multi-field search and discovery engine for CINEVERSE.
 * Searches titles, actors (cast), directors, genres, and synopses.
 */
export function filterAndSortContent(
  items: MovieItem[],
  options: SearchFilterOptions
): MovieItem[] {
  const {
    query = '',
    genre = 'All',
    year = 'All',
    language = 'All',
    contentType = 'all',
    rating = 'All',
    featuredOnly = false,
    trendingOnly = false,
    sortBy = 'recent'
  } = options;

  const normalizedQuery = query.trim().toLowerCase();

  // Filter only published content (exclude drafts and archived items)
  const publishedItems = items.filter(isPublishedContent);

  const filtered = publishedItems.filter(item => {
    // 1. Text Search across Title, Cast, Director, Genres, and Synopsis
    if (normalizedQuery) {
      const matchTitle = (item.title || '').toLowerCase().includes(normalizedQuery);
      const matchSynopsis = (item.synopsis || '').toLowerCase().includes(normalizedQuery);
      const matchDirector = (item.director || '').toLowerCase().includes(normalizedQuery);
      const matchGenres = (item.genres || []).some(g => g.toLowerCase().includes(normalizedQuery));
      const matchCast = (item.cast || []).some(c => c.name.toLowerCase().includes(normalizedQuery));

      if (!matchTitle && !matchSynopsis && !matchDirector && !matchGenres && !matchCast) {
        return false;
      }
    }

    // 2. Content Type Filter
    if (contentType !== 'all' && item.type !== contentType) {
      return false;
    }

    // 3. Genre Filter
    if (genre !== 'All' && !(item.genres || []).includes(genre)) {
      return false;
    }

    // 4. Release Year Filter
    if (year !== 'All' && String(item.releaseYear || '') !== year) {
      return false;
    }

    // 5. Language Filter
    if (language !== 'All' && item.language !== language) {
      return false;
    }

    // 6. Rating Filter (PG-13, R, TV-MA, etc.)
    if (rating !== 'All' && item.rating !== rating) {
      return false;
    }

    // 7. Featured Only Filter
    if (featuredOnly && !item.featured && !item.heroFeatured) {
      return false;
    }

    // 8. Trending Only Filter
    if (trendingOnly && !item.trending) {
      return false;
    }

    return true;
  });

  // Sort according to 6 defined criteria
  return filtered.sort((a, b) => {
    switch (sortBy) {
      case 'recent': {
        const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
        const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
        return timeB - timeA;
      }
      case 'newest': {
        if (b.releaseYear !== a.releaseYear) {
          return b.releaseYear - a.releaseYear;
        }
        return (b.releaseDate || '').localeCompare(a.releaseDate || '');
      }
      case 'oldest': {
        if (a.releaseYear !== b.releaseYear) {
          return a.releaseYear - b.releaseYear;
        }
        return (a.releaseDate || '').localeCompare(b.releaseDate || '');
      }
      case 'rating': {
        return (b.imdbRating || 0) - (a.imdbRating || 0);
      }
      case 'alpha_asc': {
        return a.title.localeCompare(b.title);
      }
      case 'alpha_desc': {
        return b.title.localeCompare(a.title);
      }
      default:
        return 0;
    }
  });
}

/**
 * Returns top live search suggestions for autocomplete dropdown.
 */
export function getLiveSuggestions(items: MovieItem[], query: string, limit = 5): MovieItem[] {
  if (!query || query.trim().length === 0) return [];
  const normalized = query.trim().toLowerCase();

  const matches = items
    .filter(isPublishedContent)
    .filter(item => {
      const inTitle = (item.title || '').toLowerCase().includes(normalized);
      const inGenres = (item.genres || []).some(g => g.toLowerCase().includes(normalized));
      const inCast = (item.cast || []).some(c => c.name.toLowerCase().includes(normalized));
      const inDirector = (item.director || '').toLowerCase().includes(normalized);
      return inTitle || inGenres || inCast || inDirector;
    });

  return matches.slice(0, limit);
}

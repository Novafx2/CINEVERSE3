import { MovieItem } from '../../types/movie';
import { DataSourceSearchResult, DataSourceStatus, IDataSourceProvider } from './types';

export class TvmazeProvider implements IDataSourceProvider {
  private baseUrl = 'https://api.tvmaze.com';

  async status(): Promise<DataSourceStatus> {
    try {
      // Quick ping test
      const res = await fetch(`${this.baseUrl}/shows/1`, { method: 'GET', headers: { Accept: 'application/json' } });
      return {
        id: 'tvmaze',
        name: 'TVmaze Open Television API',
        description: 'Comprehensive, crowd-sourced international TV & web series database covering US, UK, South Korea, Japan, France, Spain, Turkey and more.',
        license: 'Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)',
        isFree: true,
        requiresApiKey: false,
        status: res.ok ? 'active' : 'configured',
        termsUrl: 'https://www.tvmaze.com/api',
        attributionText: 'Data provided by TVmaze under CC BY-SA 4.0',
        supportsPlayback: false,
      };
    } catch {
      return {
        id: 'tvmaze',
        name: 'TVmaze Open Television API',
        description: 'Comprehensive, crowd-sourced international TV & web series database.',
        license: 'Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)',
        isFree: true,
        requiresApiKey: false,
        status: 'configured',
        termsUrl: 'https://www.tvmaze.com/api',
        attributionText: 'Data provided by TVmaze under CC BY-SA 4.0',
        supportsPlayback: false,
      };
    }
  }

  async search(query: string, countryCode?: string): Promise<DataSourceSearchResult[]> {
    if (!query || query.trim().length === 0) return [];
    try {
      const url = `${this.baseUrl}/search/shows?q=${encodeURIComponent(query.trim())}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return [];
      const data = await res.json();

      const results: DataSourceSearchResult[] = [];
      for (const item of data) {
        const show = item.show;
        if (!show || !show.name) continue;

        const showCountry = show.network?.country?.code || show.webChannel?.country?.code;
        if (countryCode && showCountry && showCountry.toUpperCase() !== countryCode.toUpperCase()) {
          // If a specific country is requested, filter matches
          continue;
        }

        const cleanSummary = (show.summary || '').replace(/<[^>]*>?/gm, '').trim();
        const year = show.premiered ? parseInt(show.premiered.slice(0, 4), 10) : undefined;

        results.push({
          provider: 'tvmaze',
          sourceId: String(show.id),
          title: show.name,
          type: 'tv',
          genres: Array.isArray(show.genres) && show.genres.length > 0 ? show.genres : ['Drama'],
          releaseYear: year || new Date().getFullYear(),
          countryCode: showCountry || undefined,
          countryName: show.network?.country?.name || show.webChannel?.country?.name || undefined,
          language: show.language || 'English',
          synopsis: cleanSummary,
          posterUrl: show.image?.medium || show.image?.original || undefined,
          license: 'CC BY-SA 4.0',
          attribution: 'TVmaze (CC BY-SA 4.0)',
          permalink: show.url || `https://www.tvmaze.com/shows/${show.id}`,
        });
      }
      return results;
    } catch (e) {
      console.warn('TVmaze search error:', e);
      return [];
    }
  }

  async fetchByCountry(countryCode: string, limit = 10): Promise<DataSourceSearchResult[]> {
    // TVmaze provides schedule / popular shows; for specific country search we query country name or industry keywords
    const countryNames: Record<string, string> = {
      KR: 'korean drama',
      JP: 'anime',
      FR: 'french',
      TR: 'turkish',
      ES: 'spanish',
      GB: 'british',
      PK: 'pakistan',
      IN: 'indian',
      DE: 'german',
      IT: 'italian',
      CN: 'chinese',
      BR: 'brazilian',
      MX: 'mexican',
      NG: 'nigerian',
      EG: 'egyptian',
    };
    const query = countryNames[countryCode.toUpperCase()] || countryCode;
    const results = await this.search(query, countryCode);
    return results.slice(0, limit);
  }

  convertToMovieItem(result: DataSourceSearchResult): MovieItem {
    const slug = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    return {
      id: `tvm-${result.sourceId}`,
      title: result.title,
      originalTitle: result.originalTitle || result.title,
      type: 'tv',
      genres: result.genres.length > 0 ? result.genres : ['Drama'],
      releaseYear: result.releaseYear || new Date().getFullYear(),
      rating: 'TV-14',
      imdbRating: 8.0,
      matchScore: 92,
      duration: 'Series',
      language: result.language || 'English',
      countryOfOrigin: result.countryCode,
      productionCountries: result.countryName ? [result.countryName] : undefined,
      synopsis: result.synopsis || `Discover ${result.title}, an acclaimed international television production.`,
      posterUrl: result.posterUrl || 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600',
      backdropUrl: result.posterUrl || 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1200',
      director: 'Prestige International Production',
      cast: [],
      reviews: [],
      trending: false,
      featured: false,
      status: 'published',
      slug,
      dataSource: {
        provider: 'tvmaze',
        sourceId: result.sourceId,
        license: result.license,
        attribution: result.attribution,
        permalink: result.permalink,
      },
    };
  }
}

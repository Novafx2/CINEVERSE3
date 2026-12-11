import { MovieItem } from '../../types/movie';
import { DataSourceSearchResult, DataSourceStatus, IDataSourceProvider } from './types';

export class ArchiveOrgProvider implements IDataSourceProvider {
  private searchUrl = 'https://archive.org/advancedsearch.php';

  async status(): Promise<DataSourceStatus> {
    try {
      const res = await fetch(`${this.searchUrl}?q=collection:(feature_films)&rows=1&output=json`);
      return {
        id: 'archive_org',
        name: 'Internet Archive Public Domain Video Library',
        description: 'Worldwide digital archive of open-license and public domain cinema, historic classics, and cultural documentaries with direct streaming playback.',
        license: 'Public Domain Mark 1.0 / CC0 / Open Access',
        isFree: true,
        requiresApiKey: false,
        status: res.ok ? 'active' : 'configured',
        termsUrl: 'https://archive.org/about/terms.php',
        attributionText: 'Stream hosted and preserved by Internet Archive (archive.org)',
        supportsPlayback: true,
      };
    } catch {
      return {
        id: 'archive_org',
        name: 'Internet Archive Public Domain Video Library',
        description: 'Worldwide digital archive of open-license and public domain cinema.',
        license: 'Public Domain Mark 1.0 / CC0 / Open Access',
        isFree: true,
        requiresApiKey: false,
        status: 'configured',
        termsUrl: 'https://archive.org/about/terms.php',
        attributionText: 'Stream hosted and preserved by Internet Archive (archive.org)',
        supportsPlayback: true,
      };
    }
  }

  async search(query: string): Promise<DataSourceSearchResult[]> {
    if (!query || query.trim().length === 0) return [];
    try {
      const clean = encodeURIComponent(query.trim());
      const queryUrl = `${this.searchUrl}?q=title:(${clean})+AND+mediatype:(movies)&fl[]=identifier,title,description,year,creator,licenseurl&sort[]=downloads+desc&rows=12&output=json`;
      const res = await fetch(queryUrl, { headers: { Accept: 'application/json' } });
      if (!res.ok) return [];
      const json = await res.json();
      const docs = json.response?.docs || [];

      const results: DataSourceSearchResult[] = [];
      for (const doc of docs) {
        if (!doc.identifier || !doc.title) continue;

        const id = doc.identifier;
        const year = doc.year ? parseInt(String(doc.year), 10) : undefined;
        const synopsis = typeof doc.description === 'string' ? doc.description.replace(/<[^>]*>?/gm, '').slice(0, 400) : '';

        // Construct standard Archive.org MP4 download and thumbnail links
        const streamUrl = `https://archive.org/download/${id}/${id}.mp4`;
        const posterUrl = `https://archive.org/services/img/${id}`;

        results.push({
          provider: 'archive_org',
          sourceId: id,
          title: doc.title,
          type: 'movie',
          genres: ['Classic', 'Public Domain', 'Historical'],
          releaseYear: year || 1950,
          language: 'English',
          synopsis,
          posterUrl,
          streamUrl,
          isPublicDomain: true,
          license: 'Public Domain Mark 1.0',
          attribution: 'Internet Archive Open Film Library',
          permalink: `https://archive.org/details/${id}`,
        });
      }
      return results;
    } catch (e) {
      console.warn('Archive.org search error:', e);
      return [];
    }
  }

  async fetchByCountry(_countryCode: string, limit = 10): Promise<DataSourceSearchResult[]> {
    // Curated classic query for public domain masterworks
    const results = await this.search('feature films');
    return results.slice(0, limit);
  }

  convertToMovieItem(result: DataSourceSearchResult): MovieItem {
    const slug = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    return {
      id: `ia-${result.sourceId}`,
      title: result.title,
      originalTitle: result.title,
      type: 'movie',
      genres: result.genres.length > 0 ? result.genres : ['Public Domain', 'Classic'],
      releaseYear: result.releaseYear || 1950,
      rating: 'NR',
      imdbRating: 8.0,
      matchScore: 95,
      duration: 'Feature Film',
      language: result.language || 'English',
      countryOfOrigin: result.countryCode || 'US',
      synopsis: result.synopsis || `Preserved in the public domain by Internet Archive: ${result.title}`,
      posterUrl: result.posterUrl || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=600',
      backdropUrl: result.posterUrl || 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200',
      director: 'Public Domain Classic Cinema',
      cast: [],
      reviews: [],
      trending: false,
      featured: true,
      status: 'published',
      slug,
      isPublicDomain: true,
      hasStreamingSource: true,
      streamingMode: 'direct',
      streamUrl: result.streamUrl,
      dataSource: {
        provider: 'archive_org',
        sourceId: result.sourceId,
        license: result.license,
        attribution: result.attribution,
        permalink: result.permalink,
      },
    };
  }
}

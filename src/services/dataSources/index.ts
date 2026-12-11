import { MovieItem } from '../../types/movie';
import { ArchiveOrgProvider } from './archiveOrgProvider';
import { TvmazeProvider } from './tvmazeProvider';
import { DataSourceSearchResult, DataSourceStatus, IDataSourceProvider } from './types';
import { WikidataProvider } from './wikidataProvider';

export * from './types';
export { ArchiveOrgProvider, TvmazeProvider, WikidataProvider };

export class DataSourceManager {
  private wikidata = new WikidataProvider();
  private tvmaze = new TvmazeProvider();
  private archiveOrg = new ArchiveOrgProvider();

  getProviders(): { id: string; provider: IDataSourceProvider }[] {
    return [
      { id: 'wikidata', provider: this.wikidata },
      { id: 'tvmaze', provider: this.tvmaze },
      { id: 'archive_org', provider: this.archiveOrg },
    ];
  }

  async getAllStatuses(): Promise<DataSourceStatus[]> {
    const statuses = await Promise.all([
      this.wikidata.status().catch(() => ({
        id: 'wikidata' as const,
        name: 'Wikidata Open Knowledge Base',
        description: 'Global CC0 1.0 film metadata',
        license: 'CC0 1.0 Universal',
        isFree: true,
        requiresApiKey: false,
        status: 'configured' as const,
        termsUrl: 'https://www.wikidata.org/wiki/Wikidata:Copyright',
        attributionText: 'Wikidata (CC0 1.0)',
        supportsPlayback: false,
      })),
      this.tvmaze.status().catch(() => ({
        id: 'tvmaze' as const,
        name: 'TVmaze Open Television API',
        description: 'International TV series under CC BY-SA 4.0',
        license: 'CC BY-SA 4.0',
        isFree: true,
        requiresApiKey: false,
        status: 'configured' as const,
        termsUrl: 'https://www.tvmaze.com/api',
        attributionText: 'TVmaze (CC BY-SA 4.0)',
        supportsPlayback: false,
      })),
      this.archiveOrg.status().catch(() => ({
        id: 'archive_org' as const,
        name: 'Internet Archive Public Domain Stream Library',
        description: 'Public domain feature films with direct streaming video',
        license: 'Public Domain Mark 1.0',
        isFree: true,
        requiresApiKey: false,
        status: 'configured' as const,
        termsUrl: 'https://archive.org/about/terms.php',
        attributionText: 'Internet Archive',
        supportsPlayback: true,
      })),
    ]);
    return statuses;
  }

  async searchAll(query: string, countryCode?: string): Promise<DataSourceSearchResult[]> {
    if (!query || !query.trim()) return [];

    const [wikiRes, tvmRes, arcRes] = await Promise.allSettled([
      this.wikidata.search(query, countryCode),
      this.tvmaze.search(query, countryCode),
      this.archiveOrg.search(query),
    ]);

    const results: DataSourceSearchResult[] = [];
    if (wikiRes.status === 'fulfilled') results.push(...wikiRes.value);
    if (tvmRes.status === 'fulfilled') results.push(...tvmRes.value);
    if (arcRes.status === 'fulfilled') results.push(...arcRes.value);

    // Deduplicate by title & year similarity
    const seen = new Set<string>();
    return results.filter((item) => {
      const key = `${item.title.toLowerCase().trim()}_${item.releaseYear || ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  convertToMovieItem(result: DataSourceSearchResult): MovieItem {
    if (result.provider === 'tvmaze') return this.tvmaze.convertToMovieItem(result);
    if (result.provider === 'archive_org') return this.archiveOrg.convertToMovieItem(result);
    return this.wikidata.convertToMovieItem(result);
  }

  deduplicateAndMerge(existing: MovieItem[], incoming: MovieItem[]): MovieItem[] {
    const existingTitles = new Set(existing.map((m) => m.title.toLowerCase().trim()));
    const existingIds = new Set(existing.map((m) => m.id));

    const novel = incoming.filter((item) => {
      const titleKey = item.title.toLowerCase().trim();
      if (existingTitles.has(titleKey) || existingIds.has(item.id)) return false;
      return true;
    });

    return [...existing, ...novel];
  }
}

export const dataSourceManager = new DataSourceManager();

import { MovieItem } from '../../types/movie';

export interface DataSourceStatus {
  id: 'wikidata' | 'tvmaze' | 'archive_org';
  name: string;
  description: string;
  license: string;
  isFree: boolean;
  requiresApiKey: boolean;
  status: 'active' | 'configured' | 'offline';
  termsUrl: string;
  attributionText: string;
  supportsPlayback: boolean;
}

export interface DataSourceSearchResult {
  provider: 'wikidata' | 'tvmaze' | 'archive_org';
  sourceId: string;
  title: string;
  originalTitle?: string;
  releaseYear?: number;
  type: 'movie' | 'tv';
  countryCode?: string;
  countryName?: string;
  language?: string;
  genres: string[];
  synopsis?: string;
  posterUrl?: string;
  streamUrl?: string;
  isPublicDomain?: boolean;
  license: string;
  attribution: string;
  permalink?: string;
}

export interface IDataSourceProvider {
  status(): Promise<DataSourceStatus>;
  search(query: string, countryCode?: string): Promise<DataSourceSearchResult[]>;
  fetchByCountry(countryCode: string, limit?: number): Promise<DataSourceSearchResult[]>;
  convertToMovieItem(result: DataSourceSearchResult): MovieItem;
}

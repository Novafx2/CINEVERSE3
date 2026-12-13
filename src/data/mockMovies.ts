import { MovieItem } from '../types/movie';
import { WORLDWIDE_SEED_TITLES } from './worldwideSeedCatalog';

export const mockMovies: MovieItem[] = [];


export const genresList = [
  'All',
  'Action',
  'Sci-Fi',
  'Cyberpunk',
  'Thriller',
  'Dark Fantasy',
  'Drama',
  'Animation',
  'Mystery',
  'Documentary',
  'Fantasy',
  'Crime',
  'Romance',
  'Historical',
  'Comedy',
  'Adventure',
  'Horror',
  'Family'
];

export const languagesList = [
  'All',
  'Hindi',
  'Urdu',
  'English',
  'French',
  'Korean',
  'Japanese',
  'Spanish',
  'German',
  'Italian',
  'Turkish',
  'Chinese',
  'Portuguese',
  'Arabic',
  'Thai',
  'Indonesian',
  'Punjabi',
  'Hindi Dubbed'
];

// Combine base mock movies and worldwide seed catalogue without duplicates
const baseMovieIds = new Set(mockMovies.map((m) => m.id));
export const initialWorldwideMovies: MovieItem[] = [
  ...mockMovies,
  ...WORLDWIDE_SEED_TITLES.filter((m) => !baseMovieIds.has(m.id)),
];

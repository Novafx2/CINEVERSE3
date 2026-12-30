export interface AfterDarkItem {
  id: string;
  title: string;
  poster: string;
  thumbnailUrl: string;
  originalFileHostUrl: string;
  convertedEmbedUrl: string;
  releaseYear: number;
  genre: string[] | string;
  country: string;
  language: string;
  rating: string;
  duration: string;
  description: string;
  featured: boolean;
  status: 'published' | 'draft' | 'unpublished';
  createdAt: string;
  updatedAt: string;
  adminEmail?: string;
  videoSourceType?: 'mp4' | 'hls' | 'embed';
  videoUrl?: string;
}

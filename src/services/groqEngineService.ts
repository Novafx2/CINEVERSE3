export interface GroqToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, any>;
      required?: string[];
    };
  };
}

export interface GroqChatMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
  timestamp?: string;
}

export interface GroqToolExecutionResult {
  toolCallId: string;
  toolName: string;
  status: 'success' | 'error' | 'confirmation_required';
  data: any;
  message: string;
  undoable?: boolean;
  undoAction?: {
    toolName: string;
    parameters: any;
  };
}

export const GROQ_TOOL_DEFINITIONS: GroqToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'search_movies',
      description: 'Search existing movies, series, or public domain titles in the CINEVERSE library.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Title or keyword to search for.' },
          type: { type: 'string', enum: ['all', 'movie', 'tv'], description: 'Filter by content type.' },
          country: { type: 'string', description: 'ISO 2-letter country code e.g. PK, IN, KR, JP, US, TR.' },
          limit: { type: 'number', description: 'Max number of results (1 to 20).' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_movie_details',
      description: 'Retrieve full metadata, streaming links, and cast of an existing title in the library.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The unique movie/series ID.' }
        },
        required: ['id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_movie',
      description: 'Create a new movie or TV series record in the CINEVERSE database with verified fields.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'The title of the film or series.' },
          type: { type: 'string', enum: ['movie', 'tv'], description: 'Type of content.' },
          releaseYear: { type: 'number', description: '4-digit release year e.g. 2024.' },
          synopsis: { type: 'string', description: 'Plot summary or logline.' },
          posterUrl: { type: 'string', description: 'Poster image URL.' },
          backdropUrl: { type: 'string', description: 'Backdrop / landscape image URL.' },
          genres: { type: 'array', items: { type: 'string' }, description: 'Genre tags.' },
          countryOfOrigin: { type: 'string', description: 'ISO 2-letter country code e.g. PK, IN, KR, US.' },
          language: { type: 'string', description: 'Primary spoken language.' },
          streamUrl: { type: 'string', description: 'Authorized streaming or video URL.' }
        },
        required: ['title', 'type', 'synopsis']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_movie',
      description: 'Update specific metadata fields of an existing title (e.g. description, poster, tags).',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'ID of the movie to update.' },
          title: { type: 'string', description: 'Updated title.' },
          synopsis: { type: 'string', description: 'Updated synopsis.' },
          posterUrl: { type: 'string', description: 'Updated poster URL.' },
          genres: { type: 'array', items: { type: 'string' }, description: 'Updated genres.' },
          status: { type: 'string', enum: ['published', 'draft', 'archived'] }
        },
        required: ['id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_missing_posters',
      description: 'Scan the catalog to identify entries that have empty, broken, or placeholder posters.',
      parameters: {
        type: 'object',
        properties: {
          country: { type: 'string', description: 'Optional country code or name to limit scan (e.g. IN, PK, KR).' },
          type: { type: 'string', enum: ['all', 'movie', 'tv'], description: 'Filter by type.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'find_duplicate_entries',
      description: 'Scan the entire catalog to find potential duplicate titles or repeated entries.',
      parameters: {
        type: 'object',
        properties: {
          similarityThreshold: { type: 'number', description: 'Matching threshold (default 0.85).' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'independent_movie_research',
      description: 'Independently research a movie, drama, or series using Wikipedia, Wikidata, and open web search without third-party movie databases (TMDB/TVMaze/IMDb/OMDb).',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Title to research independently (e.g. Interstellar, Parizaad, Inception).' },
          type: { type: 'string', enum: ['all', 'movie', 'tv'], description: 'Content type hint.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'research_metadata',
      description: 'Perform worldwide live research for a movie, drama, or TV series across open web knowledge sources (Wikidata, Internet Archive, and Wikipedia).',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Title to research (e.g. Parizaad, Queen of Tears, Interstellar).' },
          type: { type: 'string', enum: ['all', 'movie', 'tv'], description: 'Content type filter.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_image',
      description: 'Generate promotional artwork, cinematic backgrounds, drama thumbnails, or category banners via AI Image Studio.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string', description: 'Detailed creative prompt describing the artwork.' },
          style: {
            type: 'string',
            enum: ['cinematic', 'retro-poster', 'drama-thumbnail', 'news-graphic', 'category-banner'],
            description: 'Aesthetic style.'
          },
          aspectRatio: {
            type: 'string',
            enum: ['16:9', '2:3', '1:1', '9:16'],
            description: 'Aspect ratio.'
          }
        },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'upload_media',
      description: 'Record an image asset in the CINEVERSE media library for use across posters and banners.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Asset display title.' },
          url: { type: 'string', description: 'Verified HTTPS image URL.' },
          type: { type: 'string', enum: ['poster', 'backdrop'], description: 'Media category.' }
        },
        required: ['title', 'url', 'type']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_drama',
      description: 'Create a dedicated country drama entry with native title, episodes count, and country tag.',
      parameters: {
        type: 'object',
        properties: {
          countryCode: { type: 'string', description: 'ISO 2-letter country code e.g. PK, KR, TR, IN.' },
          title: { type: 'string', description: 'English title.' },
          originalTitle: { type: 'string', description: 'Native script title (e.g. Urdu, Korean, Turkish).' },
          description: { type: 'string', description: 'Drama synopsis.' },
          thumbnailUrl: { type: 'string', description: 'Poster/thumbnail URL.' },
          streamUrl: { type: 'string', description: 'Watch or trailer URL.' },
          sourceName: { type: 'string', description: 'Network or studio name e.g. ARY Digital, tvN.' },
          rating: { type: 'number', description: 'Rating out of 10 e.g. 9.2.' },
          duration: { type: 'string', description: 'e.g. 35 Episodes.' },
          tags: { type: 'array', items: { type: 'string' } }
        },
        required: ['countryCode', 'title', 'description']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'manage_playlist',
      description: 'Create or attach an authorized drama playlist or soundtrack collection for a country.',
      parameters: {
        type: 'object',
        properties: {
          countryCode: { type: 'string', description: 'ISO 2-letter country code.' },
          title: { type: 'string', description: 'Playlist title.' },
          description: { type: 'string', description: 'Playlist description.' },
          thumbnailUrl: { type: 'string', description: 'Thumbnail URL.' },
          streamUrl: { type: 'string', description: 'YouTube playlist URL or embed link.' },
          sourceName: { type: 'string', description: 'Channel or creator name.' },
          videoCount: { type: 'number', description: 'Number of videos.' }
        },
        required: ['countryCode', 'title', 'streamUrl']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_entertainment_news',
      description: 'Retrieve live entertainment news, breaking announcements, or upcoming releases for a country.',
      parameters: {
        type: 'object',
        properties: {
          countryCode: { type: 'string', description: 'ISO 2-letter country code (e.g. PK, IN, KR, TR).' },
          query: { type: 'string', description: 'Optional keyword filter.' }
        },
        required: ['countryCode']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_news_draft',
      description: 'Create an entertainment news draft or live wire update for a country dashboard.',
      parameters: {
        type: 'object',
        properties: {
          countryCode: { type: 'string', description: 'ISO 2-letter country code.' },
          title: { type: 'string', description: 'Headline title.' },
          description: { type: 'string', description: 'Story summary.' },
          thumbnailUrl: { type: 'string', description: 'Image thumbnail URL.' },
          sourceUrl: { type: 'string', description: 'Source publication link.' },
          sourceName: { type: 'string', description: 'Publication name.' },
          isLive: { type: 'boolean', description: 'Whether this is a live breaking update.' }
        },
        required: ['countryCode', 'title', 'description']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'publish_content',
      description: 'Publish or unpublish an existing movie, drama, or news article.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Content item ID.' },
          collection: { type: 'string', enum: ['movies', 'countryContent'], description: 'Database collection.' },
          publish: { type: 'boolean', description: 'True to publish, false to unpublish/draft.' }
        },
        required: ['id', 'collection', 'publish']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'manage_country_content',
      description: 'Perform administrative actions on a country dashboard (add trending topic, trigger source sync).',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['add_topic', 'sync_sources', 'list_items'] },
          countryCode: { type: 'string', description: 'ISO 2-letter country code.' },
          topic: { type: 'string', description: 'Hashtag topic e.g. #TereBin2.' },
          volume: { type: 'string', description: 'Estimated volume e.g. 240K posts.' },
          category: { type: 'string', description: 'Topic category e.g. Dramas, Awards.' }
        },
        required: ['action', 'countryCode']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_website_analytics',
      description: 'Retrieve real-time website analytics including catalog counts, category balance, and media assets.',
      parameters: {
        type: 'object',
        properties: {}
      }
    }
  }
];

import { MovieItem } from '../types/movie';
import { WORLDWIDE_SEED_TITLES } from './worldwideSeedCatalog';

export const mockMovies: MovieItem[] = [
  {
    id: '1',
    title: 'Silicon Shadows',
    type: 'movie',
    genres: ['Cyberpunk', 'Thriller', 'Sci-Fi'],
    releaseYear: 2026,
    rating: 'R',
    imdbRating: 8.9,
    matchScore: 98,
    popularity: 9800,
    language: 'English',
    countryOfOrigin: 'US',
    filmIndustry: 'Hollywood & American Independent Cinema',
    duration: '2h 18m',
    synopsis: 'In a rain-drenched megacity dominated by sentient neural networks, an elite code-breaker uncovers a syndicate manipulating human memories through encrypted quantum streams.',
    posterUrl: '/src/assets/images/poster_cyber_thriller_1796158794894.jpg',
    backdropUrl: '/src/assets/images/cineverse_hero_banner_1796158796455.jpg',
    director: 'Kairo Tanaka',
    featured: true,
    heroFeatured: true,
    trending: true,
    cast: [
      { name: 'Axel Reed', role: 'Kaelen Vance', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' },
      { name: 'Luna Vance', role: 'Sera Nine', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150' },
      { name: 'Marcus Sterling', role: 'Director Thorne', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150' }
    ],
    reviews: [
      { id: 'r1', author: 'Elena Rostova', rating: 5, comment: 'A breathtaking cinematic masterpiece with unmatched visual atmosphere and sound design.', date: '2 days ago', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100' },
      { id: 'r2', author: 'David Chen', rating: 4.5, comment: 'Gripping cyberpunk thriller that keeps you guessing until the final quantum decryption.', date: '1 week ago', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100' }
    ]
  },
  {
    id: '2',
    title: 'The Shattered Blade',
    type: 'movie',
    genres: ['Dark Fantasy', 'Adventure', 'Action'],
    releaseYear: 2026,
    rating: 'PG-13',
    imdbRating: 9.1,
    matchScore: 96,
    popularity: 9500,
    language: 'English',
    duration: '2h 45m',
    synopsis: 'When an ancient seal protecting the mortal realm shatters, a disgraced knight must embark on a perilous quest across volcanic wastes and mist-shrouded ruins to reforge the legendary sword.',
    posterUrl: '/src/assets/images/poster_dark_fantasy_1796158795172.jpg',
    backdropUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200',
    director: 'Aria Sterling',
    featured: true,
    trending: true,
    cast: [
      { name: 'Gareth Thorne', role: 'Sir Orin', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150' },
      { name: 'Isolde Drake', role: 'The Seer', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' }
    ],
    reviews: [
      { id: 'r3', author: 'Sarah Jenkins', rating: 5, comment: 'Epic world-building reminiscent of the golden age of fantasy cinema.', date: '3 days ago', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100' }
    ]
  },
  {
    id: '3',
    title: 'Stellaris: Edge of the Universe',
    type: 'movie',
    genres: ['Sci-Fi', 'Space', 'Drama'],
    releaseYear: 2025,
    rating: 'PG-13',
    imdbRating: 8.7,
    matchScore: 94,
    popularity: 8900,
    language: 'English',
    duration: '2h 22m',
    synopsis: 'A lone astronaut on a deep-space expedition beyond the Kuiper belt encounters a magnificent anomaly that bends space-time and challenges our fundamental understanding of consciousness.',
    posterUrl: '/src/assets/images/poster_sci_fi_cosmos_1796158796104.jpg',
    backdropUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200',
    director: 'Elara Vance',
    featured: true,
    trending: true,
    cast: [
      { name: 'Liam O’Connell', role: 'Commander Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150' },
      { name: 'Zoe Saldana Jr.', role: 'Dr. Evelyn', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150' }
    ],
    reviews: [
      { id: 'r4', author: 'Michael Scott', rating: 4.8, comment: 'Mind-bending visuals paired with a deeply emotional human core.', date: 'Yesterday', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100' }
    ]
  },
  {
    id: '4',
    title: 'Night Blaze',
    type: 'movie',
    genres: ['Action', 'Thriller', 'Crime'],
    releaseYear: 2026,
    rating: 'R',
    imdbRating: 8.5,
    matchScore: 92,
    popularity: 9100,
    language: 'English',
    duration: '1h 58m',
    synopsis: 'Set against the neon-lit asphalt of Tokyo and Los Angeles, an underground street racer is blackmailed into executing the most dangerous heist of the decade.',
    posterUrl: '/src/assets/images/poster_action_car_chase_1796158795253.jpg',
    backdropUrl: 'https://images.unsplash.com/photo-1508739773434-c26b3d09e071?w=1200',
    director: 'Lako Lee',
    trending: true,
    cast: [
      { name: 'Ryan Gosling Jr.', role: 'Kenji', avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150' },
      { name: 'Florence Pugh', role: 'Mia', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' }
    ],
    reviews: [
      { id: 'r5', author: 'Chris Nolan Fan', rating: 4.5, comment: 'Non-stop adrenaline rush from start to finish. Incredible car stunts!', date: '5 days ago', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100' }
    ]
  },
  {
    id: '5',
    title: 'Chronos Protocol',
    type: 'tv',
    genres: ['Sci-Fi', 'Mystery', 'Thriller'],
    releaseYear: 2026,
    rating: 'TV-MA',
    imdbRating: 9.3,
    matchScore: 99,
    popularity: 9950,
    language: 'English',
    duration: '2 Seasons',
    synopsis: 'Detectives across three different centuries find their homicide cases inextricably linked by a quantum transmission device that only functions during solar eclipses.',
    posterUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600',
    backdropUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1200',
    director: 'Jorj Miller',
    trending: true,
    seasons: [
      {
        seasonNumber: 1,
        title: 'Season 1: Temporal Echoes',
        episodes: [
          { episodeNumber: 1, title: 'The 2026 Singularity', duration: '58m', synopsis: 'Detective Miller investigates a strange homicide in downtown Seattle.', thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=300' },
          { episodeNumber: 2, title: 'Echoes in 1994', duration: '54m', synopsis: 'A cold case in 1994 mirrors the modern crime down to the exact forensic markers.', thumbnail: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=300' },
          { episodeNumber: 3, title: 'The Eclipse Window', duration: '62m', synopsis: 'Communication across time is established as the solar eclipse nears.', thumbnail: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=300' }
        ]
      },
      {
        seasonNumber: 2,
        title: 'Season 2: Paradox',
        episodes: [
          { episodeNumber: 1, title: 'The Butterfly Effect', duration: '55m', synopsis: 'Altering past events sends shockwaves through 2026.', thumbnail: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=300' },
          { episodeNumber: 2, title: 'Zero Point', duration: '60m', synopsis: 'The final showdown at the particle accelerator.', thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=300' }
        ]
      }
    ],
    cast: [
      { name: 'Sarah Paulson', role: 'Det. Miller', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150' },
      { name: 'Pedro Pascal', role: 'Agent Reyes', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150' }
    ],
    reviews: [
      { id: 'r6', author: 'SciFi Geek', rating: 5, comment: 'The best time-travel mystery series since Dark. Absolutely brilliant plotting.', date: '4 days ago', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100' }
    ]
  },
  {
    id: '6',
    title: 'Neon Dynasty',
    type: 'tv',
    genres: ['Animation', 'Action', 'Cyberpunk'],
    releaseYear: 2025,
    rating: 'TV-14',
    imdbRating: 8.8,
    matchScore: 95,
    popularity: 8800,
    language: 'Japanese',
    duration: '1 Season',
    synopsis: 'In Neo-Kyoto, a guild of cybernetic samurai fight to protect the last remaining human sanctuary against corrupt corporate conglomerates.',
    posterUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?w=600',
    backdropUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200',
    director: 'Hiroyuki Sanada',
    trending: true,
    seasons: [
      {
        seasonNumber: 1,
        title: 'Season 1',
        episodes: [
          { episodeNumber: 1, title: 'Blade of the Ronin', duration: '24m', synopsis: 'Kenji accepts a bounty that changes his destiny forever.', thumbnail: 'https://images.unsplash.com/photo-1563089145-599997674d42?w=300' },
          { episodeNumber: 2, title: 'The Megacorp Siege', duration: '26m', synopsis: 'Infiltration of the Arasaka tower mainframe.', thumbnail: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=300' }
        ]
      }
    ],
    cast: [
      { name: 'Takehiro Hira', role: 'Kenji', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150' }
    ],
    reviews: [
      { id: 'r7', author: 'Anime Critic', rating: 4.9, comment: 'Stunning animation style and visceral fight choreography.', date: '1 week ago', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' }
    ]
  },
  {
    id: '7',
    title: 'Abyssal Deep',
    type: 'movie',
    genres: ['Documentary', 'Nature', 'Sci-Fi'],
    releaseYear: 2026,
    rating: 'G',
    imdbRating: 9.0,
    matchScore: 97,
    popularity: 8100,
    language: 'English',
    duration: '1h 35m',
    synopsis: 'A groundbreaking deep-sea submersible expedition exploring the Mariana Trench discovers bioluminescent ecosystems previously unknown to science.',
    posterUrl: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=600',
    backdropUrl: 'https://images.unsplash.com/photo-1682687220063-4742bd7fd538?w=1200',
    director: 'James Cameron Jr.',
    trending: false,
    cast: [
      { name: 'Dr. Sylvia Earle', role: 'Narrator', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150' }
    ],
    reviews: [
      { id: 'r8', author: 'Ocean Explorer', rating: 5, comment: 'Mesmerizing footage of alien worlds right here on Earth.', date: '2 weeks ago', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100' }
    ]
  },
  {
    id: '8',
    title: 'The Alchemist Secret',
    type: 'movie',
    genres: ['Mystery', 'Fantasy', 'Thriller'],
    releaseYear: 2025,
    rating: 'PG-13',
    imdbRating: 8.2,
    matchScore: 90,
    popularity: 7800,
    language: 'French',
    duration: '2h 04m',
    synopsis: 'A rare book dealer in Prague stumbles upon Isaac Newton’s lost alchemical notebooks, unlocking secrets that powerful secret societies will kill to possess.',
    posterUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=600',
    backdropUrl: 'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=1200',
    director: 'Guillermo Del Toro',
    trending: false,
    cast: [
      { name: 'Tom Hiddleston', role: 'Dr. John', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150' }
    ],
    reviews: [
      { id: 'r9', author: 'Bookworm', rating: 4.2, comment: 'Atmospheric and rich with historical puzzles.', date: '3 weeks ago', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100' }
    ]
  },
  {
    id: '9',
    title: 'Solar Winds',
    type: 'tv',
    genres: ['Sci-Fi', 'Drama', 'Action'],
    releaseYear: 2026,
    rating: 'TV-MA',
    imdbRating: 8.9,
    matchScore: 93,
    popularity: 8400,
    language: 'English',
    duration: '1 Season',
    synopsis: 'Colonies on Mars struggle for independence after Earth cuts off life-support supply ships during a global economic collapse.',
    posterUrl: 'https://images.unsplash.com/photo-1541185933-ef5d8ed016c2?w=600',
    backdropUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200',
    director: 'Ridley Scott Jr.',
    trending: true,
    seasons: [
      {
        seasonNumber: 1,
        title: 'Season 1',
        episodes: [
          { episodeNumber: 1, title: 'Red Dust', duration: '52m', synopsis: 'The supply ship fails to arrive on schedule.', thumbnail: 'https://images.unsplash.com/photo-1541185933-ef5d8ed016c2?w=300' },
          { episodeNumber: 2, title: 'Aquifer', duration: '58m', synopsis: 'Sabotage at the main water reclamation plant.', thumbnail: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=300' }
        ]
      }
    ],
    cast: [
      { name: 'Jessica Chastain', role: 'Commander', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150' }
    ],
    reviews: []
  },
  {
    id: '10',
    title: 'Shadow Syndicate',
    type: 'movie',
    genres: ['Action', 'Thriller', 'Mystery'],
    releaseYear: 2024,
    rating: 'R',
    imdbRating: 8.4,
    matchScore: 91,
    popularity: 8600,
    language: 'Spanish',
    duration: '1h 52m',
    synopsis: 'An undercover interpol agent infiltrates an international art theft ring operating across Madrid, Paris, and Buenos Aires.',
    posterUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=600',
    backdropUrl: 'https://images.unsplash.com/photo-1508739773434-c26b3d09e071?w=1200',
    director: 'Alfonso Cuaron',
    trending: false,
    cast: [
      { name: 'Javier Bardem', role: 'The Boss', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150' }
    ],
    reviews: []
  }
];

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

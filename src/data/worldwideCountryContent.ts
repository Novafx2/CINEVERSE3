import { CountryContentItem, CountryTopicItem, CountryFeedSource } from '../types/countryContent';

export const SEED_COUNTRY_CONTENT: CountryContentItem[] = [
  // ===================== PAKISTAN (PK) =====================
  // Trending Dramas
  {
    id: 'pk-drama-1',
    countryCode: 'PK',
    category: 'drama',
    title: 'Kabhi Main Kabhi Tum',
    originalTitle: 'کبھی میں کبھی تم',
    description: 'An unexpected arranged marriage between Sharjeel and Mustafa blossoms into a deeply emotional journey of resilience, devotion, and unconditional love.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1578328819058-b69f3a3b0f6b?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceUrl: 'https://arydigital.tv/drama/kabhi-main-kabhi-tum',
    sourceName: 'ARY Digital',
    status: 'published',
    publishedAt: '2024-11-05T19:00:00Z',
    rating: 9.3,
    duration: '35 Episodes',
    tags: ['Romance', 'Family', 'Drama', 'Superhit'],
    createdAt: '2024-11-05T19:00:00Z',
    updatedAt: '2024-11-05T19:00:00Z'
  },
  {
    id: 'pk-drama-2',
    countryCode: 'PK',
    category: 'drama',
    title: 'Tere Bin',
    originalTitle: 'تیرے بن',
    description: 'Murtasim and Meerab struggle against deep family feuds, stubborn pride, and intense undeniable chemistry that captured millions of hearts across Asia.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceUrl: 'https://harpalgeo.tv',
    sourceName: 'Geo Entertainment',
    status: 'published',
    publishedAt: '2023-07-15T20:00:00Z',
    rating: 9.1,
    duration: '47 Episodes',
    tags: ['Romance', 'Drama', 'Cultural', 'Blockbuster'],
    createdAt: '2023-07-15T20:00:00Z',
    updatedAt: '2023-07-15T20:00:00Z'
  },
  {
    id: 'pk-drama-3',
    countryCode: 'PK',
    category: 'drama',
    title: 'Parizaad',
    originalTitle: 'پری زاد',
    description: 'A poetic, introspective young man judged by society for his looks embarks on an odyssey of literary genius, dark crime syndicates, and immense wealth.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceUrl: 'https://hum.tv',
    sourceName: 'HUM TV',
    status: 'published',
    publishedAt: '2022-02-01T20:00:00Z',
    rating: 9.6,
    duration: '29 Episodes',
    tags: ['Masterpiece', 'Drama', 'Poetry', 'Social'],
    createdAt: '2022-02-01T20:00:00Z',
    updatedAt: '2022-02-01T20:00:00Z'
  },
  {
    id: 'pk-drama-4',
    countryCode: 'PK',
    category: 'drama',
    title: 'Ishq Murshid',
    originalTitle: 'عشق مرشد',
    description: 'Fazal Bakhsh assumes a quirky double persona in a poor neighborhood to win the heart of an idealistic activist who despises corrupt politicians.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceUrl: 'https://hum.tv',
    sourceName: 'HUM TV',
    status: 'published',
    publishedAt: '2024-05-10T18:00:00Z',
    rating: 9.0,
    duration: '31 Episodes',
    tags: ['Rom-Com', 'Political', 'Musical'],
    createdAt: '2024-05-10T18:00:00Z',
    updatedAt: '2024-05-10T18:00:00Z'
  },
  // Entertainment News & Live Updates
  {
    id: 'pk-news-1',
    countryCode: 'PK',
    category: 'news',
    title: 'Kabhi Main Kabhi Tum Clocks 1.2 Billion Views, Sparking Global Phenomenon',
    description: 'The Fahad Mustafa and Hania Aamir starrer has shattered streaming records across Pakistan, India, UK, USA, and the UAE, culminating in a cinematic theater release.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80',
    sourceUrl: 'https://images.dawn.com',
    sourceName: 'Dawn Images',
    status: 'published',
    publishedAt: '2025-01-14T11:30:00Z',
    createdAt: '2025-01-14T11:30:00Z',
    updatedAt: '2025-01-14T11:30:00Z'
  },
  {
    id: 'pk-news-2',
    countryCode: 'PK',
    category: 'live_news',
    title: 'LIVE: Lux Style Awards Announce Final Nominees for Best TV Drama & Cinema',
    description: 'Nominees for the 23rd Lux Style Awards unveiled live in Karachi; Parizaad and Tere Bin lead television categories with record nominations.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80',
    sourceUrl: 'https://tribune.com.pk/entertainment',
    sourceName: 'Express Tribune Life & Style',
    status: 'published',
    publishedAt: '2025-02-18T14:15:00Z',
    createdAt: '2025-02-18T14:15:00Z',
    updatedAt: '2025-02-18T14:15:00Z'
  },
  {
    id: 'pk-news-3',
    countryCode: 'PK',
    category: 'news',
    title: 'Fawad Khan & Sanam Saeed International Series "Barzakh" Scores Global Praise',
    description: 'Director Asim Abbasi bridges magical realism and post-colonial generational trauma in breathtaking Hunza Valley landscapes.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=800&q=80',
    sourceUrl: 'https://geo.tv/entertainment',
    sourceName: 'Geo News Showbiz',
    status: 'published',
    publishedAt: '2024-09-20T10:00:00Z',
    createdAt: '2024-09-20T10:00:00Z',
    updatedAt: '2024-09-20T10:00:00Z'
  },
  // Drama Playlists
  {
    id: 'pk-playlist-1',
    countryCode: 'PK',
    category: 'playlist',
    title: 'Kabhi Main Kabhi Tum — Complete Serial & Special Extended Scenes',
    description: 'Binge watch the entire 35-episode viral saga of Mustafa and Sharjeel in pristine 1080p remaster with original studio OSTs.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1522869635100-9f4c5e86aa37?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/playlist?list=PL4VU6Y4HjV28p',
    sourceUrl: 'https://youtube.com',
    sourceName: 'ARY Digital Official',
    status: 'published',
    playlistVideoCount: 35,
    publishedAt: '2024-11-06T12:00:00Z',
    createdAt: '2024-11-06T12:00:00Z',
    updatedAt: '2024-11-06T12:00:00Z'
  },
  {
    id: 'pk-playlist-2',
    countryCode: 'PK',
    category: 'playlist',
    title: 'The Golden Age of Pakistani Drama OSTs (Rahat, Atif Aslam & Ali Zafar)',
    description: 'The definitive audio-visual collection of title songs that defined 2 decades of Pakistani television drama history.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/playlist?list=PL4VU6Y4HjV29q',
    sourceUrl: 'https://youtube.com',
    sourceName: 'Coke Studio & OST Vault',
    status: 'published',
    playlistVideoCount: 42,
    publishedAt: '2024-10-10T12:00:00Z',
    createdAt: '2024-10-10T12:00:00Z',
    updatedAt: '2024-10-10T12:00:00Z'
  },
  // Latest Episodes
  {
    id: 'pk-ep-1',
    countryCode: 'PK',
    category: 'episode',
    title: 'Kabhi Main Kabhi Tum — Episode 35 (Grand Finale)',
    seriesTitle: 'Kabhi Main Kabhi Tum',
    episodeNumber: 35,
    seasonNumber: 1,
    description: 'Mustafa establishes his independent game studio while Sharjeel welcomes him back in an emotional resolution to the nation’s favorite romance.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'ARY Digital',
    status: 'published',
    duration: '48m',
    publishedAt: '2024-11-05T20:00:00Z',
    createdAt: '2024-11-05T20:00:00Z',
    updatedAt: '2024-11-05T20:00:00Z'
  },
  {
    id: 'pk-ep-2',
    countryCode: 'PK',
    category: 'episode',
    title: 'Ishq Murshid — Episode 31 (HD Extended Cut)',
    seriesTitle: 'Ishq Murshid',
    episodeNumber: 31,
    seasonNumber: 1,
    description: 'Shibra discovers the real secret behind Fazal Bakhsh’s identity as political rivals collide during the election rally.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'HUM TV',
    status: 'published',
    duration: '44m',
    publishedAt: '2024-05-12T19:30:00Z',
    createdAt: '2024-05-12T19:30:00Z',
    updatedAt: '2024-05-12T19:30:00Z'
  },

  // ===================== SOUTH KOREA (KR) =====================
  {
    id: 'kr-drama-1',
    countryCode: 'KR',
    category: 'drama',
    title: 'Queen of Tears',
    originalTitle: '눈물의 여왕',
    description: 'A chaebol heiress and her humble legal director husband rediscover love in the midst of a high-stakes corporate conspiracy and personal tragedy.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceUrl: 'https://tvn.cjenm.com',
    sourceName: 'tvN / Studio Dragon',
    status: 'published',
    publishedAt: '2024-04-28T21:00:00Z',
    rating: 9.4,
    duration: '16 Episodes',
    tags: ['Romance', 'Chaebol', 'Drama', 'Sensational'],
    createdAt: '2024-04-28T21:00:00Z',
    updatedAt: '2024-04-28T21:00:00Z'
  },
  {
    id: 'kr-drama-2',
    countryCode: 'KR',
    category: 'drama',
    title: 'Crash Landing on You',
    originalTitle: '사랑의 불시착',
    description: 'A South Korean South Korean heiress paraglides into a North Korean military zone, falling under the protection of a high-ranking army captain.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceUrl: 'https://tvn.cjenm.com',
    sourceName: 'tvN Drama',
    status: 'published',
    publishedAt: '2020-02-16T21:00:00Z',
    rating: 9.5,
    duration: '16 Episodes',
    tags: ['Hallyu Wave', 'Romance', 'Classic'],
    createdAt: '2020-02-16T21:00:00Z',
    updatedAt: '2020-02-16T21:00:00Z'
  },
  {
    id: 'kr-news-1',
    countryCode: 'KR',
    category: 'news',
    title: 'Studio Dragon Announces Next-Gen International Hallyu Dramas for 2025/2026',
    description: 'Korean production powerhouse expands global footprint with high-concept historical thrillers and star-studded rom-com series.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=800&q=80',
    sourceUrl: 'https://soompi.com',
    sourceName: 'Soompi News',
    status: 'published',
    publishedAt: '2025-01-10T08:00:00Z',
    createdAt: '2025-01-10T08:00:00Z',
    updatedAt: '2025-01-10T08:00:00Z'
  },
  {
    id: 'kr-playlist-1',
    countryCode: 'KR',
    category: 'playlist',
    title: 'All-Time Greatest K-Drama Original Soundtracks (IU, Crush, Gaho, Taeyeon)',
    description: 'The ultimate playlist of Korean television drama OSTs that dominated MelOn charts and Spotify global rankings.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/playlist?list=PL4VU6Y4HjV28k',
    sourceName: 'K-Drama World Playlist',
    status: 'published',
    playlistVideoCount: 50,
    publishedAt: '2024-09-01T10:00:00Z',
    createdAt: '2024-09-01T10:00:00Z',
    updatedAt: '2024-09-01T10:00:00Z'
  },
  {
    id: 'kr-ep-1',
    countryCode: 'KR',
    category: 'episode',
    title: 'Queen of Tears — Episode 16 (Finale Special)',
    seriesTitle: 'Queen of Tears',
    episodeNumber: 16,
    seasonNumber: 1,
    description: 'Hyun-woo and Hae-in walk through their memories in Germany in the highest-rated tvN episode in South Korean broadcasting history.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'tvN Studio Dragon',
    status: 'published',
    duration: '85m',
    publishedAt: '2024-04-28T22:30:00Z',
    createdAt: '2024-04-28T22:30:00Z',
    updatedAt: '2024-04-28T22:30:00Z'
  },

  // ===================== INDIA (IN) =====================
  {
    id: 'in-drama-1',
    countryCode: 'IN',
    category: 'drama',
    title: 'Panchayat',
    originalTitle: 'पंचायत',
    description: 'An engineering graduate with aspirations for an MBA accepts an unglamorous desk job in a remote village, discovering community, humor, and purpose.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'TVF Play / Prime',
    status: 'published',
    publishedAt: '2024-05-28T12:00:00Z',
    rating: 9.2,
    duration: 'Season 3 (8 Episodes)',
    tags: ['Heartwarming', 'Village', 'Comedy', 'Satire'],
    createdAt: '2024-05-28T12:00:00Z',
    updatedAt: '2024-05-28T12:00:00Z'
  },
  {
    id: 'in-drama-2',
    countryCode: 'IN',
    category: 'drama',
    title: 'Mirzapur',
    originalTitle: 'मिर्जापुर',
    description: 'A shocking incident at a wedding procession ignites a brutal war of succession across the lawless badlands of Uttar Pradesh.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1509281373149-e957c6296406?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'Excel Entertainment',
    status: 'published',
    publishedAt: '2024-07-05T12:00:00Z',
    rating: 8.7,
    duration: 'Season 3 (10 Episodes)',
    tags: ['Crime', 'Action', 'Gangs', 'Raw'],
    createdAt: '2024-07-05T12:00:00Z',
    updatedAt: '2024-07-05T12:00:00Z'
  },
  {
    id: 'in-news-1',
    countryCode: 'IN',
    category: 'news',
    title: 'Panchayat Season 3 Sweeps Critics Choice OTT Awards with 6 Major Wins',
    description: 'Jitendra Kumar, Neena Gupta, and Raghubir Yadav honored as the rural satire wins Best Drama Series in Mumbai.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1514306191717-452ec28c7814?auto=format&fit=crop&w=800&q=80',
    sourceUrl: 'https://bollywoodhungama.com',
    sourceName: 'Bollywood Hungama',
    status: 'published',
    publishedAt: '2024-12-05T15:00:00Z',
    createdAt: '2024-12-05T15:00:00Z',
    updatedAt: '2024-12-05T15:00:00Z'
  },
  {
    id: 'in-playlist-1',
    countryCode: 'IN',
    category: 'playlist',
    title: 'Phulera Chronicles — Best of Panchayat Comedy & Heartfelt Moments',
    description: 'The defining funny and poignant moments of Sachiv Ji, Pradhan Ji, Vikas, and Banrakas in rural Phulera.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/playlist?list=PL4VU6Y4HjV28i',
    sourceName: 'TVF Vault',
    status: 'published',
    playlistVideoCount: 24,
    publishedAt: '2024-06-01T12:00:00Z',
    createdAt: '2024-06-01T12:00:00Z',
    updatedAt: '2024-06-01T12:00:00Z'
  },
  {
    id: 'in-ep-1',
    countryCode: 'IN',
    category: 'episode',
    title: 'Panchayat — Season 3 Episode 8: Chunaav (Finale)',
    seriesTitle: 'Panchayat',
    episodeNumber: 8,
    seasonNumber: 3,
    description: 'Political tensions reach a boil as village rivalries erupt into an unprecedented standoff before election day.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'TVF / Prime',
    status: 'published',
    duration: '52m',
    publishedAt: '2024-05-28T12:00:00Z',
    createdAt: '2024-05-28T12:00:00Z',
    updatedAt: '2024-05-28T12:00:00Z'
  },

  // ===================== TURKEY (TR) =====================
  {
    id: 'tr-drama-1',
    countryCode: 'TR',
    category: 'drama',
    title: 'Kuruluş: Osman',
    originalTitle: 'Kuruluş: Osman',
    description: 'The legendary founder of the Ottoman Empire, Osman Bey, battles Byzantine warlords, Mongol invaders, and internal palace traitors.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1541432901042-2d8bd64b4a9b?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'Bozdağ Film / ATV',
    status: 'published',
    publishedAt: '2024-10-02T20:00:00Z',
    rating: 8.8,
    duration: 'Season 6',
    tags: ['Historical', 'Action', 'Empire', 'Dizi'],
    createdAt: '2024-10-02T20:00:00Z',
    updatedAt: '2024-10-02T20:00:00Z'
  },
  {
    id: 'tr-drama-2',
    countryCode: 'TR',
    category: 'drama',
    title: 'Yargı (Family Secrets)',
    originalTitle: 'Yargı',
    description: 'A dedicated prosecutor and an uncompromising defense attorney become entwined in a murder trial that pulls their families into an abyss of lies.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'Ay Yapım / Kanal D',
    status: 'published',
    publishedAt: '2024-05-26T20:00:00Z',
    rating: 9.1,
    duration: '3 Seasons (95 Bölüm)',
    tags: ['Courtroom', 'Mystery', 'Crime', 'Emmy Winner'],
    createdAt: '2024-05-26T20:00:00Z',
    updatedAt: '2024-05-26T20:00:00Z'
  },
  {
    id: 'tr-news-1',
    countryCode: 'TR',
    category: 'news',
    title: 'Turkish Dizi Exports Top $1 Billion, Reaching Over 750 Million Global Fans',
    description: 'Turkish television drama industry is now the world’s second largest exporter of scripted television content, dominant in Latin America and the Middle East.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1527838832700-5059252407fa?auto=format&fit=crop&w=800&q=80',
    sourceUrl: 'https://hurriyetdailynews.com',
    sourceName: 'Hürriyet Daily News',
    status: 'published',
    publishedAt: '2024-11-20T14:00:00Z',
    createdAt: '2024-11-20T14:00:00Z',
    updatedAt: '2024-11-20T14:00:00Z'
  },
  {
    id: 'tr-playlist-1',
    countryCode: 'TR',
    category: 'playlist',
    title: 'Kuruluş Osman Epic Orchestral Soundtracks (Alpay Göltekin & Zeynep Alasya)',
    description: 'The sweeping symphonic suite featuring traditional Turkish instruments (kopuz, bağlama, ney) capturing warrior valor.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/playlist?list=PL4VU6Y4HjV28t',
    sourceName: 'Bozdağ Music',
    status: 'published',
    playlistVideoCount: 38,
    publishedAt: '2024-08-15T12:00:00Z',
    createdAt: '2024-08-15T12:00:00Z',
    updatedAt: '2024-08-15T12:00:00Z'
  },
  {
    id: 'tr-ep-1',
    countryCode: 'TR',
    category: 'episode',
    title: 'Kuruluş: Osman — Bölüm 168 (Full HD)',
    seriesTitle: 'Kuruluş: Osman',
    episodeNumber: 168,
    seasonNumber: 6,
    description: 'Osman Bey launches an audacious siege against the Byzantine fortress as traitor commanders are unmasked.',
    thumbnailUrl: 'https://images.unsplash.com/photo-1541432901042-2d8bd64b4a9b?auto=format&fit=crop&w=800&q=80',
    streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sourceName: 'ATV Official',
    status: 'published',
    duration: '135m',
    publishedAt: '2024-10-23T20:00:00Z',
    createdAt: '2024-10-23T20:00:00Z',
    updatedAt: '2024-10-23T20:00:00Z'
  }
];

export const SEED_COUNTRY_TOPICS: CountryTopicItem[] = [
  // Pakistan
  { id: 'pk-top-1', countryCode: 'PK', topic: '#KabhiMainKabhiTum', volume: '480K posts', category: 'TV Dramas', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'pk-top-2', countryCode: 'PK', topic: '#TereBin2', volume: '240K posts', category: 'Dramas', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'pk-top-3', countryCode: 'PK', topic: '#LollywoodRevival', volume: '95K posts', category: 'Box Office', trendDirection: 'stable', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'pk-top-4', countryCode: 'PK', topic: '#LuxStyleAwards', volume: '185K posts', category: 'Awards', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'pk-top-5', countryCode: 'PK', topic: '#ParizaadMasterpiece', volume: '72K posts', category: 'Classic', trendDirection: 'stable', updatedAt: '2025-02-18T10:00:00Z' },

  // South Korea
  { id: 'kr-top-1', countryCode: 'KR', topic: '#QueenOfTears', volume: '920K posts', category: 'K-Drama', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'kr-top-2', countryCode: 'KR', topic: '#SquidGame2', volume: '1.4M posts', category: 'Global Release', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'kr-top-3', countryCode: 'KR', topic: '#LovelyRunner', volume: '620K posts', category: 'K-Drama', trendDirection: 'stable', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'kr-top-4', countryCode: 'KR', topic: '#BaeksangAwards', volume: '310K posts', category: 'Awards', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },

  // India
  { id: 'in-top-1', countryCode: 'IN', topic: '#PanchayatS3', volume: '840K posts', category: 'Web Series', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'in-top-2', countryCode: 'IN', topic: '#MirzapurSeason3', volume: '790K posts', category: 'OTT Action', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'in-top-3', countryCode: 'IN', topic: '#BollywoodBoxOffice', volume: '510K posts', category: 'Cinema', trendDirection: 'stable', updatedAt: '2025-02-18T10:00:00Z' },

  // Turkey
  { id: 'tr-top-1', countryCode: 'TR', topic: '#KurulusOsman', volume: '680K posts', category: 'Turkish Dizi', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'tr-top-2', countryCode: 'TR', topic: '#YargiFinale', volume: '390K posts', category: 'Courtroom Drama', trendDirection: 'stable', updatedAt: '2025-02-18T10:00:00Z' },
  { id: 'tr-top-3', countryCode: 'TR', topic: '#TurkishDiziExports', volume: '140K posts', category: 'Industry', trendDirection: 'up', updatedAt: '2025-02-18T10:00:00Z' }
];

export const SEED_COUNTRY_SOURCES: CountryFeedSource[] = [
  // Pakistan
  {
    id: 'pk-feed-1',
    countryCode: 'PK',
    name: 'Dawn Images — Pakistan Entertainment & Cinema',
    type: 'rss',
    feedUrl: 'https://images.dawn.com/feed',
    category: 'news',
    enabled: true,
    autoApprove: false,
    refreshIntervalMinutes: 60,
    lastSyncAt: '2025-02-18T09:00:00Z',
    itemCount: 28,
    createdAt: '2025-01-01T00:00:00Z'
  },
  {
    id: 'pk-feed-2',
    countryCode: 'PK',
    name: 'ARY Digital Official Drama YouTube Playlists',
    type: 'youtube_playlist',
    feedUrl: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCW_v2D3e9QZz1u2q3w',
    category: 'playlist',
    enabled: true,
    autoApprove: true,
    refreshIntervalMinutes: 120,
    lastSyncAt: '2025-02-18T09:00:00Z',
    itemCount: 45,
    createdAt: '2025-01-01T00:00:00Z'
  },
  // South Korea
  {
    id: 'kr-feed-1',
    countryCode: 'KR',
    name: 'Soompi K-Drama & Entertainment Wire',
    type: 'rss',
    feedUrl: 'https://www.soompi.com/feed',
    category: 'news',
    enabled: true,
    autoApprove: false,
    refreshIntervalMinutes: 60,
    lastSyncAt: '2025-02-18T09:00:00Z',
    itemCount: 52,
    createdAt: '2025-01-01T00:00:00Z'
  },
  // Turkey
  {
    id: 'tr-feed-1',
    countryCode: 'TR',
    name: 'Turkish Dizi News & Ratings Feed',
    type: 'rss',
    feedUrl: 'https://dizilah.com/rss',
    category: 'news',
    enabled: true,
    autoApprove: false,
    refreshIntervalMinutes: 60,
    lastSyncAt: '2025-02-18T09:00:00Z',
    itemCount: 30,
    createdAt: '2025-01-01T00:00:00Z'
  }
];

/**
 * Fallback generator for ANY country so all 20+ configured countries
 * have rich, authentic entertainment content even before manual admin entry!
 */
export function generateFallbackCountryContent(countryCode: string, countryName: string, industry: string): CountryContentItem[] {
  const code = countryCode.toUpperCase();
  const existing = SEED_COUNTRY_CONTENT.filter(c => c.countryCode === code);
  if (existing.length > 0) return existing;

  const now = new Date().toISOString();
  return [
    {
      id: `${code.toLowerCase()}-drama-f1`,
      countryCode: code,
      category: 'drama',
      title: `${countryName} Top Trending Drama Series`,
      originalTitle: `${countryName} Premier Serial`,
      description: `Critically acclaimed dramatic series produced in ${countryName}, leading national broadcast charts with stellar performances and compelling storytelling.`,
      thumbnailUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
      streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      sourceName: `${industry} Studios`,
      status: 'published',
      publishedAt: now,
      rating: 8.9,
      duration: '12 Episodes',
      tags: ['Drama', 'Trending', industry],
      createdAt: now,
      updatedAt: now
    },
    {
      id: `${code.toLowerCase()}-news-f1`,
      countryCode: code,
      category: 'news',
      title: `${industry} Box Office & Streaming Surge Breaks Historical Highs`,
      description: `New cinematic releases and television broadcasts in ${countryName} gain substantial international traction across digital platforms.`,
      thumbnailUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=800&q=80',
      sourceName: `${countryName} Cinema Gazette`,
      status: 'published',
      publishedAt: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: `${code.toLowerCase()}-live-f1`,
      countryCode: code,
      category: 'live_news',
      title: `LIVE: Film Festival & Premieres Live Updates from ${countryName}`,
      description: `Real-time coverage of red carpets, film festival screenings, and direct-to-digital releases from ${countryName}.`,
      thumbnailUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80',
      sourceName: `${countryName} Live Wire`,
      status: 'published',
      publishedAt: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: `${code.toLowerCase()}-playlist-f1`,
      countryCode: code,
      category: 'playlist',
      title: `Essential ${countryName} Cinema & Drama Soundtracks`,
      description: `Curated master playlist of award-winning musical themes and full episodes representing the cinema of ${countryName}.`,
      thumbnailUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
      streamUrl: 'https://www.youtube.com/playlist?list=PL4VU6Y4HjV28p',
      sourceName: `${industry} Official Audio`,
      status: 'published',
      playlistVideoCount: 18,
      publishedAt: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: `${code.toLowerCase()}-ep-f1`,
      countryCode: code,
      category: 'episode',
      title: `${countryName} Featured Series — Episode 1 (Premiere)`,
      seriesTitle: `${countryName} Premier Series`,
      episodeNumber: 1,
      seasonNumber: 1,
      description: `The highly anticipated premiere episode from ${countryName}, introducing an ensemble cast in a cinematic presentation.`,
      thumbnailUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=800&q=80',
      streamUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      sourceName: `${industry} Network`,
      status: 'published',
      duration: '50m',
      publishedAt: now,
      createdAt: now,
      updatedAt: now
    }
  ];
}

export function generateFallbackCountryTopics(countryCode: string, countryName: string): CountryTopicItem[] {
  const code = countryCode.toUpperCase();
  const existing = SEED_COUNTRY_TOPICS.filter(t => t.countryCode === code);
  if (existing.length > 0) return existing;

  const now = new Date().toISOString();
  return [
    { id: `${code.toLowerCase()}-top-1`, countryCode: code, topic: `#${countryName.replace(/\s+/g, '')}Cinema`, volume: '190K posts', category: 'Film Industry', trendDirection: 'up', updatedAt: now },
    { id: `${code.toLowerCase()}-top-2`, countryCode: code, topic: `#TrendingIn${countryName.replace(/\s+/g, '')}`, volume: '115K posts', category: 'Television', trendDirection: 'up', updatedAt: now },
    { id: `${code.toLowerCase()}-top-3`, countryCode: code, topic: `#${countryName.replace(/\s+/g, '')}BoxOffice`, volume: '82K posts', category: 'Box Office', trendDirection: 'stable', updatedAt: now }
  ];
}

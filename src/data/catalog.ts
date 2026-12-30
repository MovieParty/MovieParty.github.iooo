import type { MovieItem } from '../types/theater';

/**
 * Curated screening catalog using locally generated 35mm cinema artwork
 * referenced with relative paths so static GitHub Pages builds resolve cleanly.
 */
export const CURATED_MOVIES: MovieItem[] = [
  {
    id: 'kyoto-after-rain',
    title: 'Kyoto After Rain',
    director: 'Haruto Sato',
    year: 2024,
    durationSec: 276,
    genre: 'Romance',
    mood: 'Quiet & intimate',
    synopsis:
      'Two old friends share a single umbrella through Gion as paper lanterns flicker on after an evening storm, retracing a conversation left unfinished five years earlier.',
    poster: './src/assets/images/film_kyoto_rain_1798138839109.jpg',
    sourceType: 'reel',
    ambientColor: '#d98a36',
    chapters: [
      {
        time: 0,
        label: 'I. The Alley at Dusk',
        caption: 'Lanterns catch the first break in the rain along Hanamikoji.',
        image: './src/assets/images/film_kyoto_rain_1798138839109.jpg',
      },
      {
        time: 92,
        label: 'II. Blue Hour Tea',
        caption: 'Across a low wooden table, the city outside softens to amber.',
        image: './src/assets/images/film_midnight_jazz_1798138841930.jpg',
      },
      {
        time: 184,
        label: 'III. Over the Rooftops',
        caption: 'By midnight the clouds clear, leaving two glasses in candlelight.',
        image: './src/assets/images/film_paris_rooftop_1798138841472.jpg',
      },
    ],
  },
  {
    id: 'six-flights-up',
    title: 'Six Flights Up',
    director: 'Claire Morel',
    year: 2025,
    durationSec: 240,
    genre: 'French Drama',
    mood: 'Warm & conversational',
    synopsis:
      'On their last evening before a long-distance move, a couple sets a folding table on their Paris balcony and trades honest predictions about who they will be next autumn.',
    poster: './src/assets/images/film_paris_rooftop_1798138841472.jpg',
    sourceType: 'reel',
    ambientColor: '#c97e38',
    chapters: [
      {
        time: 0,
        label: 'I. Golden Windows',
        caption: 'The zinc rooftops hold the last warmth of late September.',
        image: './src/assets/images/film_paris_rooftop_1798138841472.jpg',
      },
      {
        time: 85,
        label: 'II. After Midnight',
        caption: 'Downstairs a basement record player drifts up through the stairwell.',
        image: './src/assets/images/film_midnight_jazz_1798138841930.jpg',
      },
      {
        time: 165,
        label: 'III. Northbound Fog',
        caption: 'At dawn the coast waits quiet beneath a single sweeping beam.',
        image: './src/assets/images/film_coastal_lighthouse_1798138841671.jpg',
      },
    ],
  },
  {
    id: 'saltwater-beacon',
    title: 'Saltwater Beacon',
    director: 'Eoin Gallagher',
    year: 2023,
    durationSec: 300,
    genre: 'Mystery',
    mood: 'Atmospheric & slow-burn',
    synopsis:
      'A radio archivist returns to a cliffside lighthouse during winter fog to log the final automated broadcasts, discovering taped voice notes left by the previous keeper.',
    poster: './src/assets/images/film_coastal_lighthouse_1798138841671.jpg',
    sourceType: 'reel',
    ambientColor: '#567896',
    chapters: [
      {
        time: 0,
        label: 'I. Low Tide',
        caption: 'The Atlantic settles into silver mist as the lamp begins to turn.',
        image: './src/assets/images/film_coastal_lighthouse_1798138841671.jpg',
      },
      {
        time: 105,
        label: 'II. Rain on Stone',
        caption: 'Every evening brings the same footsteps back to the harbor lane.',
        image: './src/assets/images/film_kyoto_rain_1798138839109.jpg',
      },
      {
        time: 210,
        label: 'III. Route 163',
        caption: 'By morning the tape reveals a road leading far inland.',
        image: './src/assets/images/film_desert_highway_1798138843347.jpg',
      },
    ],
  },
  {
    id: 'last-turn-red-rock',
    title: 'Last Turn Before Red Rock',
    director: 'Nora Valdez',
    year: 2024,
    durationSec: 258,
    genre: 'Road Movie',
    mood: 'Nostalgic & sunlit',
    synopsis:
      'Driving a borrowed 1970s convertible across the high desert with no map, two partners pull over at dusk to decide whether to chase the coast or start over where the highway bends.',
    poster: './src/assets/images/film_desert_highway_1798138843347.jpg',
    sourceType: 'reel',
    ambientColor: '#c96f32',
    chapters: [
      {
        time: 0,
        label: 'I. Overlook at Dusk',
        caption: 'Twin headlights carve warm gold along the canyon guardrail.',
        image: './src/assets/images/film_desert_highway_1798138843347.jpg',
      },
      {
        time: 90,
        label: 'II. Sea Mist',
        caption: 'Two days west, the desert wind trades dust for salt air.',
        image: './src/assets/images/film_coastal_lighthouse_1798138841671.jpg',
      },
      {
        time: 175,
        label: 'III. Late Table',
        caption: 'They finally stop beneath a string of glowing courtyard lamps.',
        image: './src/assets/images/film_paris_rooftop_1798138841472.jpg',
      },
    ],
  },
  {
    id: 'velvet-interlude',
    title: 'Velvet Interlude',
    director: 'Marcus Reid',
    year: 2025,
    durationSec: 264,
    genre: 'Music Drama',
    mood: 'Late-night & warm',
    synopsis:
      'Inside a cellar jazz room after the last set, a touring saxophonist and the club pianist rehearse one unreleased ballad while snow begins outside the basement grate.',
    poster: './src/assets/images/film_midnight_jazz_1798138841930.jpg',
    sourceType: 'reel',
    ambientColor: '#d49a35',
    chapters: [
      {
        time: 0,
        label: 'I. Last Set',
        caption: 'Brass warms beside a fringed table lamp as the crowd thins.',
        image: './src/assets/images/film_midnight_jazz_1798138841930.jpg',
      },
      {
        time: 92,
        label: 'II. Walk Home',
        caption: 'Wet pavement mirrors every doorway on the quiet walk north.',
        image: './src/assets/images/film_kyoto_rain_1798138839109.jpg',
      },
      {
        time: 180,
        label: 'III. Second Encore',
        caption: 'From the balcony above, the whole avenue feels like a private stage.',
        image: './src/assets/images/film_paris_rooftop_1798138841472.jpg',
      },
    ],
  },
];

export const HERO_IMAGE_PATH = './src/assets/images/hero_couples_cinema_1798138841617.jpg';

export function getMovieById(id: string | undefined): MovieItem {
  if (!id) return CURATED_MOVIES[0];
  return CURATED_MOVIES.find((movie) => movie.id === id) ?? CURATED_MOVIES[0];
}

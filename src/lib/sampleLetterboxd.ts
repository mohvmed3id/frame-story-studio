export function createSampleLetterboxdCsv(): string {
  const rows = [
    ['Date', 'Name', 'Year', 'Letterboxd URI', 'Rating', 'Rewatch', 'Review', 'Tags', 'Watched Date'],
    [
      '2026-12-18',
      'Dune: Part Two',
      '2024',
      'https://boxd.it/sample1',
      '5',
      'Yes',
      'A towering cathedral of sound and sand. Denis Villeneuve turns desert mythology into pure audiovisual awe—every frame feels carved in stone and illuminated by Arrakis twilight.',
      'imax, sci-fi, favorite',
      '2026-12-17',
    ],
    [
      '2026-12-10',
      'Past Lives',
      '2023',
      'https://boxd.it/sample2',
      '4.5',
      '',
      'Quietly devastating. Celine Song understands that the heaviest goodbyes happen in long silences, across a dim East Village bar, while two decades hover in the space between.',
      'a24, drama',
      '2026-12-09',
    ],
    [
      '2026-11-29',
      'In the Mood for Love',
      '2000',
      'https://boxd.it/sample3',
      '5',
      'Yes',
      'Slow-motion cigarette smoke, crimson corridors, and yearning woven into every glance. Wong Kar-wai captures longing like a memory you can almost touch.',
      'criterion, 35mm, classic',
      '2026-11-28',
    ],
    [
      '2026-11-15',
      'Blade Runner 2049',
      '2017',
      'https://boxd.it/sample4',
      '4.5',
      'Yes',
      'Roger Deakins paints isolation in sodium-vapor amber and snow-drenched brutalism. A sci-fi elegy about what it means to be real.',
      'sci-fi, cinematography',
      '2026-11-14',
    ],
    [
      '2026-11-02',
      'Parasite',
      '2019',
      'https://boxd.it/sample5',
      '5',
      '',
      'Razor-sharp architecture of class tension. Bong Joon-ho shifts gears from pitch-black comedy to breathless thriller without dropping a single beat.',
      'korean, oscar',
      '2026-11-01',
    ],
    [
      '2026-10-21',
      'Aftersun',
      '2022',
      'https://boxd.it/sample6',
      '4.5',
      '',
      'Sun-bleached MiniDV warmth hiding an undertow of grief. Once Under Pressure begins, you realize the entire film was a love letter written backward through time.',
      'mubi, indie',
      '2026-10-20',
    ],
  ];

  return rows
    .map((cols) => cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

export function downloadSampleCsv() {
  const csv = createSampleLetterboxdCsv();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample-letterboxd-reviews.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

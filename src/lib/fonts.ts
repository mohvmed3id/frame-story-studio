export interface StudioFont {
  name: string;
  family: string;
  category: 'Serif' | 'Sans' | 'Display' | 'Mono';
  preview: string;
}

export const STUDIO_FONTS: StudioFont[] = [
  { name: 'Playfair Display', family: 'Playfair Display', category: 'Serif', preview: 'Editorial Cinema' },
  { name: 'Instrument Serif', family: 'Instrument Serif', category: 'Serif', preview: 'Festival Title' },
  { name: 'Cormorant Garamond', family: 'Cormorant Garamond', category: 'Serif', preview: 'Classic Critique' },
  { name: 'DM Sans', family: 'DM Sans', category: 'Sans', preview: 'Clean Review' },
  { name: 'Cairo (Arabic + Latin)', family: 'Cairo', category: 'Sans', preview: 'مراجعة سينمائية' },
  { name: 'Inter', family: 'Inter', category: 'Sans', preview: 'Modern Studio' },
  { name: 'Space Grotesk', family: 'Space Grotesk', category: 'Sans', preview: 'Indie Poster' },
  { name: 'Syne', family: 'Syne', category: 'Display', preview: 'Bold Premiere' },
  { name: 'Oswald', family: 'Oswald', category: 'Display', preview: 'THEATRICAL BILL' },
  { name: 'Bebas Neue', family: 'Bebas Neue', category: 'Display', preview: 'DIRECTOR CUT' },
  { name: 'JetBrains Mono', family: 'JetBrains Mono', category: 'Mono', preview: '35MM // 2024' },
];

export async function ensureFontLoaded(fontFamily: string, weight = '400'): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await document.fonts.load(`${weight} 36px "${fontFamily}"`);
    await document.fonts.ready;
  } catch {
    // Fallback silently if offline
  }
}

export async function preloadAllStudioFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.allSettled(
      STUDIO_FONTS.map((f) => document.fonts.load(`400 32px "${f.family}"`))
    );
  } catch {
    // ignore
  }
}

export interface GeneratedWallpaper {
  /** Unique ID derived from source filename (kebab-case) */
  id: string;
  /** Human-readable display name (auto-generated from filename) */
  name: string;
  /** Primary AVIF URL */
  url: string;
  /** WebP fallback URL */
  urlWebp: string;
  /** Small AVIF URL used only by theme-picker cards */
  previewUrl?: string;
  /** Small WebP fallback URL used only by theme-picker cards */
  previewUrlWebp?: string;
}

/**
 * All available wallpapers, dynamically generated from source images.
 * The number of entries here directly determines the number of Premium themes.
 */
export const GENERATED_WALLPAPERS: GeneratedWallpaper[] = [];

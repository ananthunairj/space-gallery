export type SpaceCategory = 'all' | 'earth' | 'nebula' | 'planets' | 'cosmos';

export interface SpaceGalleryItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  date: string;
  category: Exclude<SpaceCategory, 'all'>;
  locationLabel: string;
}

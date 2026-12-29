export type OperatorId =
  | 'mci'
  | 'irancell'
  | 'rightel'
  | 'shatel'
  | 'tci'
  | 'other'
  | 'unknown';

export type TechType = '2G' | '3G' | '4G' | '5G' | 'unknown';

export type TowerCategory = 'mobile_mast' | 'mast' | 'tower' | 'antenna';

export type BaseMapStyle = 'light' | 'osm' | 'dark' | 'satellite';

export interface OperatorMeta {
  id: OperatorId;
  nameFa: string;
  nameEn: string;
  shortName: string;
  color: string;
  textColor: string;
  mnc?: string;
}

export type TowerSource = 'osm' | 'community' | 'opencellid';
export type VerificationStatus = 'pending' | 'verified';

export interface TowerRecord {
  id: string; // e.g., "node/123456" or "community/uuid"
  osmType: 'node' | 'way' | 'relation';
  osmId: number;
  lat: number;
  lng: number;
  name: string;
  operatorId: OperatorId;
  operatorRaw: string | null;
  technologies: TechType[];
  category: TowerCategory;
  categoryLabelFa: string;
  height: string | null;
  structure: string | null;
  description: string | null;
  sourceUrl: string;
  tags: Record<string, string>;
  source?: TowerSource;
  verificationStatus?: VerificationStatus;
  confirmationsCount?: number;
  verificationThreshold?: number;
  confirmedByMe?: boolean;
  cellId?: string | null;
  lac?: string | null;
  rangeMeters?: number | null;
  updatedAt?: number;
}

export interface BoundingBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface OverpassFetchResult {
  towers: TowerRecord[];
  endpoint: string;
  fromCache: boolean;
  fetchedAt: number;
}

export interface GeocodingResult {
  displayName: string;
  shortName: string;
  subtitle?: string;
  categoryLabel?: string;
  recommendedZoom?: number;
  lat: number;
  lng: number;
  bbox?: BoundingBox;
  type: string;
}

export interface FilterState {
  operators: OperatorId[]; // empty = all
  technologies: TechType[]; // empty = all
  onlyMobileTagged: boolean;
  showPending: boolean;
  showCoverageRings: boolean;
  searchQuery: string;
}

export interface QuickCity {
  id: string;
  nameFa: string;
  lat: number;
  lng: number;
  zoom: number;
}

export const QUICK_CITIES: QuickCity[] = [
  { id: 'tehran', nameFa: 'تهران', lat: 35.6997, lng: 51.3381, zoom: 13 },
  { id: 'mashhad', nameFa: 'مشهد', lat: 36.2972, lng: 59.6067, zoom: 13 },
  { id: 'isfahan', nameFa: 'اصفهان', lat: 32.6546, lng: 51.668, zoom: 13 },
  { id: 'shiraz', nameFa: 'شیراز', lat: 29.5918, lng: 52.5837, zoom: 13 },
  { id: 'tabriz', nameFa: 'تبریز', lat: 38.0792, lng: 46.2887, zoom: 13 },
  { id: 'karaj', nameFa: 'کرج', lat: 35.84, lng: 50.9391, zoom: 13 },
  { id: 'ahvaz', nameFa: 'اهواز', lat: 31.3183, lng: 48.6706, zoom: 13 },
  { id: 'qom', nameFa: 'قم', lat: 34.6401, lng: 50.8764, zoom: 13 },
  { id: 'rasht', nameFa: 'رشت', lat: 37.2808, lng: 49.5832, zoom: 13 },
  { id: 'yazd', nameFa: 'یزد', lat: 31.8974, lng: 54.3569, zoom: 13 },
  { id: 'bandar', nameFa: 'بندرعباس', lat: 27.1865, lng: 56.2808, zoom: 13 },
  { id: 'kish', nameFa: 'کیش', lat: 26.5325, lng: 53.9803, zoom: 13 },
];

export const DEFAULT_CITY = QUICK_CITIES[0];

export const IRAN_BOUNDS: [[number, number], [number, number]] = [
  [24.5, 43.5],
  [40.2, 63.8],
];

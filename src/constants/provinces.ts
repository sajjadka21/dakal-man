export interface IranProvince {
  id: string;
  nameFa: string;
  capital: string;
  lat: number;
  lng: number;
  zoom: number;
}

export const IRAN_PROVINCES: IranProvince[] = [
  { id: 'tehran', nameFa: 'تهران', capital: 'تهران', lat: 35.6997, lng: 51.3381, zoom: 11 },
  { id: 'alborz', nameFa: 'البرز', capital: 'کرج', lat: 35.84, lng: 50.9391, zoom: 11 },
  { id: 'khorasan-razavi', nameFa: 'خراسان رضوی', capital: 'مشهد', lat: 36.2972, lng: 59.6067, zoom: 10 },
  { id: 'isfahan', nameFa: 'اصفهان', capital: 'اصفهان', lat: 32.6546, lng: 51.668, zoom: 10 },
  { id: 'fars', nameFa: 'فارس', capital: 'شیراز', lat: 29.5918, lng: 52.5837, zoom: 10 },
  { id: 'azarbaijan-east', nameFa: 'آذربایجان شرقی', capital: 'تبریز', lat: 38.0792, lng: 46.2887, zoom: 10 },
  { id: 'azarbaijan-west', nameFa: 'آذربایجان غربی', capital: 'ارومیه', lat: 37.5527, lng: 45.0761, zoom: 10 },
  { id: 'khuzestan', nameFa: 'خوزستان', capital: 'اهواز', lat: 31.3183, lng: 48.6706, zoom: 10 },
  { id: 'mazandaran', nameFa: 'مازندران', capital: 'ساری', lat: 36.5659, lng: 53.0586, zoom: 10 },
  { id: 'gilan', nameFa: 'گیلان', capital: 'رشت', lat: 37.2808, lng: 49.5832, zoom: 10 },
  { id: 'golestan', nameFa: 'گلستان', capital: 'گرگان', lat: 36.8427, lng: 54.4439, zoom: 10 },
  { id: 'kerman', nameFa: 'کرمان', capital: 'کرمان', lat: 30.2839, lng: 57.0834, zoom: 10 },
  { id: 'kermanshah', nameFa: 'کرمانشاه', capital: 'کرمانشاه', lat: 34.3142, lng: 47.065, zoom: 10 },
  { id: 'qom', nameFa: 'قم', capital: 'قم', lat: 34.6401, lng: 50.8764, zoom: 11 },
  { id: 'yazd', nameFa: 'یزد', capital: 'یزد', lat: 31.8974, lng: 54.3569, zoom: 10 },
  { id: 'hormozgan', nameFa: 'هرمزگان', capital: 'بندرعباس', lat: 27.1865, lng: 56.2808, zoom: 10 },
  { id: 'bushehr', nameFa: 'بوشهر', capital: 'بوشهر', lat: 28.9234, lng: 50.8203, zoom: 10 },
  { id: 'sistan', nameFa: 'سیستان و بلوچستان', capital: 'زاهدان', lat: 29.4963, lng: 60.8629, zoom: 9 },
  { id: 'kurdistan', nameFa: 'کردستان', capital: 'سنندج', lat: 35.3113, lng: 46.996, zoom: 10 },
  { id: 'hamadan', nameFa: 'همدان', capital: 'همدان', lat: 34.7989, lng: 48.515, zoom: 10 },
  { id: 'markazi', nameFa: 'مرکزی', capital: 'اراک', lat: 34.0954, lng: 49.7013, zoom: 10 },
  { id: 'qazvin', nameFa: 'قزوین', capital: 'قزوین', lat: 36.2797, lng: 50.0049, zoom: 11 },
  { id: 'zanjan', nameFa: 'زنجان', capital: 'زنجان', lat: 36.6736, lng: 48.4787, zoom: 10 },
  { id: 'ardabil', nameFa: 'اردبیل', capital: 'اردبیل', lat: 38.2498, lng: 48.2933, zoom: 10 },
  { id: 'lorestan', nameFa: 'لرستان', capital: 'خرم‌آباد', lat: 33.4878, lng: 48.3558, zoom: 10 },
  { id: 'ilam', nameFa: 'ایلام', capital: 'ایلام', lat: 33.6374, lng: 46.4227, zoom: 10 },
  { id: 'chaharmahal', nameFa: 'چهارمحال و بختیاری', capital: 'شهرکرد', lat: 32.3256, lng: 50.8644, zoom: 10 },
  { id: 'kohgiluyeh', nameFa: 'کهگیلویه و بویراحمد', capital: 'یاسوج', lat: 30.6684, lng: 51.5875, zoom: 10 },
  { id: 'semnan', nameFa: 'سمنان', capital: 'سمنان', lat: 35.5769, lng: 53.392, zoom: 10 },
  { id: 'khorasan-north', nameFa: 'خراسان شمالی', capital: 'بجنورد', lat: 37.4747, lng: 57.329, zoom: 10 },
  { id: 'khorasan-south', nameFa: 'خراسان جنوبی', capital: 'بیرجند', lat: 32.8663, lng: 59.2211, zoom: 10 },
];

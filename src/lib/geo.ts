// Rough map positions of college cities, so "Delhi" also finds Noida, Ghaziabad and Gurugram (within 50 km).
// Coordinates are approximate city centres; a city not listed is matched by name only.
import type { College } from './types';

const P: Record<string, [number, number]> = {
  // Delhi NCR
  'new delhi': [28.61, 77.21], delhi: [28.61, 77.21], noida: [28.54, 77.39], 'greater noida': [28.47, 77.5],
  'gautam buddha nagar': [28.47, 77.5], 'gautam buddh nagar': [28.47, 77.5], ghaziabad: [28.67, 77.45],
  gurgaon: [28.46, 77.03], gurugram: [28.46, 77.03], faridabad: [28.41, 77.32], sonipat: [28.99, 77.02], sonepat: [28.99, 77.02],
  bahadurgarh: [28.69, 76.93], meerut: [28.98, 77.71], palwal: [28.14, 77.33], rohtak: [28.9, 76.61], panipat: [29.39, 76.97],
  hapur: [28.73, 77.78], muzaffarnagar: [29.47, 77.7], jhajjar: [28.61, 76.66],
  // Mumbai and Pune
  mumbai: [19.08, 72.88], 'navi mumbai': [19.03, 73.03], thane: [19.22, 72.98], kalyan: [19.24, 73.13], panvel: [18.99, 73.11],
  karjat: [18.91, 73.33], vasai: [19.39, 72.84], palghar: [19.7, 72.77], pune: [18.52, 73.86], pimpri: [18.63, 73.8],
  'pimpri chinchwad': [18.63, 73.8], lonavala: [18.75, 73.41],
  // Bengaluru, Mysuru
  bengaluru: [12.97, 77.59], bangalore: [12.97, 77.59], tumkur: [13.34, 77.1], tumakuru: [13.34, 77.1], hosur: [12.74, 77.83],
  mysuru: [12.3, 76.64], mysore: [12.3, 76.64], mandya: [12.52, 76.9],
  // Chennai
  chennai: [13.08, 80.27], kancheepuram: [12.83, 79.7], kanchipuram: [12.83, 79.7], thiruvallur: [13.14, 79.91], tiruvallur: [13.14, 79.91],
  chengalpattu: [12.69, 79.98], sriperumbudur: [12.97, 79.95], tambaram: [12.92, 80.13], avadi: [13.11, 80.1],
  // Hyderabad
  hyderabad: [17.39, 78.49], secunderabad: [17.44, 78.5], rangareddy: [17.39, 78.25], ibrahimpatan: [17.19, 78.65],
  ghatkesar: [17.45, 78.68], hayathnagar: [17.33, 78.6], bachupally: [17.54, 78.37], medchal: [17.63, 78.48], shamshabad: [17.25, 78.4],
  // Kolkata
  kolkata: [22.57, 88.36], howrah: [22.59, 88.31], barasat: [22.72, 88.48], kalyani: [22.97, 88.43], hooghly: [22.9, 88.39],
  nadia: [23.4, 88.5], durgapur: [23.52, 87.31], burdwan: [23.23, 87.86], kharagpur: [22.35, 87.23],
  // Gujarat
  ahmedabad: [23.02, 72.57], gandhinagar: [23.22, 72.65], surat: [21.17, 72.83], vadodara: [22.31, 73.18], rajkot: [22.3, 70.8], anand: [22.56, 72.95],
  // Chandigarh tricity and Punjab, Haryana, Himachal
  chandigarh: [30.73, 76.78], mohali: [30.7, 76.72], panchkula: [30.69, 76.86], kharar: [30.75, 76.65], zirakpur: [30.64, 76.82],
  ropar: [30.97, 76.53], rupnagar: [30.97, 76.53], patiala: [30.34, 76.39], ludhiana: [30.9, 75.86], jalandhar: [31.33, 75.58],
  phagwara: [31.22, 75.77], amritsar: [31.63, 74.87], kurukshetra: [29.97, 76.88], ambala: [30.38, 76.78], hisar: [29.15, 75.72],
  shimla: [31.1, 77.17], hamirpur: [31.68, 76.52], mandi: [31.71, 76.93], solan: [30.9, 77.1],
  // Uttar Pradesh, Uttarakhand
  lucknow: [26.85, 80.95], barabanki: [26.93, 81.19], kanpur: [26.45, 80.33], agra: [27.18, 78.01], mathura: [27.49, 77.67],
  aligarh: [27.88, 78.08], varanasi: [25.32, 82.97], prayagraj: [25.44, 81.85], allahabad: [25.44, 81.85], gorakhpur: [26.76, 83.37],
  bareilly: [28.37, 79.43], jhansi: [25.45, 78.57], sultanpur: [26.26, 82.07], bijnor: [29.37, 78.13], moradabad: [28.84, 78.77],
  dehradun: [30.32, 78.03], roorkee: [29.87, 77.89], haridwar: [29.95, 78.16],
  // Rajasthan
  jaipur: [26.91, 75.79], jodhpur: [26.24, 73.02], kota: [25.21, 75.86], udaipur: [24.58, 73.71], ajmer: [26.45, 74.64], pilani: [28.37, 75.6], bikaner: [28.02, 73.31],
  // Madhya Pradesh, Chhattisgarh
  bhopal: [23.26, 77.41], indore: [22.72, 75.86], ujjain: [23.18, 75.78], gwalior: [26.22, 78.18], jabalpur: [23.18, 79.99],
  sagar: [23.84, 78.74], rewa: [24.53, 81.3], raipur: [21.25, 81.63], bhilai: [21.21, 81.38], durg: [21.19, 81.28],
  // Maharashtra
  nagpur: [21.15, 79.09], nashik: [20.0, 73.79], aurangabad: [19.88, 75.34], kolhapur: [16.7, 74.24], sangli: [16.85, 74.58],
  solapur: [17.66, 75.91], jalgaon: [21.01, 75.56], amravati: [20.93, 77.75], latur: [18.4, 76.56], dhule: [20.9, 74.77],
  ahmednagar: [19.09, 74.74], satara: [17.68, 74.02], nanded: [19.15, 77.32], yavatmal: [20.39, 78.12], beed: [18.99, 75.76],
  // Bihar, Jharkhand, Odisha, North East
  patna: [25.59, 85.14], bhagalpur: [25.24, 86.98], ranchi: [23.34, 85.31], jamshedpur: [22.8, 86.2], dhanbad: [23.8, 86.43],
  bhubaneswar: [20.3, 85.82], cuttack: [20.46, 85.88], rourkela: [22.26, 84.85], berhampur: [19.31, 84.79],
  guwahati: [26.14, 91.74], silchar: [24.83, 92.78], agartala: [23.83, 91.28], shillong: [25.58, 91.89], imphal: [24.82, 93.94], jorhat: [26.75, 94.2],
  // Andhra Pradesh, Telangana
  visakhapatnam: [17.69, 83.22], vijayawada: [16.51, 80.65], guntur: [16.31, 80.44], tirupati: [13.63, 79.42], nellore: [14.44, 79.99],
  kurnool: [15.83, 78.04], kakinada: [16.99, 82.25], rajahmundry: [17.0, 81.8], warangal: [17.97, 79.59], hanamkonda: [18.01, 79.56],
  karimnagar: [18.44, 79.13], khammam: [17.25, 80.15], nizamabad: [18.67, 78.09],
  // Kerala
  thiruvananthapuram: [8.52, 76.94], trivandrum: [8.52, 76.94], kollam: [8.89, 76.61], kochi: [9.98, 76.28], cochin: [9.98, 76.28],
  ernakulam: [9.98, 76.28], thrissur: [10.53, 76.21], kottayam: [9.59, 76.52], kozhikode: [11.26, 75.78], calicut: [11.26, 75.78],
  palakkad: [10.79, 76.65], kannur: [11.87, 75.37], alappuzha: [9.5, 76.34], malappuram: [11.07, 76.07], pathanamthitta: [9.26, 76.79],
  // Tamil Nadu
  coimbatore: [11.02, 76.96], tiruppur: [11.11, 77.34], madurai: [9.93, 78.12], tiruchirappalli: [10.79, 78.7], trichy: [10.79, 78.7],
  salem: [11.66, 78.15], erode: [11.34, 77.72], vellore: [12.92, 79.13], thanjavur: [10.79, 79.14], tirunelveli: [8.71, 77.76],
  namakkal: [11.22, 78.17], dindigul: [10.36, 77.98], kanyakumari: [8.08, 77.54], nagercoil: [8.18, 77.41], karur: [10.96, 78.08],
  viluppuram: [11.94, 79.49], pudukkottai: [10.38, 78.82], cuddalore: [11.75, 79.75], krishnagiri: [12.52, 78.21],
  // Karnataka coast and north
  mangaluru: [12.91, 74.86], mangalore: [12.91, 74.86], manipal: [13.35, 74.79], udupi: [13.34, 74.74], surathkal: [13.01, 74.79],
  hubli: [15.36, 75.12], dharwad: [15.46, 75.01], belgaum: [15.85, 74.5], belagavi: [15.85, 74.5], davangere: [14.46, 75.92],
  // Smaller college towns
  itanagar: [27.08, 93.61], 'krishnan koil': [9.57, 77.68], krishnankoil: [9.57, 77.68], vaddeswaram: [16.44, 80.62], kalavakkam: [12.75, 80.2],
  banasthali: [26.4, 75.88], amethi: [26.15, 81.81], longowal: [30.21, 75.68], rajpura: [30.48, 76.59], karaikal: [10.93, 79.83],
  ponda: [15.4, 74.02], agratala: [23.83, 91.28], cuncolim: [15.18, 73.99], dimapur: [25.91, 93.73],
  'south sikkim': [27.29, 88.36], aizawl: [23.73, 92.72], 'srinagar garhwal': [30.22, 78.78], katra: [32.99, 74.93], pulwama: [33.87, 74.9],
  perundurai: [11.28, 77.59], sivakasi: [9.45, 77.8], 'yadadri bhuvangiri': [17.51, 78.89], bhongir: [17.51, 78.89],
  'north twenty four parganas': [22.72, 88.48], 'north 24 parganas': [22.72, 88.48], ananthapuramu: [14.68, 77.6], anantapur: [14.68, 77.6],
  sambalpur: [21.47, 83.97], burla: [21.5, 83.87], nitte: [13.19, 74.94], bilaspur: [22.08, 82.14], 'gautam budh nagar': [28.47, 77.5],
  tezpur: [26.63, 92.8], mangattuparamba: [11.94, 75.36], kangra: [32.1, 76.27], dharamshala: [32.22, 76.32], raebareli: [26.23, 81.23],
  'rae bareli': [26.23, 81.23], daman: [20.4, 72.83], 'naya raipur': [21.16, 81.79], 'nava raipur': [21.16, 81.79], silvassa: [20.27, 73.02],
  'bodh gaya': [24.7, 84.99], gangtok: [27.33, 88.61], kohima: [25.67, 94.11], gandhigram: [10.28, 77.94], kalady: [10.17, 76.44],
  sriperumpudur: [12.97, 79.95], modinagar: [28.83, 77.58], 'muradnagar': [28.78, 77.5], dadri: [28.55, 77.55], neemrana: [27.99, 76.38],
  'bhiwadi': [28.21, 76.86], 'manesar': [28.36, 76.94], 'kundli': [28.88, 77.12], 'murthal': [29.03, 77.07], 'jagatpura': [26.83, 75.84],
  // Others
  goa: [15.5, 73.83], panaji: [15.5, 73.83], jammu: [32.73, 74.86], srinagar: [34.08, 74.8], puducherry: [11.94, 79.81], pondicherry: [11.94, 79.81],
};

const norm = (s: string) => s.toLowerCase().replace(/[.]/g, '').replace(/[()-]/g, ' ').replace(/\s+/g, ' ').trim();

/** Tries the whole city, then each comma part ("Nitte, Udupi"), then without a bracket ("Bilaspur (Chhattisgarh)"). */
export function pointOf(c: Pick<College, 'city'>): [number, number] | null {
  const city = c.city ?? '';
  const tries = [city, city.replace(/\(.*?\)/g, ''), ...city.split(',')];
  for (const t of tries) { const p = P[norm(t)]; if (p) return p; }
  return null;
}

export function distanceKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const NEAR_KM = 50;

/** The place a search or filter names, as points: one city, or every listed city of a state among the colleges. */
export function placePoints(place: string, colleges: College[]): [number, number][] {
  const n = norm(place);
  if (P[n]) return [P[n]];
  const pts = new Map<string, [number, number]>();
  for (const c of colleges) {
    if (norm(c.state) !== n) continue;
    const p = pointOf(c);
    if (p) pts.set(p.join(','), p);
  }
  return [...pts.values()];
}

/** How far a college is from a place, when both are on the map. */
export function kmFrom(c: College, points: [number, number][]): number | null {
  const p = pointOf(c);
  if (!p || !points.length) return null;
  return Math.min(...points.map((x) => distanceKm(p, x)));
}

/** Whether a word is a city or state we know, so a search for it can add colleges nearby. */
export function isPlace(word: string, colleges: College[]): boolean {
  const n = norm(word);
  return !!P[n] || colleges.some((c) => norm(c.state) === n);
}

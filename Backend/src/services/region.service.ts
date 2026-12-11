import fs from 'node:fs';
import path from 'node:path';

export interface RegionWard {
  name: string;
  latitude: number;
  longitude: number;
}

export interface RegionProvince {
  name: string;
  latitude: number;
  longitude: number;
  wards: RegionWard[];
}

export interface RegionCatalog {
  provinces: RegionProvince[];
}

const CANDIDATE_PATHS = [
  path.resolve(__dirname, '../data/administrative-divisions.json'),
  path.resolve(process.cwd(), 'src/data/administrative-divisions.json'),
  path.resolve(process.cwd(), 'Backend/src/data/administrative-divisions.json'),
];

let cachedCatalog: RegionCatalog | null = null;

const loadCatalog = (): RegionCatalog => {
  const filePath = CANDIDATE_PATHS.find((candidate) => fs.existsSync(candidate));

  if (filePath === undefined) {
    throw new Error('Không tìm thấy dữ liệu danh mục địa bàn.');
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as RegionCatalog;
};

export const getRegionCatalog = (): RegionCatalog => {
  if (cachedCatalog === null) {
    cachedCatalog = loadCatalog();
  }

  return cachedCatalog;
};

export const findProvinceByName = (provinceName: string): RegionProvince | null =>
  getRegionCatalog().provinces.find((province) => province.name === provinceName) ?? null;

export const findWardByName = (provinceName: string, wardName: string): RegionWard | null =>
  findProvinceByName(provinceName)?.wards.find((ward) => ward.name === wardName) ?? null;

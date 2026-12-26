import regionCatalog from '../data/administrative-divisions.json';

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

const catalog = regionCatalog as RegionCatalog;

export const getRegionCatalog = (): RegionCatalog => catalog;

export const findProvinceByName = (provinceName: string): RegionProvince | null =>
  getRegionCatalog().provinces.find((province) => province.name === provinceName) ?? null;

export const findWardByName = (provinceName: string, wardName: string): RegionWard | null =>
  findProvinceByName(provinceName)?.wards.find((ward) => ward.name === wardName) ?? null;

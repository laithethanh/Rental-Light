import { env } from '../config/env';
import * as repository from '../repositories/public.repository';
import { getOrSetPublicCache } from './publicCatalogCache.service';
import { getRegionCatalog } from './region.service';

export const listAmenities = async () =>
  getOrSetPublicCache('amenities', async () => {
    const amenities = await repository.listAmenities();
    return {
      amenities: amenities.map((amenity) => ({
        id: amenity.id,
        name: amenity.name,
        icon: amenity.icon,
      })),
    };
  });

export const listRegions = async () =>
  getOrSetPublicCache('regions', async () => getRegionCatalog());

export const getSitemap = async () =>
  getOrSetPublicCache('sitemap', async () => {
    const listings = await repository.listSitemapListings(
      env.public.includePartiallyRented,
    );

    return {
      listings: listings.map((listing) => ({
        url: `${env.public.webBaseUrl}/tin/${listing.slug}`,
        lastModified: new Date(listing.updatedAt).toISOString(),
      })),
    };
  });

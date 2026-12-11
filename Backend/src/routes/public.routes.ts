import { Router } from 'express';
import * as controller from '../controllers/public.controller';
import { optionalAuthenticate } from '../middleware/optionalAuth.middleware';
import { publicReadRateLimiter } from '../middleware/rateLimit.middleware';
import { validateParams, validateQuery } from '../middleware/validate.middleware';
import {
  publicHouseSlugParamSchema,
  publicRoomIdParamSchema,
  publicSearchQuerySchema,
} from '../validators/public.validator';

const router = Router();

router.get(
  '/public/houses',
  publicReadRateLimiter,
  validateQuery(publicSearchQuerySchema),
  controller.searchHouses,
);
router.get(
  '/public/houses/:slug',
  publicReadRateLimiter,
  optionalAuthenticate,
  validateParams(publicHouseSlugParamSchema),
  controller.getHouseDetail,
);
router.get(
  '/public/rooms/:roomId',
  publicReadRateLimiter,
  optionalAuthenticate,
  validateParams(publicRoomIdParamSchema),
  controller.getRoomDetail,
);
router.get('/public/amenities', publicReadRateLimiter, controller.listAmenities);
router.get('/public/regions', publicReadRateLimiter, controller.listRegions);
router.get('/public/sitemap', publicReadRateLimiter, controller.getSitemap);

export default router;

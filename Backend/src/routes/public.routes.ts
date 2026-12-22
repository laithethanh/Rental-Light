import { Router } from 'express';
import * as controller from '../controllers/public.controller';
import { publicReadRateLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

router.get('/public/settings', publicReadRateLimiter, controller.getPublicSettings);
router.get('/public/amenities', publicReadRateLimiter, controller.listAmenities);
router.get('/public/regions', publicReadRateLimiter, controller.listRegions);
router.get('/public/sitemap', publicReadRateLimiter, controller.getSitemap);

export default router;

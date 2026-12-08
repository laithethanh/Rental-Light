import { Router } from 'express';
import * as controller from '../controllers/favorite.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import { favoriteWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { validateParams } from '../middleware/validate.middleware';
import { publicRoomIdParamSchema } from '../validators/public.validator';

const router = Router();

router.get('/me/favorites', authenticate, requireActiveUser, controller.listFavorites);
router.put(
  '/me/favorites/:roomId',
  authenticate,
  requireActiveUser,
  favoriteWriteRateLimiter,
  validateParams(publicRoomIdParamSchema),
  controller.addFavorite,
);
router.delete(
  '/me/favorites/:roomId',
  authenticate,
  requireActiveUser,
  favoriteWriteRateLimiter,
  validateParams(publicRoomIdParamSchema),
  controller.removeFavorite,
);

export default router;

import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/listing.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import { optionalAuthenticate } from '../middleware/optionalAuth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
  publicReadRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import type { ResourceScope } from '../types/rbac';
import {
  adminHideListingSchema,
  createListingOrderSchema,
  createListingSchema,
  hideListingSchema,
  listAdminListingsQuerySchema,
  listAdminOrdersQuerySchema,
  listListingPackagesQuerySchema,
  listMyListingsQuerySchema,
  listingIdParamSchema,
  listingPackageIdParamSchema,
  listingSlugParamSchema,
  publicListingSearchQuerySchema,
  rejectListingSchema,
  similarListingsQuerySchema,
  updateBoostPriceSchema,
  updateListingPackageSchema,
  updateListingSchema,
} from '../validators/listing.validator';

const router = Router();

const selfScope = async (req: Request): Promise<ResourceScope> => {
  const userId = req.auth?.userId ?? 0;
  return { houseId: null, ownerUserIds: [userId], subjectUserIds: [userId] };
};

const requireListingCreate = requirePermission(PERMISSION_CODES.LISTING_CREATE, {
  resolveScope: selfScope,
});
const requireListingUpdate = requirePermission(PERMISSION_CODES.LISTING_UPDATE, {
  resolveScope: selfScope,
});
const requireListingView = requirePermission(PERMISSION_CODES.LISTING_VIEW, {
  resolveScope: selfScope,
  allowAnyScope: true,
});
const requireListingModerate = requirePermission(PERMISSION_CODES.LISTING_MODERATE);
const requireListingPriceManage = requirePermission(PERMISSION_CODES.LISTING_PRICE_MANAGE);

router.get(
  '/public/listings',
  publicReadRateLimiter,
  validateQuery(publicListingSearchQuerySchema),
  controller.searchPublicListings,
);
router.get(
  '/public/listings/:slug/similar',
  publicReadRateLimiter,
  validateParams(listingSlugParamSchema),
  validateQuery(similarListingsQuerySchema),
  controller.listSimilarListings,
);
router.get(
  '/public/listings/:slug',
  publicReadRateLimiter,
  optionalAuthenticate,
  validateParams(listingSlugParamSchema),
  controller.getPublicListing,
);
router.get(
  '/public/listing-packages',
  publicReadRateLimiter,
  validateQuery(listListingPackagesQuerySchema),
  controller.listPackages,
);
router.get('/public/payments/vnpay/ipn', controller.vnpayIpn);
router.post('/public/payments/vnpay/ipn', controller.vnpayIpn);
router.get('/public/payments/vnpay/return', controller.vnpayReturn);

router.get(
  '/me/listing-favorites',
  authenticate,
  requireActiveUser,
  controller.listFavorites,
);
router.get(
  '/me/listing-sources',
  authenticate,
  requireActiveUser,
  requireListingCreate,
  controller.listSources,
);

router.post(
  '/listings',
  authenticate,
  adminWriteRateLimiter,
  requireListingCreate,
  validateBody(createListingSchema),
  controller.createListing,
);
router.get(
  '/listings/mine',
  authenticate,
  requireListingView,
  validateQuery(listMyListingsQuerySchema),
  controller.listMyListings,
);
router.get(
  '/listings/:listingId',
  authenticate,
  requireListingView,
  validateParams(listingIdParamSchema),
  controller.getListing,
);
router.patch(
  '/listings/:listingId',
  authenticate,
  adminWriteRateLimiter,
  requireListingUpdate,
  validateParams(listingIdParamSchema),
  validateBody(updateListingSchema),
  controller.updateListing,
);
router.delete(
  '/listings/:listingId',
  authenticate,
  adminWriteRateLimiter,
  requireListingUpdate,
  validateParams(listingIdParamSchema),
  controller.deleteListing,
);
router.patch(
  '/listings/:listingId/visibility',
  authenticate,
  adminWriteRateLimiter,
  requireListingUpdate,
  validateParams(listingIdParamSchema),
  validateBody(hideListingSchema),
  controller.setListingVisibility,
);
router.post(
  '/listings/:listingId/favorite',
  authenticate,
  requireActiveUser,
  requireListingView,
  validateParams(listingIdParamSchema),
  controller.addFavorite,
);
router.delete(
  '/listings/:listingId/favorite',
  authenticate,
  requireActiveUser,
  requireListingView,
  validateParams(listingIdParamSchema),
  controller.removeFavorite,
);
router.post(
  '/listings/:listingId/orders',
  authenticate,
  adminWriteRateLimiter,
  requireListingCreate,
  validateParams(listingIdParamSchema),
  validateBody(createListingOrderSchema),
  controller.createOrder,
);
router.post(
  '/listings/:listingId/submit',
  authenticate,
  adminWriteRateLimiter,
  requireListingUpdate,
  validateParams(listingIdParamSchema),
  controller.submitListing,
);

router.get(
  '/admin/listings',
  authenticate,
  adminReadRateLimiter,
  requireListingModerate,
  validateQuery(listAdminListingsQuerySchema),
  controller.listAdminListings,
);
router.post(
  '/admin/listings/:listingId/hide',
  authenticate,
  adminWriteRateLimiter,
  validateParams(listingIdParamSchema),
  requireListingModerate,
  validateBody(adminHideListingSchema),
  controller.adminHideListing,
);
router.post(
  '/admin/listings/:listingId/restore',
  authenticate,
  adminWriteRateLimiter,
  validateParams(listingIdParamSchema),
  requireListingModerate,
  controller.adminRestoreListing,
);
router.post(
  '/admin/listings/:listingId/approve',
  authenticate,
  adminWriteRateLimiter,
  validateParams(listingIdParamSchema),
  requireListingModerate,
  controller.approveListing,
);
router.post(
  '/admin/listings/:listingId/reject',
  authenticate,
  adminWriteRateLimiter,
  validateParams(listingIdParamSchema),
  requireListingModerate,
  validateBody(rejectListingSchema),
  controller.rejectListing,
);
router.get(
  '/admin/listing-packages',
  authenticate,
  adminReadRateLimiter,
  requireListingPriceManage,
  controller.listAllPackages,
);
router.get(
  '/admin/orders',
  authenticate,
  adminReadRateLimiter,
  requireListingModerate,
  validateQuery(listAdminOrdersQuerySchema),
  controller.listAdminOrders,
);
router.get(
  '/admin/listing-boost-prices',
  authenticate,
  adminReadRateLimiter,
  requireListingPriceManage,
  controller.listBoostPrices,
);
router.patch(
  '/admin/listing-boost-prices/:packageId',
  authenticate,
  adminWriteRateLimiter,
  validateParams(listingPackageIdParamSchema),
  requireListingPriceManage,
  validateBody(updateBoostPriceSchema),
  controller.updateBoostPrice,
);
router.patch(
  '/admin/listing-packages/:packageId',
  authenticate,
  adminWriteRateLimiter,
  validateParams(listingPackageIdParamSchema),
  requireListingPriceManage,
  validateBody(updateListingPackageSchema),
  controller.updatePackage,
);

export default router;

import { Router } from 'express';
import adminRoutes from './admin.routes';
import adminPropertyRoutes from './adminProperty.routes';
import authRoutes from './auth.routes';
import favoriteRoutes from './favorite.routes';
import filesRoutes from './files.routes';
import healthRoutes from './health.routes';
import landlordRoutes from './landlord.routes';
import landlordPropertyRoutes from './landlordProperty.routes';
import landlordStaffRoutes from './landlordStaff.routes';
import meRoutes from './me.routes';
import publicRoutes from './public.routes';
import uploadsRoutes from './uploads.routes';

const router = Router();

router.use(authRoutes);
router.use(meRoutes);
router.use(favoriteRoutes);
router.use(publicRoutes);
router.use(landlordRoutes);
router.use(landlordPropertyRoutes);
router.use(landlordStaffRoutes);
router.use(uploadsRoutes);
router.use(filesRoutes);
router.use(adminPropertyRoutes);
router.use(adminRoutes);
router.use('/health', healthRoutes);

export default router;

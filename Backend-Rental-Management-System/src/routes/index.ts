import { Router } from 'express';
import adminRoutes from './admin.routes';
import authRoutes from './auth.routes';
import filesRoutes from './files.routes';
import healthRoutes from './health.routes';
import landlordRoutes from './landlord.routes';
import meRoutes from './me.routes';
import uploadsRoutes from './uploads.routes';

const router = Router();

router.use(authRoutes);
router.use(meRoutes);
router.use(landlordRoutes);
router.use(uploadsRoutes);
router.use(filesRoutes);
router.use(adminRoutes);
router.use('/health', healthRoutes);

export default router;

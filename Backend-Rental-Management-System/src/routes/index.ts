import { Router } from 'express';
import adminRoutes from './admin.routes';
import authRoutes from './auth.routes';
import healthRoutes from './health.routes';
import meRoutes from './me.routes';

const router = Router();

router.use(authRoutes);
router.use(meRoutes);
router.use(adminRoutes);
router.use('/health', healthRoutes);

export default router;

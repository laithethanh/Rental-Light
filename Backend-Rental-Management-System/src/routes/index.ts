import { Router } from 'express';
import authRoutes from './auth.routes';
import healthRoutes from './health.routes';
import meRoutes from './me.routes';

const router = Router();

router.use(authRoutes);
router.use(meRoutes);
router.use('/health', healthRoutes);

export default router;

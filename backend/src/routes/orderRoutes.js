import { Router } from 'express';
import * as orderController from '../controllers/orderController.js';
import { authenticate, authorize } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authenticate);

router.post('/', authorize('client'), orderController.create);
router.get('/', authorize('client', 'operator'), orderController.list);
router.get('/:id', authorize('client', 'operator'), orderController.getById);
router.patch('/:id/status', authorize('client', 'operator'), orderController.updateStatus);

export default router;

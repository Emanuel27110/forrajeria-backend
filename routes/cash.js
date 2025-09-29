import express from 'express';
import { body } from 'express-validator';
import { 
  getCashRegisterStatus,
  getDailySummary,
  getRecentTransactions,
  addAdjustment,
  getCashStats,
  resetCashRegister
} from '../controllers/cashController.js';

const router = express.Router();

// Validaciones para ajustes manuales
const adjustmentValidation = [
  body('amount')
    .isNumeric()
    .withMessage('El monto debe ser un número')
    .isFloat({ min: 0.01 })
    .withMessage('El monto debe ser mayor a 0'),
  body('description')
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage('La descripción debe tener entre 3 y 200 caracteres'),
  body('type')
    .isIn(['income', 'expense'])
    .withMessage('El tipo debe ser income o expense')
];

// === RUTAS DE CAJA ===

// GET /api/cash - Obtener estado actual de la caja
router.get('/', getCashRegisterStatus);

// GET /api/cash/stats - Obtener estadísticas de la caja
router.get('/stats', getCashStats);

// GET /api/cash/daily/:date - Obtener resumen del día específico
router.get('/daily/:date', getDailySummary);

// GET /api/cash/transactions/recent - Obtener transacciones recientes
router.get('/transactions/recent', getRecentTransactions);

// POST /api/cash/adjustment - Agregar ajuste manual
router.post('/adjustment', adjustmentValidation, addAdjustment);

// DELETE /api/cash/reset - Resetear caja (¡CUIDADO!)
router.delete('/reset', resetCashRegister);

export default router;
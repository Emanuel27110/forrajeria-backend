import express from 'express';
import { body } from 'express-validator';
import {
  getAllSales,
  getSaleById,
  deleteSale,
  createSpecificSale,
  createGeneralSale,
  getSalesSummaryByDate
} from '../controllers/saleController.js';

const router = express.Router();

// Validaciones para venta específica
const specificSaleValidation = [
  body('products').isArray().withMessage('Los productos deben ser un array'),
  body('products.*.productId').notEmpty().withMessage('El ID del producto es obligatorio'),
  body('products.*.quantity').isInt({ min: 1 }).withMessage('La cantidad debe ser mayor a 0')
];

// Validaciones para venta general
const generalSaleValidation = [
  body('generalDescription').notEmpty().withMessage('La descripción es obligatoria'),
  body('generalAmount').isFloat({ min: 0.01 }).withMessage('El monto debe ser mayor a 0')
];

// Rutas
router.get('/', getAllSales);
router.get('/:id', getSaleById);
router.get('/summary/:date', getSalesSummaryByDate);
router.post('/specific', specificSaleValidation, createSpecificSale);
router.post('/general', generalSaleValidation, createGeneralSale);
router.delete('/:id', deleteSale); // Nueva ruta DELETE

export default router;
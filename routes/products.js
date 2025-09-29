import express from 'express';
import { body } from 'express-validator';
import {
  getAllProducts,
  getProductById,
  getProductByCode,
  searchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  getAllCategories,
  increasePricesByCategory
} from '../controllers/productController.js';

const router = express.Router();

// Validaciones para crear producto
const createProductValidation = [
  body('name').notEmpty().withMessage('El nombre es obligatorio'),
  body('codigo').notEmpty().withMessage('El código es obligatorio'),
  body('category').notEmpty().withMessage('La categoría es obligatoria'),
  body('stock').isNumeric().withMessage('El stock debe ser un número'),
  body('cost').isNumeric().withMessage('El costo debe ser un número'),
  body('profitPercentage').isNumeric().withMessage('El porcentaje de ganancia debe ser un número')
];

// Validaciones para actualizar producto
const updateProductValidation = [
  body('name').optional().notEmpty().withMessage('El nombre no puede estar vacío'),
  body('codigo').optional().notEmpty().withMessage('El código no puede estar vacío'),
  body('category').optional().notEmpty().withMessage('La categoría no puede estar vacía'),
  body('stock').optional().isNumeric().withMessage('El stock debe ser un número'),
  body('cost').optional().isNumeric().withMessage('El costo debe ser un número'),
  body('profitPercentage').optional().isNumeric().withMessage('El porcentaje de ganancia debe ser un número')
];

// Validación para aumento de precios
const increasePriceValidation = [
  body('percentage').isNumeric().withMessage('El porcentaje debe ser un número')
];

// Rutas - ORDEN IMPORTANTE: rutas más específicas primero
router.get('/search/:query', searchProducts); // Búsqueda por código o nombre
router.get('/code/:codigo', getProductByCode); // Búsqueda exacta por código
router.get('/categories/all', getAllCategories); // Categorías
router.get('/:id', getProductById); // Por ID - debe ir después de rutas específicas
router.get('/', getAllProducts); // Todos los productos

router.post('/', createProductValidation, createProduct);
router.put('/:id', updateProductValidation, updateProduct);
router.delete('/:id', deleteProduct);
router.put('/category/:category/increase', increasePriceValidation, increasePricesByCategory);

export default router;
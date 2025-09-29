import { validationResult } from 'express-validator';
import Sale from '../models/Sale.js';
import Product from '../models/Product.js';
import CashRegister from '../models/CashRegister.js';

// GET - Obtener todas las ventas
export const getAllSales = async (req, res) => {
  try {
    const sales = await Sale.find()
      .populate('products.productId', 'name category')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: sales
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener ventas',
      error: error.message
    });
  }
};

// GET - Obtener venta por ID
export const getSaleById = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id)
      .populate('products.productId', 'name category cost');

    if (!sale) {
      return res.status(404).json({
        success: false,
        message: 'Venta no encontrada'
      });
    }

    res.json({
      success: true,
      data: sale
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener venta',
      error: error.message
    });
  }
};

// DELETE - Eliminar venta (VERSIÓN CORREGIDA)
export const deleteSale = async (req, res) => {
  try {
    const saleId = req.params.id;
    console.log('🗑️ Iniciando eliminación de venta:', saleId);
    
    // Validar que el ID sea válido
    if (!saleId || !saleId.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: 'ID de venta inválido'
      });
    }
    
    // Buscar la venta
    const sale = await Sale.findById(saleId)
      .populate('products.productId', 'name stock')
      .lean(); // Usar lean() para mejor performance

    if (!sale) {
      return res.status(404).json({
        success: false,
        message: 'Venta no encontrada'
      });
    }

    console.log('📋 Venta encontrada:', {
      id: sale._id,
      type: sale.type,
      total: sale.total,
      productsCount: sale.products?.length || 0
    });

    // Variables para tracking de cambios
    const stockRestorations = [];
    let totalStockRestored = 0;

    // Si es una venta específica, restaurar el stock
    if (sale.type === 'specific' && sale.products && sale.products.length > 0) {
      console.log('🔄 Restaurando stock para venta específica...');
      
      for (let item of sale.products) {
        try {
          if (item.productId && item.productId._id) {
            const product = await Product.findById(item.productId._id);
            if (product) {
              const oldStock = product.stock;
              product.stock += item.quantity;
              await product.save();
              
              stockRestorations.push({
                productId: product._id,
                productName: product.name,
                quantityRestored: item.quantity,
                oldStock: oldStock,
                newStock: product.stock
              });
              
              totalStockRestored += item.quantity;
              
              console.log(`✅ Stock restaurado - ${product.name}: +${item.quantity} (${oldStock} → ${product.stock})`);
            } else {
              console.warn(`⚠️ Producto no encontrado para restaurar stock: ${item.productId._id}`);
            }
          } else {
            console.warn('⚠️ Item sin productId válido:', item);
          }
        } catch (stockError) {
          console.error('❌ Error restaurando stock para item:', item, stockError);
          // Continuamos con otros productos aunque uno falle
        }
      }
    }

    // Actualizar la caja (restar la venta)
    try {
      console.log('💰 Actualizando caja...');
      
      let cashRegister = await CashRegister.findOne();
      if (!cashRegister) {
        console.log('📝 Creando nuevo registro de caja...');
        cashRegister = new CashRegister();
      }

      // Restar el total y la ganancia con validación
      const saleTotal = sale.total || 0;
      const saleProfit = sale.profit || 0;
      
      cashRegister.totalRevenue = Math.max(0, (cashRegister.totalRevenue || 0) - saleTotal);
      cashRegister.totalProfit = Math.max(0, (cashRegister.totalProfit || 0) - saleProfit);
      
      // Agregar transacción de ajuste
      const adjustmentDescription = sale.type === 'specific' 
        ? `Eliminación de venta específica - ${sale.products?.length || 0} productos (Stock restaurado: ${totalStockRestored})`
        : `Eliminación de venta general: ${sale.generalDescription || 'Sin descripción'}`;
      
      if (!cashRegister.transactions) {
        cashRegister.transactions = [];
      }
      
      cashRegister.transactions.push({
        type: 'adjustment',
        amount: -saleTotal,
        profit: -saleProfit,
        description: adjustmentDescription,
        date: new Date(),
        saleId: null // No hay venta asociada ya que se eliminó
      });

      await cashRegister.save();
      console.log('✅ Caja actualizada correctamente');
      
    } catch (cashError) {
      console.error('❌ Error actualizando caja:', cashError);
      // No bloqueamos la eliminación por errores de caja
    }

    // Eliminar la venta
    console.log('🗑️ Eliminando venta de la base de datos...');
    await Sale.findByIdAndDelete(saleId);
    console.log('✅ Venta eliminada exitosamente');

    // Respuesta de éxito
    const responseData = {
      success: true,
      message: `Venta ${sale.type === 'specific' ? 'específica' : 'general'} eliminada exitosamente`,
      data: {
        deletedSale: {
          id: sale._id,
          type: sale.type,
          total: sale.total || 0,
          profit: sale.profit || 0,
          date: sale.createdAt,
          productsCount: sale.products?.length || 0,
          stockRestored: totalStockRestored,
          stockRestorations: stockRestorations
        }
      }
    };

    console.log('📤 Enviando respuesta exitosa:', responseData);
    res.json(responseData);

  } catch (error) {
    console.error('❌ Error en deleteSale:', error);
    console.error('Stack:', error.stack);
    
    res.status(500).json({
      success: false,
      message: 'Error interno del servidor al eliminar venta',
      error: process.env.NODE_ENV === 'development' ? {
        message: error.message,
        stack: error.stack
      } : 'Error interno del servidor'
    });
  }
};

// POST - Crear venta específica (productos del sistema)
export const createSpecificSale = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Errores de validación',
        errors: errors.array()
      });
    }

    const { products } = req.body;
    let saleProducts = [];
    let totalSale = 0;
    let totalProfit = 0;

    // Procesar cada producto de la venta
    for (let item of products) {
      const product = await Product.findById(item.productId);
      
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Producto con ID ${item.productId} no encontrado`
        });
      }

      // Verificar stock
      if (product.stock < item.quantity) {
        return res.status(400).json({
          success: false,
          message: `Stock insuficiente para ${product.name}. Stock disponible: ${product.stock}`
        });
      }

      const unitPrice = item.unitPrice || product.suggestedPrice;
      const subtotal = item.quantity * unitPrice;
      const itemProfit = item.quantity * (unitPrice - product.cost);

      saleProducts.push({
        productId: product._id,
        productName: product.name,
        quantity: item.quantity,
        unitPrice: unitPrice,
        subtotal: subtotal
      });

      totalSale += subtotal;
      totalProfit += itemProfit;

      // Actualizar stock del producto
      product.stock -= item.quantity;
      await product.save();
    }

    // Crear la venta
    const newSale = new Sale({
      type: 'specific',
      products: saleProducts,
      total: totalSale,
      profit: totalProfit
    });

    const savedSale = await newSale.save();

    // Actualizar caja
    let cashRegister = await CashRegister.findOne();
    if (!cashRegister) {
      cashRegister = new CashRegister();
    }

    await cashRegister.addSale(totalSale, totalProfit, savedSale._id, 'Venta específica');

    res.status(201).json({
      success: true,
      message: 'Venta específica creada exitosamente',
      data: {
        sale: savedSale,
        totalSale,
        totalProfit
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al crear venta específica',
      error: error.message
    });
  }
};

// POST - Crear venta general (productos no registrados)
export const createGeneralSale = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Errores de validación',
        errors: errors.array()
      });
    }

    const { generalDescription, generalAmount } = req.body;

    // Crear la venta general
    const newSale = new Sale({
      type: 'general',
      generalDescription,
      generalAmount,
      total: generalAmount,
      profit: generalAmount // Asumimos que todo es ganancia
    });

    const savedSale = await newSale.save();

    // Actualizar caja
    let cashRegister = await CashRegister.findOne();
    if (!cashRegister) {
      cashRegister = new CashRegister();
    }

    await cashRegister.addSale(generalAmount, generalAmount, savedSale._id, `Venta general: ${generalDescription}`);

    res.status(201).json({
      success: true,
      message: 'Venta general creada exitosamente',
      data: {
        sale: savedSale,
        totalSale: generalAmount,
        totalProfit: generalAmount
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al crear venta general',
      error: error.message
    });
  }
};

// GET - Obtener resumen de ventas por fecha
export const getSalesSummaryByDate = async (req, res) => {
  try {
    const date = new Date(req.params.date);
    const startOfDay = new Date(date.setHours(0, 0, 0, 0));
    const endOfDay = new Date(date.setHours(23, 59, 59, 999));

    const sales = await Sale.find({
      createdAt: { $gte: startOfDay, $lte: endOfDay }
    });

    const summary = {
      date: req.params.date,
      totalSales: sales.length,
      specificSales: sales.filter(sale => sale.type === 'specific').length,
      generalSales: sales.filter(sale => sale.type === 'general').length,
      totalAmount: sales.reduce((sum, sale) => sum + sale.total, 0),
      totalProfit: sales.reduce((sum, sale) => sum + sale.profit, 0)
    };

    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener resumen de ventas',
      error: error.message
    });
  }
};
import { validationResult } from 'express-validator';
import CashRegister from '../models/CashRegister.js';
import Sale from '../models/Sale.js';

// Función helper para crear fechas sin problemas de timezone
const createLocalDate = (dateString) => {
  // Si viene en formato YYYY-MM-DD, agregamos la hora local
  if (dateString.includes('-') && !dateString.includes('T')) {
    return new Date(dateString + 'T00:00:00');
  }
  return new Date(dateString);
};

const getStartOfDay = (dateString) => {
  const date = createLocalDate(dateString);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
};

const getEndOfDay = (dateString) => {
  const date = createLocalDate(dateString);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
};

// GET - Obtener estado actual de la caja
export const getCashRegisterStatus = async (req, res) => {
  try {
    let cashRegister = await CashRegister.findOne();
    
    if (!cashRegister) {
      cashRegister = new CashRegister();
      await cashRegister.save();
    }

    // Calcular totales de ajustes
    const totalAdjustments = cashRegister.dailyTransactions
      .filter(t => t.type === 'adjustment')
      .reduce((sum, t) => sum + t.amount, 0);

    const response = {
      totalCash: cashRegister.totalSales,
      totalSales: cashRegister.totalSales - totalAdjustments,
      totalProfit: cashRegister.totalProfit,
      totalAdjustments: totalAdjustments
    };

    res.json({
      success: true,
      data: response
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener estado de caja',
      error: error.message
    });
  }
};

// GET - Obtener resumen del día específico - CORREGIDO
export const getDailySummary = async (req, res) => {
  try {
    console.log('=== DEBUG DAILY SUMMARY ===');
    console.log('Raw date param:', req.params.date);
    
    // Usar las funciones helper para evitar problemas de timezone
    const startOfDay = getStartOfDay(req.params.date);
    const endOfDay = getEndOfDay(req.params.date);
    
    console.log('Start of day (local):', startOfDay);
    console.log('End of day (local):', endOfDay);
    console.log('Start of day ISO:', startOfDay.toISOString());
    console.log('End of day ISO:', endOfDay.toISOString());

    // Obtener ventas del día específico usando las fechas corregidas
    const dailySales = await Sale.find({
      createdAt: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    }).sort({ createdAt: -1 });

    console.log(`Found ${dailySales.length} sales for the day`);
    
    if (dailySales.length > 0) {
      console.log('First sale date:', dailySales[0].createdAt);
      console.log('Last sale date:', dailySales[dailySales.length - 1].createdAt);
    }

    let totalSales = 0;
    let totalProfit = 0;
    let specificSales = 0;
    let generalSales = 0;
    let specificCount = 0;
    let generalCount = 0;

    dailySales.forEach(sale => {
      totalSales += sale.total || 0;
      totalProfit += sale.profit || 0;

      if (sale.type === 'specific') {
        specificSales += sale.total || 0;
        specificCount++;
      } else if (sale.type === 'general') {
        generalSales += sale.total || 0;
        generalCount++;
      }
    });

    const dailySummary = {
      date: req.params.date,
      totalSales,
      totalProfit,
      totalCount: specificCount + generalCount,
      specificSales,
      specificCount,
      generalSales,
      generalCount,
      // Datos adicionales para debug
      debug: {
        startOfDay: startOfDay.toISOString(),
        endOfDay: endOfDay.toISOString(),
        salesFound: dailySales.length,
        salesDates: dailySales.map(s => s.createdAt.toISOString()).slice(0, 3) // Solo las primeras 3
      }
    };

    console.log('Final summary:', dailySummary);

    res.json({
      success: true,
      data: dailySummary
    });
  } catch (error) {
    console.error('Error in getDailySummary:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener resumen diario',
      error: error.message
    });
  }
};

// GET - Obtener transacciones recientes
export const getRecentTransactions = async (req, res) => {
  try {
    const days = 7;
    const dateFrom = new Date();
    dateFrom.setDate(dateFrom.getDate() - days);

    // Obtener ventas recientes
    const recentSales = await Sale.find({
      createdAt: { $gte: dateFrom }
    }).sort({ createdAt: -1 }).limit(20);

    // Obtener ajustes de caja recientes
    let cashRegister = await CashRegister.findOne();
    const recentAdjustments = cashRegister ? 
      cashRegister.dailyTransactions
        .filter(t => t.date >= dateFrom && t.type === 'adjustment')
        .sort((a, b) => b.date - a.date)
        .slice(0, 10) : [];

    // Combinar y formatear transacciones
    const transactions = [];

    // Agregar ventas
    recentSales.forEach(sale => {
      transactions.push({
        type: 'sale',
        saleType: sale.type,
        description: sale.type === 'specific' ? 
          `Venta específica (${sale.products?.length || 0} productos)` :
          sale.generalDescription || 'Venta general',
        amount: sale.total,
        profit: sale.profit,
        date: sale.createdAt
      });
    });

    // Agregar ajustes
    recentAdjustments.forEach(adj => {
      transactions.push({
        type: adj.amount > 0 ? 'income' : 'expense',
        description: adj.description,
        amount: Math.abs(adj.amount),
        date: adj.date
      });
    });

    // Ordenar por fecha descendente
    transactions.sort((a, b) => b.date - a.date);

    res.json({
      success: true,
      data: transactions.slice(0, 20) // Máximo 20 transacciones
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener transacciones recientes',
      error: error.message
    });
  }
};

// POST - Agregar ajuste manual a la caja
export const addAdjustment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Errores de validación',
        errors: errors.array()
      });
    }

    const { amount, description, type } = req.body;
    let cashRegister = await CashRegister.findOne();
    
    if (!cashRegister) {
      cashRegister = new CashRegister();
    }

    const adjustmentAmount = type === 'expense' ? -Math.abs(amount) : Math.abs(amount);

    // Agregar el ajuste
    cashRegister.totalSales += adjustmentAmount;
    cashRegister.totalProfit += adjustmentAmount;
    
    cashRegister.dailyTransactions.push({
      type: 'adjustment',
      description: `${type === 'income' ? 'Ingreso' : 'Gasto'}: ${description}`,
      amount: adjustmentAmount,
      profit: adjustmentAmount
    });
    
    cashRegister.lastUpdated = new Date();
    await cashRegister.save();

    res.status(201).json({
      success: true,
      message: 'Ajuste agregado exitosamente',
      data: cashRegister
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al agregar ajuste',
      error: error.message
    });
  }
};

// GET - Obtener estadísticas de la caja
export const getCashStats = async (req, res) => {
  try {
    let cashRegister = await CashRegister.findOne();
    
    // Obtener estadísticas de ventas
    const totalSales = await Sale.countDocuments();
    const allSales = await Sale.find().select('total profit createdAt');
    
    let totalSalesAmount = 0;
    let totalProfitAmount = 0;
    
    allSales.forEach(sale => {
      totalSalesAmount += sale.total;
      totalProfitAmount += sale.profit;
    });

    // Calcular promedio diario
    const firstSale = await Sale.findOne().sort({ createdAt: 1 });
    let averageDailySales = 0;
    
    if (firstSale) {
      const daysSinceFirst = Math.max(1, Math.ceil((Date.now() - firstSale.createdAt) / (1000 * 60 * 60 * 24)));
      averageDailySales = totalSalesAmount / daysSinceFirst;
    }

    // Encontrar el mejor día - CORREGIDO PARA TIMEZONE
    const salesByDay = {};
    allSales.forEach(sale => {
      // Usar la fecha local en lugar de UTC
      const localDate = new Date(sale.createdAt.getTime() - (sale.createdAt.getTimezoneOffset() * 60000));
      const day = localDate.toISOString().split('T')[0];
      if (!salesByDay[day]) {
        salesByDay[day] = 0;
      }
      salesByDay[day] += sale.total;
    });

    let bestDay = null;
    let bestDayTotal = 0;
    Object.entries(salesByDay).forEach(([date, total]) => {
      if (total > bestDayTotal) {
        bestDay = { date, total };
        bestDayTotal = total;
      }
    });

    const stats = {
      totalSales: totalSalesAmount,
      totalProfit: totalProfitAmount,
      totalTransactions: totalSales,
      averageDailySales: averageDailySales,
      bestDay: bestDay
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas',
      error: error.message
    });
  }
};

// DELETE - Resetear caja (¡CUIDADO!)
export const resetCashRegister = async (req, res) => {
  try {
    let cashRegister = await CashRegister.findOne();
    
    if (!cashRegister) {
      return res.json({
        success: true,
        message: 'No hay caja para resetear'
      });
    }

    cashRegister.totalSales = 0;
    cashRegister.totalProfit = 0;
    cashRegister.dailyTransactions = [];
    cashRegister.lastUpdated = new Date();
    
    await cashRegister.save();

    res.json({
      success: true,
      message: 'Caja reseteada exitosamente',
      data: cashRegister
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al resetear caja',
      error: error.message
    });
  }
};
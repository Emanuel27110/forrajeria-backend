import mongoose from 'mongoose';

const cashRegisterSchema = new mongoose.Schema({
  totalSales: {
    type: Number,
    default: 0,
    min: [0, 'Las ventas totales no pueden ser negativas']
  },
  totalProfit: {
    type: Number,
    default: 0,
    min: [0, 'Las ganancias totales no pueden ser negativas']
  },
  dailyTransactions: [{
    date: {
      type: Date,
      default: Date.now
    },
    type: {
      type: String,
      enum: ['sale', 'adjustment'],
      required: true
    },
    description: String,
    amount: {
      type: Number,
      required: true
    },
    profit: {
      type: Number,
      default: 0
    },
    saleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale'
    }
  }],
  lastUpdated: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Método para agregar una venta a la caja
cashRegisterSchema.methods.addSale = function(saleAmount, profit, saleId, description = '') {
  this.totalSales += saleAmount;
  this.totalProfit += profit;
  
  this.dailyTransactions.push({
    type: 'sale',
    description: description || 'Venta realizada',
    amount: saleAmount,
    profit: profit,
    saleId: saleId
  });
  
  this.lastUpdated = new Date();
  return this.save();
};

// Método para obtener resumen del día
cashRegisterSchema.methods.getDailySummary = function(date) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);
  
  const dailyTransactions = this.dailyTransactions.filter(transaction => 
    transaction.date >= startOfDay && transaction.date <= endOfDay
  );
  
  const dailySales = dailyTransactions.reduce((sum, transaction) => 
    sum + transaction.amount, 0
  );
  
  const dailyProfit = dailyTransactions.reduce((sum, transaction) => 
    sum + transaction.profit, 0
  );
  
  return {
    date: date,
    totalSales: dailySales,
    totalProfit: dailyProfit,
    transactionCount: dailyTransactions.length,
    transactions: dailyTransactions
  };
};

export default mongoose.model('CashRegister', cashRegisterSchema);
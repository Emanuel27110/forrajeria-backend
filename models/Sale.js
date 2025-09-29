import mongoose from 'mongoose';

const saleSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['specific', 'general'],
    required: true
  },
  // Para ventas específicas de productos registrados
  products: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    },
    productName: String,
    quantity: {
      type: Number,
      required: function() { return this.parent().type === 'specific'; },
      min: [1, 'La cantidad debe ser mayor a 0']
    },
    unitPrice: {
      type: Number,
      required: function() { return this.parent().type === 'specific'; }
    },
    subtotal: Number
  }],
  // Para venta general (productos no registrados)
  generalDescription: {
    type: String,
    required: function() { return this.type === 'general'; }
  },
  generalAmount: {
    type: Number,
    required: function() { return this.type === 'general'; },
    min: [0, 'El monto no puede ser negativo']
  },
  total: {
    type: Number,
    required: true,
    min: [0, 'El total no puede ser negativo']
  },
  profit: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Calcular subtotales y total antes de guardar
saleSchema.pre('save', function(next) {
  if (this.type === 'specific') {
    let total = 0;
    let totalProfit = 0;

    this.products.forEach(item => {
      item.subtotal = item.quantity * item.unitPrice;
      total += item.subtotal;
      // Para calcular ganancia necesitaríamos el costo del producto
      // Lo haremos en el controlador
    });

    this.total = total;
  } else if (this.type === 'general') {
    this.total = this.generalAmount;
    this.profit = this.generalAmount; // Asumimos que todo es ganancia en venta general
  }

  next();
});

export default mongoose.model('Sale', saleSchema);
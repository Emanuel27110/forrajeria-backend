import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'El nombre del producto es obligatorio'],
    trim: true
  },
  codigo: {
    type: String,
    required: [true, 'El código del producto es obligatorio'],
    trim: true,
    unique: true,
    index: true
  },
  category: {
    type: String,
    required: [true, 'La categoría es obligatoria'],
    trim: true
  },
  stock: {
    type: Number,
    required: [true, 'El stock es obligatorio'],
    min: [0, 'El stock no puede ser negativo'],
    default: 0
  },
  cost: {
    type: Number,
    required: [true, 'El costo es obligatorio'],
    min: [0, 'El costo no puede ser negativo']
  },
  profitPercentage: {
    type: Number,
    required: [true, 'El porcentaje de ganancia es obligatorio'],
    min: [0, 'El porcentaje de ganancia no puede ser negativo'],
    default: 20
  },
  suggestedPrice: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Middleware para calcular el precio sugerido antes de guardar
productSchema.pre('save', function(next) {
  this.suggestedPrice = this.cost * (1 + this.profitPercentage / 100);
  next();
});

// Método para actualizar precio con nuevo porcentaje de ganancia
productSchema.methods.updateProfitPercentage = function(newPercentage) {
  this.profitPercentage = newPercentage;
  this.suggestedPrice = this.cost * (1 + newPercentage / 100);
  return this.save();
};

export default mongoose.model('Product', productSchema);
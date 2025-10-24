import { validationResult } from 'express-validator';
import Product from '../models/Product.js';

// GET - Obtener todos los productos (con paginación opcional)
export const getAllProducts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || null; // si no se pasa, trae todo
    const limit = parseInt(req.query.limit) || null;

    if (page && limit) {
      // --- MODO PAGINADO ---
      const skip = (page - 1) * limit;
      const total = await Product.countDocuments();
      const products = await Product.find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      return res.json({
        success: true,
        paginated: true,
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        totalProducts: total,
        data: products
      });
    }

    // --- MODO NORMAL (sin paginación) ---
    const products = await Product.find().sort({ createdAt: -1 });
    res.json({
      success: true,
      paginated: false,
      data: products
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener productos',
      error: error.message
    });
  }
};

// GET - Buscar productos por código o nombre
export const searchProducts = async (req, res) => {
  try {
    const { query } = req.params;
    
    if (!query || query.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Query de búsqueda es requerido'
      });
    }

    const searchTerm = query.trim();
    
    // Buscar por código exacto o nombre que contenga el término
    const products = await Product.find({
      $or: [
        { codigo: { $regex: searchTerm, $options: 'i' } },
        { name: { $regex: searchTerm, $options: 'i' } }
      ],
      stock: { $gt: 0 } // Solo productos con stock
    }).sort({ codigo: 1, name: 1 });

    res.json({
      success: true,
      data: products,
      searchTerm: searchTerm,
      count: products.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al buscar productos',
      error: error.message
    });
  }
};

// GET - Obtener producto por código (búsqueda exacta)
export const getProductByCode = async (req, res) => {
  try {
    const { codigo } = req.params;
    
    if (!codigo) {
      return res.status(400).json({
        success: false,
        message: 'Código es requerido'
      });
    }

    const product = await Product.findOne({ 
      codigo: codigo.toUpperCase(),
      stock: { $gt: 0 }
    });
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Producto no encontrado o sin stock'
      });
    }

    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al buscar producto por código',
      error: error.message
    });
  }
};

// GET - Obtener producto por ID
export const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Producto no encontrado'
      });
    }
    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener producto',
      error: error.message
    });
  }
};

// POST - Crear nuevo producto
export const createProduct = async (req, res) => {
  try {
    // Verificar errores de validación
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Errores de validación',
        errors: errors.array()
      });
    }

    const { name, codigo, category, stock, cost, profitPercentage } = req.body;

    // Verificar si el código ya existe
    const existingProduct = await Product.findOne({ codigo });
    if (existingProduct) {
      return res.status(400).json({
        success: false,
        message: 'Ya existe un producto con ese código'
      });
    }

    const newProduct = new Product({
      name,
      codigo,
      category,
      stock,
      cost,
      profitPercentage
    });

    const savedProduct = await newProduct.save();
    res.status(201).json({
      success: true,
      message: 'Producto creado exitosamente',
      data: savedProduct
    });
  } catch (error) {
    // Manejo de error de código duplicado de MongoDB
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Ya existe un producto con ese código'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error al crear producto',
      error: error.message
    });
  }
};

// PUT - Actualizar producto
export const updateProduct = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Errores de validación',
        errors: errors.array()
      });
    }

    // Si se está actualizando el código, verificar que no exista
    if (req.body.codigo) {
      const existingProduct = await Product.findOne({ 
        codigo: req.body.codigo, 
        _id: { $ne: req.params.id } 
      });
      if (existingProduct) {
        return res.status(400).json({
          success: false,
          message: 'Ya existe un producto con ese código'
        });
      }
    }

    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!updatedProduct) {
      return res.status(404).json({
        success: false,
        message: 'Producto no encontrado'
      });
    }

    res.json({
      success: true,
      message: 'Producto actualizado exitosamente',
      data: updatedProduct
    });
  } catch (error) {
    // Manejo de error de código duplicado de MongoDB
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Ya existe un producto con ese código'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error al actualizar producto',
      error: error.message
    });
  }
};

// DELETE - Eliminar producto
export const deleteProduct = async (req, res) => {
  try {
    const deletedProduct = await Product.findByIdAndDelete(req.params.id);
    
    if (!deletedProduct) {
      return res.status(404).json({
        success: false,
        message: 'Producto no encontrado'
      });
    }

    res.json({
      success: true,
      message: 'Producto eliminado exitosamente',
      data: deletedProduct
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al eliminar producto',
      error: error.message
    });
  }
};

// GET - Obtener categorías únicas
export const getAllCategories = async (req, res) => {
  try {
    const categories = await Product.distinct('category');
    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al obtener categorías',
      error: error.message
    });
  }
};

// PUT - Actualizar precios por categoría (para el aumento masivo)
export const increasePricesByCategory = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Errores de validación',
        errors: errors.array()
      });
    }

    const { category } = req.params;
    const { percentage } = req.body;

    // Buscar todos los productos de esa categoría
    const products = await Product.find({ category });

    if (products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No se encontraron productos en esa categoría'
      });
    }

    // Actualizar cada producto
    const updatedProducts = [];
    for (let product of products) {
      const newProfitPercentage = product.profitPercentage + percentage;
      await product.updateProfitPercentage(newProfitPercentage);
      updatedProducts.push(product);
    }

    res.json({
      success: true,
      message: `Se actualizaron ${updatedProducts.length} productos de la categoría "${category}"`,
      data: {
        category,
        percentage,
        updatedCount: updatedProducts.length,
        products: updatedProducts
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al actualizar precios por categoría',
      error: error.message
    });
  }
};
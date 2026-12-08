import { sequelize } from "../config/database.js";
import { Category } from "./Category.js";
import { User } from "./User.js";
import { Product } from "./Product.js";
import { Order } from "./Order.js";

Category.hasMany(Product, { foreignKey: "categoryId", as: "products" });
Product.belongsTo(Category, { foreignKey: "categoryId", as: "category" });

User.hasMany(Order, { foreignKey: "userId", as: "orders" });
Order.belongsTo(User, { foreignKey: "userId", as: "user" });

Product.hasMany(Order, { foreignKey: "productId", as: "orders" });
Order.belongsTo(Product, { foreignKey: "productId", as: "product" });

export { sequelize, Category, User, Product, Order };
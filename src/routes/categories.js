import express from "express";
import { Category } from "../models/index.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const categories = await Category.findAll({ order: [["id", "ASC"]] });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
import { User } from "../models/index.js";

export async function requireUser(req, res, next) {
  try {
    const userId = req.header("x-user-id");
    if (!userId) {
      return res.status(401).json({ error: "Заголовок x-user-id обязателен" });
    }
    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(401).json({ error: "Пользователь не найден" });
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Не авторизован" });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Недостаточно прав" });
    }
    next();
  };
}
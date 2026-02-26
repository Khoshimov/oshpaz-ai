import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

// Initialize SQLite Database
const dbDir = path.join(process.cwd(), "data");
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir);
}
const db = new Database(path.join(dbDir, "recipes.db"));

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ingredients TEXT NOT NULL,
    recipe_data TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_data TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  
  // Get History
  app.get("/api/history", (req, res) => {
    try {
      const stmt = db.prepare("SELECT * FROM history ORDER BY created_at DESC LIMIT 10");
      const history = stmt.all().map((row: any) => ({
        ...row,
        ingredients: JSON.parse(row.ingredients),
        recipe_data: JSON.parse(row.recipe_data)
      }));
      res.json(history);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch history" });
    }
  });

  // Save to History
  app.post("/api/history", (req, res) => {
    try {
      const { ingredients, recipe_data } = req.body;
      const stmt = db.prepare("INSERT INTO history (ingredients, recipe_data) VALUES (?, ?)");
      const info = stmt.run(JSON.stringify(ingredients), JSON.stringify(recipe_data));
      res.json({ id: info.lastInsertRowid });
    } catch (error) {
      res.status(500).json({ error: "Failed to save history" });
    }
  });

  // Get Favorites
  app.get("/api/favorites", (req, res) => {
    try {
      const stmt = db.prepare("SELECT * FROM favorites ORDER BY created_at DESC");
      const favorites = stmt.all().map((row: any) => ({
        ...row,
        recipe_data: JSON.parse(row.recipe_data)
      }));
      res.json(favorites);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch favorites" });
    }
  });

  // Add to Favorites
  app.post("/api/favorites", (req, res) => {
    try {
      const { recipe_data } = req.body;
      const stmt = db.prepare("INSERT INTO favorites (recipe_data) VALUES (?)");
      const info = stmt.run(JSON.stringify(recipe_data));
      res.json({ id: info.lastInsertRowid });
    } catch (error) {
      res.status(500).json({ error: "Failed to add to favorites" });
    }
  });

  // Remove from Favorites
  app.delete("/api/favorites/:id", (req, res) => {
    try {
      const stmt = db.prepare("DELETE FROM favorites WHERE id = ?");
      stmt.run(req.params.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to remove from favorites" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    // SPA fallback
    app.get("*", (req, res) => {
      res.sendFile(path.resolve(process.cwd(), "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

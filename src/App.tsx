import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChefHat, X, Plus, Utensils, Heart, Clock, AlertCircle, WifiOff } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface Recipe {
  title: string;
  description: string;
  ingredients: string[];
  instructions: string[];
  prepTime: string;
  difficulty: string;
}

export default function App() {
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [favorites, setFavorites] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    fetchHistory();
    fetchFavorites();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/history');
      if (res.ok) {
        const data = await res.json();
        setHistory(data);
      }
    } catch (e) {
      console.error("Failed to fetch history");
    }
  };

  const fetchFavorites = async () => {
    try {
      const res = await fetch('/api/favorites');
      if (res.ok) {
        const data = await res.json();
        setFavorites(data);
      }
    } catch (e) {
      console.error("Failed to fetch favorites");
    }
  };

  const handleAddIngredient = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputValue.trim().toLowerCase();
    if (trimmed && !ingredients.includes(trimmed)) {
      setIngredients([...ingredients, trimmed]);
      setInputValue('');
    }
  };

  const removeIngredient = (ing: string) => {
    setIngredients(ingredients.filter(i => i !== ing));
  };

  const generateRecipe = async () => {
    if (ingredients.length === 0) {
      setError("Iltimos, kamida bitta masalliq kiriting!");
      return;
    }
    if (isOffline) {
      setError("Internet aloqasi yo'q. Iltimos, internetni tekshiring.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setRecipes([]);

    try {
      const prompt = `Men quyidagi masalliqlarga egaman: ${ingredients.join(', ')}. 
      Shu masalliqlardan foydalanib tayyorlash mumkin bo'lgan 3 ta turli xil O'zbek milliy taomlari yoki O'zbek oshxonasiga xos retseptlarni o'ylab top. 
      Agar kiritilgan narsalar umuman ovqatga ishlatilmaydigan narsalar bo'lsa (masalan, tosh, mix, shippak), 
      hazil bilan "Kechirasiz, bu narsalardan taom tayyorlab bo'lmaydi!" deb javob qaytar va qolgan maydonlarni bo'sh qoldir.
      Javobingni faqat JSON formatida qaytar.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isEdible: {
                type: Type.BOOLEAN,
                description: "Kiritilgan masalliqlardan taom tayyorlash mumkinmi?"
              },
              jokeMessage: {
                type: Type.STRING,
                description: "Agar masalliqlar yeyishga yaroqsiz bo'lsa, hazil xabar."
              },
              recipes: {
                type: Type.ARRAY,
                description: "3 ta O'zbek milliy taomlari retseptlari ro'yxati",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: "Taom nomi" },
                    description: { type: Type.STRING, description: "Taom haqida qisqacha ma'lumot" },
                    ingredients: { 
                      type: Type.ARRAY, 
                      items: { type: Type.STRING },
                      description: "Kerakli masalliqlar ro'yxati (o'lchovlari bilan)"
                    },
                    instructions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "Tayyorlash qadamlari"
                    },
                    prepTime: { type: Type.STRING, description: "Tayyorlanish vaqti (masalan, '30 daqiqa')" },
                    difficulty: { type: Type.STRING, description: "Qiyinchilik darajasi (Oson, O'rtacha, Qiyin)" }
                  }
                }
              }
            },
            required: ["isEdible"]
          }
        }
      });

      const result = JSON.parse(response.text || "{}");

      if (result.isEdible === false) {
        setError(result.jokeMessage || "Kechirasiz, bu masalliqlardan taom tayyorlab bo'lmaydi! 😅");
        setIsLoading(false);
        return;
      }

      const generatedRecipes: Recipe[] = result.recipes || [];
      setRecipes(generatedRecipes);

      // Save to history
      if (generatedRecipes.length > 0) {
        await fetch('/api/history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ingredients, recipe_data: generatedRecipes })
        });
        fetchHistory();
      }

    } catch (err) {
      console.error(err);
      setError("Xatolik yuz berdi. Iltimos, qaytadan urinib ko'ring.");
    } finally {
      setIsLoading(false);
    }
  };

  const addToFavorites = async (recipeData: Recipe) => {
    try {
      await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipe_data: recipeData })
      });
      fetchFavorites();
    } catch (err) {
      console.error("Failed to add to favorites");
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans selection:bg-orange-200">
      {/* Header */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 text-orange-600">
            <ChefHat size={28} strokeWidth={2.5} />
            <h1 className="text-xl font-bold tracking-tight">Aqlli Retsept</h1>
          </div>
          {isOffline && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 px-2.5 py-1 rounded-full">
              <WifiOff size={14} />
              <span>Oflayn</span>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 space-y-8">
        {/* Input Section */}
        <section className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200">
          <h2 className="text-lg font-semibold mb-4">Uyingizda nimalar bor?</h2>
          
          <form onSubmit={handleAddIngredient} className="relative flex items-center">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Masalan: kartoshka, go'sht, piyoz..."
              className="w-full bg-stone-100 border-transparent focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-200 rounded-xl py-3 pl-4 pr-12 transition-all outline-none"
            />
            <button 
              type="submit"
              disabled={!inputValue.trim()}
              className="absolute right-2 p-2 text-stone-400 hover:text-orange-600 disabled:opacity-50 transition-colors"
            >
              <Plus size={20} />
            </button>
          </form>

          {/* Chips */}
          <div className="flex flex-wrap gap-2 mt-4">
            <AnimatePresence>
              {ingredients.map((ing) => (
                <motion.div
                  key={ing}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="flex items-center gap-1.5 bg-orange-100 text-orange-800 px-3 py-1.5 rounded-full text-sm font-medium"
                >
                  <span>{ing}</span>
                  <button 
                    onClick={() => removeIngredient(ing)}
                    className="hover:bg-orange-200 rounded-full p-0.5 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <div className="mt-6">
            <button
              onClick={generateRecipe}
              disabled={isLoading || ingredients.length === 0}
              className="w-full sm:w-auto bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              <Utensils size={18} />
              <span>Retsept o'ylab topish</span>
            </button>
          </div>
        </section>

        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-start gap-3"
            >
              <AlertCircle className="shrink-0 mt-0.5" size={18} />
              <p>{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading State */}
        {isLoading && (
          <div className="py-12 flex flex-col items-center justify-center text-stone-500">
            <motion.div
              animate={{ 
                rotate: [0, 10, -10, 10, 0],
                y: [0, -10, 0]
              }}
              transition={{ 
                duration: 2, 
                repeat: Infinity,
                ease: "easeInOut" 
              }}
              className="text-orange-500 mb-4"
            >
              <ChefHat size={48} />
            </motion.div>
            <p className="font-medium animate-pulse">Oshpaz AI ovqat tayyorlamoqda...</p>
          </div>
        )}

        {/* Recipe Result */}
        <AnimatePresence>
          {recipes.length > 0 && !isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
              <h2 className="text-2xl font-bold text-stone-800 border-b border-stone-200 pb-2">Siz uchun 3 xil O'zbekona retsept:</h2>
              {recipes.map((rec, index) => (
                <div key={index} className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
                  <div className="bg-orange-50 p-6 border-b border-orange-100 flex justify-between items-start gap-4">
                    <div>
                      <h3 className="text-2xl font-bold text-stone-900 mb-2">{rec.title}</h3>
                      <p className="text-stone-600">{rec.description}</p>
                    </div>
                    <button 
                      onClick={() => addToFavorites(rec)}
                      className="shrink-0 p-2 text-orange-600 hover:bg-orange-100 rounded-full transition-colors"
                      title="Saqlanganlarga qo'shish"
                    >
                      <Heart size={24} />
                    </button>
                  </div>
                  
                  <div className="p-6 flex flex-wrap gap-4 text-sm text-stone-600 border-b border-stone-100 bg-stone-50/50">
                    <div className="flex items-center gap-1.5">
                      <Clock size={16} />
                      <span>{rec.prepTime}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ChefHat size={16} />
                      <span>{rec.difficulty}</span>
                    </div>
                  </div>

                  <div className="p-6 grid md:grid-cols-3 gap-8">
                    <div className="md:col-span-1">
                      <h4 className="font-semibold text-lg mb-4 flex items-center gap-2">
                        <span className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center text-sm">🛒</span>
                        Masalliqlar
                      </h4>
                      <ul className="space-y-2">
                        {rec.ingredients?.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-stone-700">
                            <span className="text-orange-400 mt-1">•</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    
                    <div className="md:col-span-2">
                      <h4 className="font-semibold text-lg mb-4 flex items-center gap-2">
                        <span className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center text-sm">👨‍🍳</span>
                        Tayyorlash usuli
                      </h4>
                      <ol className="space-y-4">
                        {rec.instructions?.map((step, idx) => (
                          <li key={idx} className="flex gap-3 text-stone-700">
                            <span className="font-bold text-orange-300 shrink-0">{idx + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* History & Favorites Tabs (Simple view) */}
        {(history.length > 0 || favorites.length > 0) && (
          <div className="grid md:grid-cols-2 gap-6 pt-8 border-t border-stone-200">
            {/* History */}
            <div>
              <h3 className="font-semibold text-stone-900 mb-4 flex items-center gap-2">
                <Clock size={18} className="text-stone-400" />
                Oxirgi qidiruvlar
              </h3>
              <div className="space-y-3">
                {history.slice(0, 5).map((h, i) => {
                  const isArray = Array.isArray(h.recipe_data);
                  const title = isArray ? `${h.recipe_data[0]?.title} va yana ${h.recipe_data.length - 1} ta` : h.recipe_data.title;
                  return (
                    <div key={i} className="bg-white p-3 rounded-xl border border-stone-200 text-sm cursor-pointer hover:border-orange-300 transition-colors" onClick={() => {
                      setIngredients(h.ingredients);
                      setRecipes(isArray ? h.recipe_data : [h.recipe_data]);
                    }}>
                      <div className="font-medium text-stone-800">{title}</div>
                      <div className="text-stone-500 truncate mt-1">{h.ingredients.join(', ')}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Favorites */}
            <div>
              <h3 className="font-semibold text-stone-900 mb-4 flex items-center gap-2">
                <Heart size={18} className="text-red-400" />
                Saqlanganlar
              </h3>
              <div className="space-y-3">
                {favorites.slice(0, 5).map((f, i) => (
                  <div key={i} className="bg-white p-3 rounded-xl border border-stone-200 text-sm cursor-pointer hover:border-orange-300 transition-colors" onClick={() => {
                    setRecipes([f.recipe_data]);
                  }}>
                    <div className="font-medium text-stone-800">{f.recipe_data.title}</div>
                    <div className="text-stone-500 mt-1 flex items-center gap-3">
                      <span className="flex items-center gap-1"><Clock size={12}/> {f.recipe_data.prepTime}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

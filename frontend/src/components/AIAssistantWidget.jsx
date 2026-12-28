import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, ShoppingCart, Sparkles, X } from 'lucide-react';
import api from '../api/client';
import { useCart } from '../context/CartContext';
import { formatINR } from '../utils/format';

export function AIAssistantWidget() {
  const { addToCart } = useCart();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! I am the ElectroNova AI Hardware Advisor. Ask me for recommendations by budget, brand, or use case.',
      products: [],
      prompts: [
        'Best ANC headphones under ₹30,000',
        'Top flagship laptops for 3D work',
        'Gaming mouse under ₹20,000',
      ],
    },
  ]);

  const sendQuery = async (queryText) => {
    const q = (queryText ?? input).trim();
    if (!q || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const res = await api.post('/products/ai-assistant/', { message: q });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.data.reply,
          products: res.data.products || [],
          prompts: res.data.suggested_prompts || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Sorry, I could not reach the catalog assistant right now. Try searching in the Shop page.',
          products: [],
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open AI Shopping Assistant"
        className="fixed bottom-5 right-5 z-40 w-13 h-13 px-4 py-3 rounded-full bg-purple-electric hover:bg-purple-neon text-white shadow-purple-glow flex items-center gap-2 text-xs font-semibold transition-transform hover:scale-105"
      >
        <Bot className="w-5 h-5" />
        <span className="hidden sm:inline">AI Advisor</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            aria-label="AI Shopping Assistant"
            className="fixed bottom-20 right-5 z-50 w-[92vw] max-w-md glass-card border-purple-electric/45 shadow-glass overflow-hidden flex flex-col max-h-[75vh]"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-obsidian-950/90">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-glow" />
                <span className="font-display font-semibold text-sm text-white">ElectroNova AI Advisor</span>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-silver-400 hover:text-white" aria-label="Close AI Advisor">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {messages.map((m, idx) => (
                <div key={idx} className={`space-y-2 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
                  <div
                    className={`inline-block max-w-[90%] p-3 rounded-2xl leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-purple-electric text-white'
                        : 'bg-obsidian-950/85 border border-white/10 text-silver-200'
                    }`}
                  >
                    {m.text}
                  </div>

                  {m.products?.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {m.products.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-xl bg-obsidian-950/75 border border-white/10 flex items-center gap-2.5"
                        >
                          {p.primary_image && (
                            <img src={p.primary_image} alt={p.name} className="w-10 h-10 rounded-lg object-cover shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <Link to={`/product/${p.slug}`} onClick={() => setOpen(false)} className="font-semibold text-white hover:text-purple-glow block truncate">
                              {p.name}
                            </Link>
                            <div className="text-[11px] font-mono text-purple-glow">{formatINR(p.discounted_price)}</div>
                          </div>
                          <button
                            type="button"
                            disabled={p.stock_quantity <= 0}
                            onClick={() => addToCart(p, 1)}
                            className="p-1.5 rounded-lg bg-purple-electric/20 text-purple-glow hover:bg-purple-electric hover:text-white"
                            aria-label={`Add ${p.name} to cart`}
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.prompts?.length > 0 && idx === messages.length - 1 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.prompts.map((pr) => (
                        <button
                          key={pr}
                          type="button"
                          onClick={() => sendQuery(pr)}
                          className="px-2.5 py-1 rounded-full bg-purple-electric/15 border border-purple-electric/35 text-[11px] text-purple-glow hover:bg-purple-electric/25"
                        >
                          {pr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {busy && <div className="text-xs text-silver-400">Analyzing catalog specs...</div>}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuery();
              }}
              className="p-3 border-t border-white/10 flex gap-2 bg-obsidian-950/80"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask e.g. best camera under 100k..."
                className="input-field py-2 text-xs flex-1"
              />
              <button type="submit" disabled={busy} className="btn-primary py-2 px-3 text-xs">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}

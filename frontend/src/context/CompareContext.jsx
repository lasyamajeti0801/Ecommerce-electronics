import { createContext, useContext, useState } from 'react';
import { useToast } from './ToastContext';

const CompareContext = createContext(null);

export function CompareProvider({ children }) {
  const { showToast } = useToast();
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem('electronova_compare');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const persist = (next) => {
    setItems(next);
    localStorage.setItem('electronova_compare', JSON.stringify(next));
  };

  const isInCompare = (slug) => items.some((p) => p.slug === slug);

  const toggleCompare = (product) => {
    if (isInCompare(product.slug)) {
      persist(items.filter((p) => p.slug !== product.slug));
      showToast(`${product.name} removed from compare.`, 'info');
      return;
    }
    if (items.length >= 4) {
      showToast('You can compare up to 4 products at a time.', 'error');
      return;
    }
    persist([
      ...items,
      {
        id: product.id,
        slug: product.slug,
        name: product.name,
        primary_image: product.primary_image,
        discounted_price: product.discounted_price,
      },
    ]);
    showToast(`${product.name} added to compare.`);
  };

  const clearCompare = () => persist([]);

  return (
    <CompareContext.Provider value={{ compareItems: items, isInCompare, toggleCompare, clearCompare }}>
      {children}
    </CompareContext.Provider>
  );
}

export const useCompare = () => useContext(CompareContext);

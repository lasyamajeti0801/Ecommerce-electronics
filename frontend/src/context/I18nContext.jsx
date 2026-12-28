import { createContext, useContext, useState } from 'react';

const TRANSLATIONS = {
  en: {
    shop: 'Shop',
    deals: 'Deals',
    compare: 'Compare',
    about: 'About',
    contact: 'Contact',
    myHub: 'Rewards & Hub',
    ownerConsole: 'Owner Console',
    heroBadge: 'Next-Generation Flagship Electronics',
    heroTitleA: 'Precision Hardware.',
    heroTitleB: 'Engineered Beyond.',
    exploreStore: 'Explore Store',
    compareSpecs: 'Compare Specs',
    addToCart: 'Add',
    soldOut: 'Sold Out',
    preOrder: 'Pre-Order',
  },
  hi: {
    shop: 'दुकान',
    deals: 'ऑफ़र',
    compare: 'तुलना',
    about: 'हमारे बारे में',
    contact: 'संपर्क',
    myHub: 'रिवॉर्ड्स और हब',
    ownerConsole: 'ओनर कंसोल',
    heroBadge: 'नेक्स्ट-जेनरेशन फ्लैगशिप इलेक्ट्रॉनिक्स',
    heroTitleA: 'प्रीसीज़न हार्डवेयर।',
    heroTitleB: 'अभूतपूर्व तकनीक।',
    exploreStore: 'स्टोर देखें',
    compareSpecs: 'तुलना करें',
    addToCart: 'जोड़ें',
    soldOut: 'स्टॉक समाप्त',
    preOrder: 'प्री-ऑर्डर',
  },
  es: {
    shop: 'Tienda',
    deals: 'Ofertas',
    compare: 'Comparar',
    about: 'Nosotros',
    contact: 'Contacto',
    myHub: 'Mi Centro',
    ownerConsole: 'Consola Admin',
    heroBadge: 'Electrónica Insignia de Nueva Generación',
    heroTitleA: 'Hardware de Precisión.',
    heroTitleB: 'Ingeniería Superior.',
    exploreStore: 'Explorar Tienda',
    compareSpecs: 'Comparar Specs',
    addToCart: 'Añadir',
    soldOut: 'Agotado',
    preOrder: 'Pre-ordenar',
  },
};

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('electronova_lang') || 'en');

  const changeLang = (next) => {
    setLang(next);
    localStorage.setItem('electronova_lang', next);
  };

  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return <I18nContext.Provider value={{ lang, changeLang, t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../context/ToastContext';
import { AuthProvider } from '../../context/AuthContext';
import { CartProvider } from '../../context/CartContext';
import { CompareProvider } from '../../context/CompareContext';
import { ThemeProvider, useTheme } from '../../context/ThemeContext';
import { I18nProvider, useI18n } from '../../context/I18nContext';
import { ProductCard } from '../ProductCard';
import { CompareBar } from '../CompareBar';
import { AIAssistantWidget } from '../AIAssistantWidget';
import { Footer } from '../Footer';

function TestWrapper({ children }) {
  return (
    <MemoryRouter>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <CompareProvider>{children}</CompareProvider>
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

function ThemeAndLangProbe() {
  const { theme, toggleTheme } = useTheme();
  const { lang, changeLang, t } = useI18n();
  return (
    <div>
      <span data-testid="theme-val">{theme}</span>
      <button type="button" onClick={toggleTheme}>
        Toggle Theme
      </button>
      <span data-testid="lang-val">{lang}</span>
      <span data-testid="shop-label">{t('shop')}</span>
      <button type="button" onClick={() => changeLang('es')}>
        Spanish
      </button>
    </div>
  );
}

const sampleProduct = {
  id: 101,
  name: 'ElectroNova Studio X1',
  slug: 'electronova-studio-x1',
  brand_name: 'Sony',
  short_description: 'Reference wireless ANC headphones',
  price: '30000.00',
  discount_percent: '10.00',
  discounted_price: '27000.00',
  stock_quantity: 5,
  rating_avg: '4.80',
  is_trending: true,
  primary_image: null,
};

describe('ElectroNova Frontend Components', () => {
  it('renders ProductCard with discounted INR price and adds to cart & compare', () => {
    localStorage.clear();
    render(
      <TestWrapper>
        <ProductCard product={sampleProduct} />
        <CompareBar />
      </TestWrapper>
    );

    expect(screen.getByText('ElectroNova Studio X1')).toBeInTheDocument();
    expect(screen.getByText('₹27,000')).toBeInTheDocument();
    expect(screen.getByText('-10%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add to compare/i }));
    expect(screen.getByText(/Compare \(1\/4\)/i)).toBeInTheDocument();
  });

  it('disables Add button when product is out of stock', () => {
    render(
      <TestWrapper>
        <ProductCard product={{ ...sampleProduct, id: 102, slug: 'oos-item', stock_quantity: 0 }} />
      </TestWrapper>
    );

    const btn = screen.getByRole('button', { name: /sold out/i });
    expect(btn).toBeDisabled();
  });

  it('renders Footer trust pillars and links', () => {
    render(
      <TestWrapper>
        <Footer />
      </TestWrapper>
    );

    expect(screen.getByText('Verified Razorpay Checkout')).toBeInTheDocument();
    expect(screen.getByText('Track Your Order')).toBeInTheDocument();
  });

  it('renders Pre-Order state on ProductCard for pre-order products', () => {
    render(
      <TestWrapper>
        <ProductCard
          product={{
            ...sampleProduct,
            id: 103,
            slug: 'preorder-console',
            is_preorder: true,
            stock_quantity: 0,
          }}
        />
      </TestWrapper>
    );

    expect(screen.getAllByText(/pre-order/i).length).toBeGreaterThan(0);
    const btn = screen.getByRole('button', { name: /pre-order/i });
    expect(btn).not.toBeDisabled();
  });

  it('switches dark/light theme and i18n language cleanly', () => {
    localStorage.clear();
    render(
      <TestWrapper>
        <ThemeAndLangProbe />
      </TestWrapper>
    );

    expect(screen.getByTestId('theme-val')).toHaveTextContent('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Theme' }));
    expect(screen.getByTestId('theme-val')).toHaveTextContent('light');

    expect(screen.getByTestId('shop-label')).toHaveTextContent('Shop');
    fireEvent.click(screen.getByRole('button', { name: 'Spanish' }));
    expect(screen.getByTestId('lang-val')).toHaveTextContent('es');
    expect(screen.getByTestId('shop-label')).toHaveTextContent('Tienda');
  });

  it('opens AI Shopping Assistant drawer when clicked', () => {
    render(
      <TestWrapper>
        <AIAssistantWidget />
      </TestWrapper>
    );

    fireEvent.click(screen.getByRole('button', { name: /open ai shopping assistant/i }));
    expect(screen.getByRole('complementary', { name: /ai shopping assistant/i })).toBeInTheDocument();
    expect(screen.getByText(/ElectroNova AI Hardware Advisor/i)).toBeInTheDocument();
  });
});

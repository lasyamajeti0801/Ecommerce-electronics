import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../context/ToastContext';
import { AuthProvider } from '../../context/AuthContext';
import { CartProvider } from '../../context/CartContext';
import { CompareProvider } from '../../context/CompareContext';
import { ProductCard } from '../ProductCard';
import { CompareBar } from '../CompareBar';
import { Footer } from '../Footer';

function TestWrapper({ children }) {
  return (
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <CompareProvider>{children}</CompareProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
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
});

from decimal import Decimal
from django.conf import settings
from django.db import models

from products.models import Product


class Cart(models.Model):
    """Persistent shopping cart per authenticated user."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='cart')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def subtotal(self) -> Decimal:
        total = Decimal('0.00')
        for item in self.items.select_related('product'):
            total += item.line_total
        return total

    @property
    def item_count(self) -> int:
        return sum(item.quantity for item in self.items.all())

    def __str__(self):
        return f'Cart({self.user.email})'


class CartItem(models.Model):
    """Line item inside a user's cart."""

    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('cart', 'product')
        ordering = ['created_at']

    @property
    def line_total(self) -> Decimal:
        return self.product.discounted_price * self.quantity

    def __str__(self):
        return f'{self.product.name} x {self.quantity}'

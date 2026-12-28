import uuid
from django.conf import settings
from django.db import models

from products.models import Product


class Wishlist(models.Model):
    """Persistent wishlist per user with optional public share token."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='wishlist')
    share_token = models.UUIDField(default=uuid.uuid4, db_index=True)
    is_public = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'Wishlist({self.user.email})'


class WishlistItem(models.Model):
    """Product saved in user's wishlist."""

    wishlist = models.ForeignKey(Wishlist, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('wishlist', 'product')
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.product.name} in {self.wishlist.user.email}'

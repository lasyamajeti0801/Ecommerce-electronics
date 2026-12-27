from decimal import Decimal
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Avg, Count

from products.models import Product


class Review(models.Model):
    """Verified customer product review and rating."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='reviews')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='reviews')
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    title = models.CharField(max_length=150)
    comment = models.TextField()
    is_verified_purchase = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('product', 'user')
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.product.name} ({self.rating}★ by {self.user.email})'


def recalculate_product_rating(product: Product):
    stats = product.reviews.aggregate(avg=Avg('rating'), cnt=Count('id'))
    avg = stats['avg'] or 0
    product.rating_avg = Decimal(str(round(float(avg), 2)))
    product.review_count = stats['cnt'] or 0
    product.save(update_fields=['rating_avg', 'review_count', 'updated_at'])

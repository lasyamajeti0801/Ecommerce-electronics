from decimal import Decimal, ROUND_HALF_UP
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class Coupon(models.Model):
    """Promotional discount coupon."""

    TYPE_PERCENT = 'PERCENT'
    TYPE_FIXED = 'FIXED'
    DISCOUNT_TYPES = [
        (TYPE_PERCENT, 'Percentage'),
        (TYPE_FIXED, 'Fixed Amount'),
    ]

    code = models.CharField(max_length=40, unique=True)
    description = models.CharField(max_length=255, blank=True)
    discount_type = models.CharField(max_length=12, choices=DISCOUNT_TYPES, default=TYPE_PERCENT)
    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    min_order_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    max_discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField()
    usage_limit = models.PositiveIntegerField(default=100)
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def is_valid_now(self, subtotal: Decimal):
        now = timezone.now()
        if not self.is_active:
            return False, 'This coupon is no longer active.'
        if now < self.valid_from:
            return False, 'This coupon is not active yet.'
        if now > self.valid_until:
            return False, 'This coupon has expired.'
        if self.used_count >= self.usage_limit:
            return False, 'This coupon usage limit has been reached.'
        if subtotal < self.min_order_amount:
            return False, f'Minimum order amount of ₹{self.min_order_amount:,.2f} required for this coupon.'
        return True, ''

    def calculate_discount(self, subtotal: Decimal) -> Decimal:
        if subtotal <= Decimal('0.00'):
            return Decimal('0.00')
        if self.discount_type == self.TYPE_PERCENT:
            discount = (subtotal * self.discount_value / Decimal('100.00')).quantize(
                Decimal('0.01'), rounding=ROUND_HALF_UP
            )
            if self.max_discount_amount is not None:
                discount = min(discount, self.max_discount_amount)
        else:
            discount = min(self.discount_value, subtotal)
        return discount.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def __str__(self):
        return self.code

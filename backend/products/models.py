from decimal import Decimal, ROUND_HALF_UP
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify

from categories.models import Brand, Category


class Product(models.Model):
    """Core electronics product model using exact Decimal pricing."""

    name = models.CharField(max_length=220)
    slug = models.SlugField(max_length=240, unique=True, blank=True)
    sku = models.CharField(max_length=64, unique=True)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='products')
    brand = models.ForeignKey(Brand, on_delete=models.PROTECT, related_name='products')
    short_description = models.CharField(max_length=320, blank=True)
    description = models.TextField()
    price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    cost_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00')), MaxValueValidator(Decimal('95.00'))],
    )
    stock_quantity = models.PositiveIntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=5)
    is_preorder = models.BooleanField(default=False)
    release_date = models.DateField(null=True, blank=True)
    preorder_limit = models.PositiveIntegerField(default=50)
    warranty_months = models.PositiveIntegerField(default=12)
    warranty_details = models.CharField(
        max_length=255,
        default='1 Year Official Manufacturer Warranty + 7-Day Replacement',
    )
    specifications = models.JSONField(default=dict, blank=True)
    is_featured = models.BooleanField(default=False)
    is_trending = models.BooleanField(default=False)
    is_bestseller = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    rating_avg = models.DecimalField(max_digits=3, decimal_places=2, default=Decimal('0.00'))
    review_count = models.PositiveIntegerField(default=0)
    sold_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['slug']),
            models.Index(fields=['is_active', 'is_featured']),
            models.Index(fields=['is_active', 'is_trending']),
            models.Index(fields=['is_active', 'is_bestseller']),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)
            candidate = base
            counter = 1
            while Product.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                candidate = f'{base}-{counter}'
                counter += 1
            self.slug = candidate
        super().save(*args, **kwargs)

    @property
    def discounted_price(self) -> Decimal:
        if self.discount_percent <= 0:
            return self.price.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        multiplier = (Decimal('100.00') - self.discount_percent) / Decimal('100.00')
        return (self.price * multiplier).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    @property
    def is_in_stock(self) -> bool:
        return self.stock_quantity > 0

    @property
    def is_low_stock(self) -> bool:
        return 0 < self.stock_quantity <= self.low_stock_threshold

    def __str__(self):
        return f'{self.name} ({self.sku})'


class ProductVariant(models.Model):
    """Hardware variant (storage tier, finish color, edition) for a product."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    name = models.CharField(max_length=120)
    sku = models.CharField(max_length=64, unique=True)
    color_hex = models.CharField(max_length=16, default='#8B5CF6')
    price_delta = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    stock_quantity = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['price_delta', 'id']

    @property
    def effective_price(self) -> Decimal:
        base = self.product.discounted_price + self.price_delta
        return max(Decimal('1.00'), base).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def __str__(self):
        return f'{self.product.name} - {self.name}'


class ProductImage(models.Model):
    """Product gallery image."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='images')
    image = models.ImageField(upload_to='products/')
    alt_text = models.CharField(max_length=200, blank=True)
    is_primary = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-is_primary', 'display_order', 'id']

    def save(self, *args, **kwargs):
        if self.is_primary:
            ProductImage.objects.filter(product=self.product, is_primary=True).exclude(pk=self.pk).update(
                is_primary=False
            )
        super().save(*args, **kwargs)

    def __str__(self):
        return f'Image({self.product.name})'


class InventoryTransaction(models.Model):
    """Audit trail for every stock change."""

    TYPE_RESTOCK = 'RESTOCK'
    TYPE_SALE = 'SALE'
    TYPE_CANCEL_RESTORE = 'CANCEL_RESTORE'
    TYPE_ADJUSTMENT = 'ADJUSTMENT'

    TRANSACTION_TYPES = [
        (TYPE_RESTOCK, 'Restock'),
        (TYPE_SALE, 'Sale Deduction'),
        (TYPE_CANCEL_RESTORE, 'Order Cancelled Restore'),
        (TYPE_ADJUSTMENT, 'Manual Adjustment'),
    ]

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='inventory_transactions')
    transaction_type = models.CharField(max_length=20, choices=TRANSACTION_TYPES)
    quantity_change = models.IntegerField()
    previous_stock = models.PositiveIntegerField()
    new_stock = models.PositiveIntegerField()
    reference_order = models.CharField(max_length=64, blank=True)
    note = models.CharField(max_length=255, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.product.sku}: {self.transaction_type} ({self.quantity_change:+d})'


class ProductQuestion(models.Model):
    """Customer question on a product page."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='questions')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='product_questions')
    question = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'Q on {self.product.sku} by {self.user.email}'


class ProductAnswer(models.Model):
    """Answer to a customer product question."""

    question = models.ForeignKey(ProductQuestion, on_delete=models.CASCADE, related_name='answers')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    answer = models.TextField()
    is_official = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-is_official', 'created_at']


class ProductAlert(models.Model):
    """Back-in-stock and price-drop notification subscriptions."""

    TYPE_BACK_IN_STOCK = 'BACK_IN_STOCK'
    TYPE_PRICE_DROP = 'PRICE_DROP'
    ALERT_TYPES = [
        (TYPE_BACK_IN_STOCK, 'Back in Stock'),
        (TYPE_PRICE_DROP, 'Price Drop'),
    ]

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='alerts')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='product_alerts'
    )
    email = models.EmailField()
    alert_type = models.CharField(max_length=20, choices=ALERT_TYPES)
    target_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    is_notified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        unique_together = ('product', 'email', 'alert_type')

    def __str__(self):
        return f'{self.alert_type}: {self.email} -> {self.product.sku}'


class ProductBundle(models.Model):
    """Curated multi-product electronics bundle with bundle discount."""

    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    description = models.TextField(blank=True)
    bundle_discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal('10.00'),
        validators=[MinValueValidator(Decimal('1.00')), MaxValueValidator(Decimal('50.00'))],
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    @property
    def regular_total(self) -> Decimal:
        total = Decimal('0.00')
        for item in self.items.select_related('product'):
            total += item.product.discounted_price * item.quantity
        return total.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    @property
    def bundle_price(self) -> Decimal:
        mult = (Decimal('100.00') - self.bundle_discount_percent) / Decimal('100.00')
        return (self.regular_total * mult).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def __str__(self):
        return self.name


class ProductBundleItem(models.Model):
    """Component item inside a ProductBundle."""

    bundle = models.ForeignKey(ProductBundle, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=1)

    class Meta:
        unique_together = ('bundle', 'product')


class RecentlyViewed(models.Model):
    """Recently viewed products per authenticated user."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='recently_viewed')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    viewed_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('user', 'product')
        ordering = ['-viewed_at']


class SearchHistory(models.Model):
    """Recent search queries per authenticated user."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='search_history')
    query = models.CharField(max_length=150)
    searched_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('user', 'query')
        ordering = ['-searched_at']

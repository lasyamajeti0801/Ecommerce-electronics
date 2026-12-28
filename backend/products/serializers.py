from PIL import Image
from rest_framework import serializers

from categories.serializers import BrandSerializer, CategorySerializer
from .models import (
    InventoryTransaction,
    Product,
    ProductAlert,
    ProductAnswer,
    ProductBundle,
    ProductBundleItem,
    ProductImage,
    ProductQuestion,
    ProductVariant,
)


def validate_uploaded_image(uploaded_file):
    """Verify uploaded file is a valid PNG/JPEG/WEBP under 5 MB."""
    if uploaded_file.size > 5 * 1024 * 1024:
        raise serializers.ValidationError('Image file size must not exceed 5 MB.')
    try:
        img = Image.open(uploaded_file)
        img.verify()
        if img.format not in ('JPEG', 'PNG', 'WEBP'):
            raise serializers.ValidationError('Unsupported image format. Allowed: JPEG, PNG, WEBP.')
        uploaded_file.seek(0)
    except serializers.ValidationError:
        raise
    except Exception:
        raise serializers.ValidationError('Invalid or corrupted image file.')
    return uploaded_file


class ProductImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ['id', 'image', 'image_url', 'alt_text', 'is_primary', 'display_order']
        read_only_fields = ['id', 'image_url']

    def get_image_url(self, obj):
        if not obj.image:
            return None
        request = self.context.get('request')
        url = obj.image.url
        return request.build_absolute_uri(url) if request else url

    def validate_image(self, value):
        return validate_uploaded_image(value)


class ProductVariantSerializer(serializers.ModelSerializer):
    effective_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = ProductVariant
        fields = ['id', 'name', 'sku', 'color_hex', 'price_delta', 'effective_price', 'stock_quantity', 'is_active']


class ProductAnswerSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = ProductAnswer
        fields = ['id', 'user_name', 'answer', 'is_official', 'created_at']

    def get_user_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.user.username


class ProductQuestionSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()
    answers = ProductAnswerSerializer(many=True, read_only=True)

    class Meta:
        model = ProductQuestion
        fields = ['id', 'product', 'user_name', 'question', 'answers', 'created_at']
        read_only_fields = ['id', 'product', 'user_name', 'answers', 'created_at']

    def get_user_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.user.username


class ProductAlertSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)

    class Meta:
        model = ProductAlert
        fields = ['id', 'product', 'product_name', 'email', 'alert_type', 'target_price', 'is_notified', 'created_at']
        read_only_fields = ['id', 'product', 'is_notified', 'created_at']


class ProductListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)
    brand_name = serializers.CharField(source='brand.name', read_only=True)
    brand_slug = serializers.CharField(source='brand.slug', read_only=True)
    discounted_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    is_in_stock = serializers.BooleanField(read_only=True)
    is_low_stock = serializers.BooleanField(read_only=True)
    primary_image = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'slug',
            'sku',
            'category',
            'category_name',
            'category_slug',
            'brand',
            'brand_name',
            'brand_slug',
            'short_description',
            'price',
            'cost_price',
            'discount_percent',
            'discounted_price',
            'stock_quantity',
            'low_stock_threshold',
            'is_preorder',
            'release_date',
            'preorder_limit',
            'warranty_months',
            'warranty_details',
            'specifications',
            'is_in_stock',
            'is_low_stock',
            'is_featured',
            'is_trending',
            'is_bestseller',
            'is_active',
            'rating_avg',
            'review_count',
            'sold_count',
            'primary_image',
            'created_at',
        ]

    def get_primary_image(self, obj):
        images = list(obj.images.all())
        primary = next((img for img in images if img.is_primary), images[0] if images else None)
        if not primary or not primary.image:
            return None
        request = self.context.get('request')
        url = primary.image.url
        return request.build_absolute_uri(url) if request else url


class ProductDetailSerializer(ProductListSerializer):
    category_detail = CategorySerializer(source='category', read_only=True)
    brand_detail = BrandSerializer(source='brand', read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    related_products = serializers.SerializerMethodField()
    frequently_bought_together = serializers.SerializerMethodField()

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + [
            'description',
            'category_detail',
            'brand_detail',
            'images',
            'variants',
            'related_products',
            'frequently_bought_together',
            'updated_at',
        ]

    def get_related_products(self, obj):
        related = (
            Product.objects.filter(category=obj.category, is_active=True)
            .exclude(pk=obj.pk)
            .prefetch_related('images')
            .select_related('category', 'brand')[:4]
        )
        return ProductListSerializer(related, many=True, context=self.context).data

    def get_frequently_bought_together(self, obj):
        accessories = (
            Product.objects.filter(
                is_active=True,
                stock_quantity__gt=0,
                category__slug__in=['computer-accessories', 'headphones', 'gaming-accessories'],
            )
            .exclude(pk=obj.pk)
            .prefetch_related('images')
            .select_related('category', 'brand')
            .order_by('-sold_count')[:2]
        )
        return ProductListSerializer(accessories, many=True, context=self.context).data


class ProductWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'slug',
            'sku',
            'category',
            'brand',
            'short_description',
            'description',
            'price',
            'cost_price',
            'discount_percent',
            'stock_quantity',
            'low_stock_threshold',
            'is_preorder',
            'release_date',
            'preorder_limit',
            'warranty_months',
            'warranty_details',
            'specifications',
            'is_featured',
            'is_trending',
            'is_bestseller',
            'is_active',
        ]
        read_only_fields = ['id', 'slug']

    def create(self, validated_data):
        product = super().create(validated_data)
        if product.stock_quantity > 0:
            request = self.context.get('request')
            InventoryTransaction.objects.create(
                product=product,
                transaction_type=InventoryTransaction.TYPE_RESTOCK,
                quantity_change=product.stock_quantity,
                previous_stock=0,
                new_stock=product.stock_quantity,
                note='Initial inventory on product creation',
                created_by=request.user if request and request.user.is_authenticated else None,
            )
        return product


class ProductBundleItemSerializer(serializers.ModelSerializer):
    product_detail = ProductListSerializer(source='product', read_only=True)

    class Meta:
        model = ProductBundleItem
        fields = ['id', 'product', 'quantity', 'product_detail']


class ProductBundleSerializer(serializers.ModelSerializer):
    items = ProductBundleItemSerializer(many=True, read_only=True)
    regular_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    bundle_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = ProductBundle
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'bundle_discount_percent',
            'regular_total',
            'bundle_price',
            'items',
        ]


class StockAdjustmentSerializer(serializers.Serializer):
    quantity_change = serializers.IntegerField()
    transaction_type = serializers.ChoiceField(
        choices=[InventoryTransaction.TYPE_RESTOCK, InventoryTransaction.TYPE_ADJUSTMENT],
        default=InventoryTransaction.TYPE_ADJUSTMENT,
    )
    note = serializers.CharField(max_length=255, required=False, allow_blank=True)

    def validate_quantity_change(self, value):
        if value == 0:
            raise serializers.ValidationError('Quantity change cannot be zero.')
        return value


class InventoryTransactionSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    created_by_email = serializers.EmailField(source='created_by.email', read_only=True, default='')

    class Meta:
        model = InventoryTransaction
        fields = [
            'id',
            'product',
            'product_name',
            'product_sku',
            'transaction_type',
            'quantity_change',
            'previous_stock',
            'new_stock',
            'reference_order',
            'note',
            'created_by_email',
            'created_at',
        ]

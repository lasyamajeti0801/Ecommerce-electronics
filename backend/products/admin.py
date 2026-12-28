from django.contrib import admin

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


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1


class ProductVariantInline(admin.TabularInline):
    model = ProductVariant
    extra = 1


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('name', 'sku', 'category', 'brand', 'price', 'discount_percent', 'stock_quantity', 'is_active')
    list_filter = ('category', 'brand', 'is_featured', 'is_trending', 'is_bestseller', 'is_active')
    search_fields = ('name', 'sku', 'description')
    prepopulated_fields = {'slug': ('name',)}
    inlines = [ProductImageInline, ProductVariantInline]


class ProductBundleItemInline(admin.TabularInline):
    model = ProductBundleItem
    extra = 1


@admin.register(ProductBundle)
class ProductBundleAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'bundle_discount_percent', 'is_active')
    inlines = [ProductBundleItemInline]


admin.site.register(InventoryTransaction)
admin.site.register(ProductQuestion)
admin.site.register(ProductAnswer)
admin.site.register(ProductAlert)

from django.contrib import admin

from .models import InventoryTransaction, Product, ProductImage


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('name', 'sku', 'category', 'brand', 'price', 'discount_percent', 'stock_quantity', 'is_active')
    list_filter = ('category', 'brand', 'is_featured', 'is_trending', 'is_bestseller', 'is_active')
    search_fields = ('name', 'sku', 'description')
    prepopulated_fields = {'slug': ('name',)}
    inlines = [ProductImageInline]


admin.site.register(InventoryTransaction)

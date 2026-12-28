from django.contrib import admin

from .models import Order, OrderItem, RefundTransaction, ReturnRequest, ShipmentEvent


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ('product', 'product_name', 'variant_name', 'unit_price', 'final_unit_price', 'quantity', 'line_total')


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ('order_number', 'user', 'total_amount', 'status', 'payment_status', 'created_at')
    list_filter = ('status', 'payment_status', 'created_at')
    search_fields = ('order_number', 'user__email', 'shipping_full_name')
    inlines = [OrderItemInline]


admin.site.register(ReturnRequest)
admin.site.register(ShipmentEvent)
admin.site.register(RefundTransaction)

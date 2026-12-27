from django.contrib import admin

from .models import Payment, WebhookEvent


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('razorpay_order_id', 'order', 'amount', 'status', 'verified_at', 'created_at')
    list_filter = ('status', 'provider')
    search_fields = ('razorpay_order_id', 'razorpay_payment_id', 'order__order_number')


@admin.register(WebhookEvent)
class WebhookEventAdmin(admin.ModelAdmin):
    list_display = ('event_id', 'event_type', 'razorpay_order_id', 'processed', 'created_at')
    list_filter = ('event_type', 'processed')

from rest_framework import serializers

from payments.models import Payment
from .models import Order, OrderItem, RefundTransaction, ReturnRequest, ShipmentEvent


class OrderPaymentSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = [
            'id',
            'provider',
            'razorpay_order_id',
            'razorpay_payment_id',
            'amount',
            'currency',
            'status',
            'error_description',
            'verified_at',
        ]


class OrderItemSerializer(serializers.ModelSerializer):
    product_slug = serializers.CharField(source='product.slug', read_only=True)
    product_image = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            'id',
            'product',
            'product_slug',
            'product_name',
            'variant_name',
            'product_sku',
            'unit_price',
            'discount_percent',
            'final_unit_price',
            'quantity',
            'line_total',
            'product_image',
        ]

    def get_product_image(self, obj):
        if not obj.product:
            return None
        images = list(obj.product.images.all())
        primary = next((img for img in images if img.is_primary), images[0] if images else None)
        if not primary or not primary.image:
            return None
        request = self.context.get('request')
        url = primary.image.url
        return request.build_absolute_uri(url) if request else url


class ReturnRequestSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    customer_email = serializers.EmailField(source='order.shipping_email', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = ReturnRequest
        fields = [
            'id',
            'order',
            'order_number',
            'customer_email',
            'reason',
            'status',
            'status_display',
            'admin_note',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'order', 'status', 'admin_note', 'created_at', 'updated_at']


class ShipmentEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShipmentEvent
        fields = ['id', 'status', 'location', 'description', 'timestamp']


class RefundTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = RefundTransaction
        fields = ['id', 'amount', 'razorpay_refund_id', 'status', 'reason', 'created_at']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    payment = OrderPaymentSummarySerializer(read_only=True)
    return_requests = ReturnRequestSerializer(many=True, read_only=True)
    shipment_events = ShipmentEventSerializer(many=True, read_only=True)
    refunds = RefundTransactionSerializer(many=True, read_only=True)
    is_cancellable = serializers.BooleanField(read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payment_status_display = serializers.CharField(source='get_payment_status_display', read_only=True)

    class Meta:
        model = Order
        fields = [
            'id',
            'order_number',
            'guest_access_token',
            'user',
            'shipping_full_name',
            'shipping_phone',
            'shipping_email',
            'shipping_address_line1',
            'shipping_address_line2',
            'shipping_city',
            'shipping_state',
            'shipping_postal_code',
            'shipping_country',
            'subtotal',
            'discount_amount',
            'loyalty_points_used',
            'loyalty_discount',
            'gift_card_code',
            'gift_card_discount',
            'shipping_charge',
            'total_amount',
            'is_preorder',
            'coupon_code',
            'status',
            'status_display',
            'payment_status',
            'payment_status_display',
            'is_cancellable',
            'tracking_number',
            'carrier',
            'estimated_delivery',
            'notes',
            'items',
            'payment',
            'return_requests',
            'shipment_events',
            'refunds',
            'created_at',
            'updated_at',
        ]


class CheckoutItemInputSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)
    variant_id = serializers.IntegerField(required=False, allow_null=True)


class CheckoutInputSerializer(serializers.Serializer):
    shipping_full_name = serializers.CharField(max_length=150)
    shipping_phone = serializers.CharField(max_length=20)
    shipping_email = serializers.EmailField()
    shipping_address_line1 = serializers.CharField(max_length=255)
    shipping_address_line2 = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    shipping_city = serializers.CharField(max_length=100)
    shipping_state = serializers.CharField(max_length=100)
    shipping_postal_code = serializers.CharField(max_length=20)
    shipping_country = serializers.CharField(max_length=100, required=False, default='India')
    coupon_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default='')
    gift_card_code = serializers.CharField(max_length=32, required=False, allow_blank=True, default='')
    redeem_points = serializers.IntegerField(required=False, min_value=0, default=0)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    save_address = serializers.BooleanField(required=False, default=False)
    items = CheckoutItemInputSerializer(many=True, required=False)

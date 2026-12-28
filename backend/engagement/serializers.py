from rest_framework import serializers

from .models import (
    DeliveryZone,
    GiftCard,
    GiftCardTransaction,
    LoyaltyAccount,
    LoyaltyTransaction,
    Notification,
    Referral,
    ReferralCode,
    WarrantyRegistration,
)


class LoyaltyTransactionSerializer(serializers.ModelSerializer):
    tx_type_display = serializers.CharField(source='get_tx_type_display', read_only=True)

    class Meta:
        model = LoyaltyTransaction
        fields = ['id', 'points_delta', 'tx_type', 'tx_type_display', 'reference', 'note', 'created_at']


class LoyaltyAccountSerializer(serializers.ModelSerializer):
    transactions = LoyaltyTransactionSerializer(many=True, read_only=True)

    class Meta:
        model = LoyaltyAccount
        fields = ['points_balance', 'lifetime_earned', 'updated_at', 'transactions']


class ReferralSerializer(serializers.ModelSerializer):
    referred_email = serializers.EmailField(source='referred_user.email', read_only=True)

    class Meta:
        model = Referral
        fields = ['id', 'referred_email', 'status', 'bonus_points', 'created_at']


class GiftCardTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = GiftCardTransaction
        fields = ['id', 'amount', 'tx_type', 'reference_order', 'created_at']


class GiftCardSerializer(serializers.ModelSerializer):
    transactions = GiftCardTransactionSerializer(many=True, read_only=True)

    class Meta:
        model = GiftCard
        fields = [
            'id',
            'code',
            'recipient_email',
            'initial_balance',
            'current_balance',
            'message',
            'is_active',
            'expires_at',
            'created_at',
            'transactions',
        ]
        read_only_fields = ['id', 'code', 'current_balance', 'is_active', 'expires_at', 'created_at']


class WarrantyRegistrationSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_slug = serializers.CharField(source='product.slug', read_only=True)

    class Meta:
        model = WarrantyRegistration
        fields = [
            'id',
            'product',
            'product_name',
            'product_slug',
            'order_number',
            'serial_number',
            'customer_name',
            'customer_email',
            'purchase_date',
            'expiry_date',
            'status',
            'created_at',
        ]
        read_only_fields = ['id', 'expiry_date', 'status', 'created_at']


class DeliveryZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryZone
        fields = ['pin_prefix', 'city', 'state', 'estimated_days', 'express_available', 'cod_available', 'is_serviceable']


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'title', 'message', 'category', 'link', 'is_read', 'created_at']

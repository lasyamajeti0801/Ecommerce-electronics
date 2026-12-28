import uuid
from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

from products.models import Product


class LoyaltyAccount(models.Model):
    """Customer loyalty points balance (1 point = INR 1 discount)."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='loyalty')
    points_balance = models.PositiveIntegerField(default=0)
    lifetime_earned = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.user.email}: {self.points_balance} pts'


class LoyaltyTransaction(models.Model):
    """Audit log of earned and redeemed loyalty points."""

    TYPE_EARN_ORDER = 'EARN_ORDER'
    TYPE_REDEEM_ORDER = 'REDEEM_ORDER'
    TYPE_REFERRAL_BONUS = 'REFERRAL_BONUS'
    TYPE_ADJUST = 'ADJUST'

    TYPES = [
        (TYPE_EARN_ORDER, 'Earned from Order'),
        (TYPE_REDEEM_ORDER, 'Redeemed on Order'),
        (TYPE_REFERRAL_BONUS, 'Referral Bonus'),
        (TYPE_ADJUST, 'Manual Adjustment'),
    ]

    account = models.ForeignKey(LoyaltyAccount, on_delete=models.CASCADE, related_name='transactions')
    points_delta = models.IntegerField()
    tx_type = models.CharField(max_length=24, choices=TYPES)
    reference = models.CharField(max_length=64, blank=True)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class ReferralCode(models.Model):
    """Unique referral code assigned to each customer."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='referral_code')
    code = models.CharField(max_length=24, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = f'NOVA-{uuid.uuid4().hex[:6].upper()}'
        super().save(*args, **kwargs)


class Referral(models.Model):
    """Referral attribution & reward tracking."""

    STATUS_PENDING = 'PENDING'
    STATUS_REWARDED = 'REWARDED'
    STATUSES = [(STATUS_PENDING, 'Pending'), (STATUS_REWARDED, 'Rewarded')]

    referrer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='referrals_sent')
    referred_user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='referred_by'
    )
    status = models.CharField(max_length=16, choices=STATUSES, default=STATUS_REWARDED)
    bonus_points = models.PositiveIntegerField(default=250)
    created_at = models.DateTimeField(auto_now_add=True)


class GiftCard(models.Model):
    """Digital ElectroNova gift card redeemable at checkout."""

    code = models.CharField(max_length=32, unique=True)
    purchaser = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='gift_cards_bought'
    )
    recipient_email = models.EmailField()
    initial_balance = models.DecimalField(
        max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('100.00'))]
    )
    current_balance = models.DecimalField(
        max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))]
    )
    message = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = f'EN-GIFT-{uuid.uuid4().hex[:8].upper()}'
        if not self.expires_at:
            self.expires_at = timezone.now() + timezone.timedelta(days=365)
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.code} (₹{self.current_balance})'


class GiftCardTransaction(models.Model):
    """Redemption / issuance ledger for a gift card."""

    gift_card = models.ForeignKey(GiftCard, on_delete=models.CASCADE, related_name='transactions')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    tx_type = models.CharField(max_length=16, choices=[('ISSUE', 'Issued'), ('REDEEM', 'Redeemed'), ('REFUND', 'Refunded')])
    reference_order = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class WarrantyRegistration(models.Model):
    """Customer hardware serial-number warranty registration."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='warranties'
    )
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='warranty_registrations')
    order_number = models.CharField(max_length=40, blank=True)
    serial_number = models.CharField(max_length=80, unique=True)
    customer_name = models.CharField(max_length=150)
    customer_email = models.EmailField()
    purchase_date = models.DateField()
    expiry_date = models.DateField()
    status = models.CharField(max_length=16, default='ACTIVE')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class DeliveryZone(models.Model):
    """Serviceable PIN code delivery zones with SLA & courier capabilities."""

    pin_prefix = models.CharField(max_length=6, unique=True)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    estimated_days = models.PositiveSmallIntegerField(default=3)
    express_available = models.BooleanField(default=True)
    cod_available = models.BooleanField(default=True)
    is_serviceable = models.BooleanField(default=True)

    def __str__(self):
        return f'{self.pin_prefix} ({self.city}, {self.estimated_days}d)'


class Notification(models.Model):
    """In-app delivery, order, loyalty, and alert notifications."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications')
    title = models.CharField(max_length=160)
    message = models.TextField()
    category = models.CharField(max_length=24, default='ORDER')
    link = models.CharField(max_length=200, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

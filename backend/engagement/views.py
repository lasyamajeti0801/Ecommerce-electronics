from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from products.models import Product
from .models import (
    DeliveryZone,
    GiftCard,
    GiftCardTransaction,
    LoyaltyAccount,
    Notification,
    Referral,
    ReferralCode,
    WarrantyRegistration,
)
from .serializers import (
    GiftCardSerializer,
    LoyaltyAccountSerializer,
    NotificationSerializer,
    ReferralSerializer,
    WarrantyRegistrationSerializer,
)
from .tasks import send_transactional_email_task


class LoyaltyOverviewView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        account, _ = LoyaltyAccount.objects.get_or_create(user=request.user)
        return Response(LoyaltyAccountSerializer(account).data)


class ReferralOverviewView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        ref_code, _ = ReferralCode.objects.get_or_create(user=request.user)
        referrals = Referral.objects.filter(referrer=request.user).select_related('referred_user')
        total_bonus = sum(r.bonus_points for r in referrals)
        return Response(
            {
                'code': ref_code.code,
                'referral_count': referrals.count(),
                'total_bonus_points': total_bonus,
                'referrals': ReferralSerializer(referrals, many=True).data,
            }
        )


class GiftCardListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def get(self, request):
        cards = GiftCard.objects.filter(
            Q(purchaser=request.user) | Q(recipient_email__iexact=request.user.email)
        ).prefetch_related('transactions')
        return Response(GiftCardSerializer(cards, many=True).data)

    @transaction.atomic
    def post(self, request):
        recipient_email = (request.data.get('recipient_email') or '').strip().lower()
        message = (request.data.get('message') or '').strip()
        try:
            amount = Decimal(str(request.data.get('amount', '0')))
        except Exception:
            return Response({'detail': 'Invalid gift card amount.'}, status=status.HTTP_400_BAD_REQUEST)

        if not recipient_email:
            return Response({'detail': 'Recipient email is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if amount < Decimal('500.00') or amount > Decimal('50000.00'):
            return Response({'detail': 'Gift card amount must be between ₹500 and ₹50,000.'}, status=status.HTTP_400_BAD_REQUEST)

        card = GiftCard.objects.create(
            purchaser=request.user,
            recipient_email=recipient_email,
            initial_balance=amount,
            current_balance=amount,
            message=message,
            expires_at=timezone.now() + timedelta(days=365),
        )
        GiftCardTransaction.objects.create(gift_card=card, amount=amount, tx_type='ISSUE')
        send_transactional_email_task.delay(
            f'You received an ElectroNova Gift Card ({card.code})',
            f'Code: {card.code}\nBalance: INR {card.current_balance:,.2f}\nMessage: {message or "Enjoy flagship electronics at ElectroNova!"}',
            recipient_email,
        )
        return Response(GiftCardSerializer(card).data, status=status.HTTP_201_CREATED)


class GiftCardValidateView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        code = (request.data.get('code') or '').strip().upper()
        if not code:
            return Response({'detail': 'Gift card code is required.'}, status=status.HTTP_400_BAD_REQUEST)
        card = GiftCard.objects.filter(code=code, is_active=True).first()
        if not card:
            return Response({'detail': 'Invalid or inactive gift card code.'}, status=status.HTTP_404_NOT_FOUND)
        if card.expires_at < timezone.now():
            return Response({'detail': 'This gift card has expired.'}, status=status.HTTP_400_BAD_REQUEST)
        if card.current_balance <= Decimal('0.00'):
            return Response({'detail': 'This gift card has zero remaining balance.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                'valid': True,
                'code': card.code,
                'current_balance': str(card.current_balance),
                'expires_at': card.expires_at,
            }
        )


class WarrantyRegistrationListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        qs = WarrantyRegistration.objects.filter(
            Q(user=request.user) | Q(customer_email__iexact=request.user.email)
        ).select_related('product')
        return Response(WarrantyRegistrationSerializer(qs, many=True).data)

    def post(self, request):
        serializer = WarrantyRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.validated_data['product']
        purchase_date = serializer.validated_data['purchase_date']
        expiry_date = purchase_date + timedelta(days=30 * max(1, product.warranty_months))
        reg = serializer.save(
            user=request.user if request.user.is_authenticated else None,
            expiry_date=expiry_date,
            status='ACTIVE' if expiry_date >= timezone.now().date() else 'EXPIRED',
        )
        return Response(WarrantyRegistrationSerializer(reg).data, status=status.HTTP_201_CREATED)


class PinCodeDeliveryCheckView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        pincode = (request.query_params.get('pincode') or '').strip()
        if not pincode.isdigit() or len(pincode) != 6:
            return Response({'detail': 'Please enter a valid 6-digit Indian PIN code.'}, status=status.HTTP_400_BAD_REQUEST)

        zone = DeliveryZone.objects.filter(pin_prefix=pincode).first() or DeliveryZone.objects.filter(
            pin_prefix=pincode[:3]
        ).first() or DeliveryZone.objects.filter(pin_prefix=pincode[:2]).first()

        if zone:
            if not zone.is_serviceable:
                return Response({'serviceable': False, 'pincode': pincode, 'detail': 'Currently unserviceable in this PIN zone.'})
            est_date = (timezone.now() + timedelta(days=zone.estimated_days)).date()
            return Response(
                {
                    'serviceable': True,
                    'pincode': pincode,
                    'city': zone.city,
                    'state': zone.state,
                    'estimated_days': zone.estimated_days,
                    'estimated_delivery': est_date,
                    'express_available': zone.express_available,
                    'cod_available': zone.cod_available,
                }
            )

        # Deterministic regional fallback for valid 6-digit Indian PINs
        first_digit = int(pincode[0])
        if first_digit == 0:
            return Response({'serviceable': False, 'pincode': pincode, 'detail': 'Invalid PIN code prefix.'}, status=status.HTTP_400_BAD_REQUEST)
        days = 3 if first_digit in (1, 4, 5, 6) else 5
        est_date = (timezone.now() + timedelta(days=days)).date()
        return Response(
            {
                'serviceable': True,
                'pincode': pincode,
                'city': 'Metro / Regional Hub',
                'state': 'India',
                'estimated_days': days,
                'estimated_delivery': est_date,
                'express_available': days <= 3,
                'cod_available': True,
            }
        )


class NotificationListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(user=request.user)[:30]
        unread_count = Notification.objects.filter(user=request.user, is_read=False).count()
        return Response(
            {
                'unread_count': unread_count,
                'notifications': NotificationSerializer(qs, many=True).data,
            }
        )


class NotificationMarkReadView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        nid = request.data.get('notification_id')
        qs = Notification.objects.filter(user=request.user, is_read=False)
        if nid:
            qs = qs.filter(pk=nid)
        qs.update(is_read=True)
        return Response({'unread_count': Notification.objects.filter(user=request.user, is_read=False).count()})

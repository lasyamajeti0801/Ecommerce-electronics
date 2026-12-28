from decimal import Decimal
from django.db.models import F
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStoreOwner
from cart.models import Cart
from dashboard.models import log_admin_action
from .models import Coupon
from .serializers import CouponSerializer


class ActiveCouponListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = CouponSerializer
    pagination_class = None

    def get_queryset(self):
        now = timezone.now()
        return Coupon.objects.filter(
            is_active=True,
            valid_from__lte=now,
            valid_until__gte=now,
            used_count__lt=F('usage_limit'),
        )


class CouponValidateView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        code = (request.data.get('code') or '').strip().upper()
        if not code:
            return Response({'detail': 'Coupon code is required.'}, status=status.HTTP_400_BAD_REQUEST)

        coupon = Coupon.objects.filter(code=code).first()
        if not coupon:
            return Response({'detail': 'Invalid coupon code.'}, status=status.HTTP_404_NOT_FOUND)

        raw_subtotal = request.data.get('subtotal')
        if raw_subtotal is not None:
            try:
                subtotal = Decimal(str(raw_subtotal))
            except Exception:
                return Response({'detail': 'Invalid subtotal.'}, status=status.HTTP_400_BAD_REQUEST)
        elif request.user.is_authenticated:
            cart = Cart.objects.filter(user=request.user).prefetch_related('items__product').first()
            subtotal = cart.subtotal if cart else Decimal('0.00')
        else:
            return Response({'detail': 'Subtotal is required for guest coupon validation.'}, status=status.HTTP_400_BAD_REQUEST)

        valid, error_msg = coupon.is_valid_now(subtotal)
        if not valid:
            return Response({'detail': error_msg}, status=status.HTTP_400_BAD_REQUEST)

        discount = coupon.calculate_discount(subtotal)
        return Response(
            {
                'valid': True,
                'code': coupon.code,
                'description': coupon.description,
                'discount_type': coupon.discount_type,
                'discount_value': str(coupon.discount_value),
                'discount_amount': str(discount),
            }
        )


class CouponManageListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = CouponSerializer
    queryset = Coupon.objects.all()
    pagination_class = None

    def perform_create(self, serializer):
        coupon = serializer.save()
        log_admin_action(self.request.user, 'COUPON_CREATED', 'Coupon', coupon.code)


class CouponManageDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = CouponSerializer
    queryset = Coupon.objects.all()

    def perform_update(self, serializer):
        coupon = serializer.save()
        log_admin_action(self.request.user, 'COUPON_UPDATED', 'Coupon', coupon.code)

    def perform_destroy(self, instance):
        code = instance.code
        instance.delete()
        log_admin_action(self.request.user, 'COUPON_DELETED', 'Coupon', code)

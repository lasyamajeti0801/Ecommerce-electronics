from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import Address, NewsletterSubscriber
from .serializers import (
    AddressSerializer,
    ChangePasswordSerializer,
    ContactMessageSerializer,
    EmailTokenObtainPairSerializer,
    NewsletterSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                'user': UserSerializer(user).data,
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    permission_classes = [permissions.AllowAny]
    serializer_class = EmailTokenObtainPairSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response({'detail': 'Refresh token is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except Exception:
            return Response({'detail': 'Invalid or expired refresh token.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'detail': 'Logged out successfully.'}, status=status.HTTP_200_OK)


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.update(request.user, serializer.validated_data)
        return Response(UserSerializer(user).data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save()
        return Response({'detail': 'Password updated successfully.'})


class AddressListCreateView(generics.ListCreateAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = AddressSerializer
    pagination_class = None

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class AddressDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = AddressSerializer

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)


class NewsletterSubscribeView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email:
            return Response({'email': ['Email is required.']}, status=status.HTTP_400_BAD_REQUEST)
        subscriber, created = NewsletterSubscriber.objects.get_or_create(
            email=email, defaults={'is_active': True}
        )
        if not created and not subscriber.is_active:
            subscriber.is_active = True
            subscriber.save(update_fields=['is_active'])
        return Response(
            {
                'detail': 'Subscribed to ElectroNova insider updates!' if created else 'You are already subscribed.',
                'subscriber': NewsletterSerializer(subscriber).data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ContactCreateView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = ContactMessageSerializer


class PersonalShoppingDashboardView(APIView):
    """Unified personalized customer hub: loyalty, referrals, gift cards, warranties, orders, notifications."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.db.models import Q, Sum
        from engagement.models import GiftCard, LoyaltyAccount, Notification, ReferralCode, WarrantyRegistration
        from engagement.serializers import (
            GiftCardSerializer,
            LoyaltyAccountSerializer,
            NotificationSerializer,
            WarrantyRegistrationSerializer,
        )
        from orders.models import Order
        from orders.serializers import OrderSerializer
        from products.models import RecentlyViewed
        from products.serializers import ProductListSerializer

        loyalty, _ = LoyaltyAccount.objects.get_or_create(user=request.user)
        ref_code, _ = ReferralCode.objects.get_or_create(user=request.user)
        gift_cards = GiftCard.objects.filter(
            Q(purchaser=request.user) | Q(recipient_email__iexact=request.user.email)
        )
        warranties = WarrantyRegistration.objects.filter(
            Q(user=request.user) | Q(customer_email__iexact=request.user.email)
        ).select_related('product')
        orders = Order.objects.filter(user=request.user).prefetch_related('items__product__images')[:5]
        total_spent = (
            Order.objects.filter(user=request.user, payment_status=Order.PAYMENT_PAID).aggregate(
                t=Sum('total_amount')
            )['t']
            or 0
        )
        rv_products = [
            rv.product
            for rv in RecentlyViewed.objects.filter(user=request.user, product__is_active=True)
            .select_related('product__category', 'product__brand')
            .prefetch_related('product__images')[:4]
        ]
        notifications = Notification.objects.filter(user=request.user)[:10]
        unread_count = Notification.objects.filter(user=request.user, is_read=False).count()

        return Response(
            {
                'user': UserSerializer(request.user).data,
                'stats': {
                    'loyalty_points': loyalty.points_balance,
                    'lifetime_points': loyalty.lifetime_earned,
                    'total_orders': Order.objects.filter(user=request.user).count(),
                    'total_spent': str(total_spent),
                    'unread_notifications': unread_count,
                },
                'loyalty': LoyaltyAccountSerializer(loyalty).data,
                'referral_code': ref_code.code,
                'gift_cards': GiftCardSerializer(gift_cards, many=True).data,
                'warranties': WarrantyRegistrationSerializer(warranties, many=True).data,
                'recent_orders': OrderSerializer(orders, many=True, context={'request': request}).data,
                'recently_viewed': ProductListSerializer(rv_products, many=True, context={'request': request}).data,
                'notifications': NotificationSerializer(notifications, many=True).data,
            }
        )

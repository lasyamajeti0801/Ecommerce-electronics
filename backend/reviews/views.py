from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from orders.models import OrderItem
from products.models import Product
from .models import Review, recalculate_product_rating
from .serializers import ReviewSerializer


class ProductReviewListCreateView(generics.ListCreateAPIView):
    serializer_class = ReviewSerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        return Review.objects.filter(product__slug=self.kwargs['slug']).select_related('user', 'product')

    def perform_create(self, serializer):
        product = get_object_or_404(Product, slug=self.kwargs['slug'], is_active=True)
        if Review.objects.filter(product=product, user=self.request.user).exists():
            raise ValidationError({'detail': 'You have already reviewed this product.'})

        verified = OrderItem.objects.filter(
            order__user=self.request.user,
            order__payment_status='PAID',
            product=product,
        ).exists()

        review = serializer.save(product=product, user=self.request.user, is_verified_purchase=verified)
        recalculate_product_rating(product)
        return review


class ReviewDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Review.objects.select_related('user', 'product')

    def perform_update(self, serializer):
        review = self.get_object()
        if review.user != self.request.user and not self.request.user.is_store_owner:
            raise PermissionDenied('You can only edit your own reviews.')
        updated = serializer.save()
        recalculate_product_rating(updated.product)

    def perform_destroy(self, instance):
        if instance.user != self.request.user and not self.request.user.is_store_owner:
            raise PermissionDenied('You can only delete your own reviews.')
        product = instance.product
        instance.delete()
        recalculate_product_rating(product)


class FeaturedReviewsView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = ReviewSerializer
    pagination_class = None

    def get_queryset(self):
        return Review.objects.filter(rating__gte=4).select_related('user', 'product')[:6]

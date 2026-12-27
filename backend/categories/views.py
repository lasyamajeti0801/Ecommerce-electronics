from django.db.models import Count, Q
from rest_framework import generics, permissions

from accounts.permissions import IsStoreOwner
from .models import Brand, Category
from .serializers import BrandSerializer, CategorySerializer


class CategoryListCreateView(generics.ListCreateAPIView):
    serializer_class = CategorySerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = Category.objects.annotate(
            product_count=Count('products', filter=Q(products__is_active=True))
        )
        if not (self.request.user.is_authenticated and self.request.user.is_store_owner and self.request.query_params.get('all') == 'true'):
            qs = qs.filter(is_active=True)
        return qs


class CategoryDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CategorySerializer
    lookup_field = 'slug'

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH', 'DELETE'):
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        return Category.objects.annotate(
            product_count=Count('products', filter=Q(products__is_active=True))
        )


class BrandListCreateView(generics.ListCreateAPIView):
    serializer_class = BrandSerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = Brand.objects.annotate(
            product_count=Count('products', filter=Q(products__is_active=True))
        )
        if not (self.request.user.is_authenticated and self.request.user.is_store_owner and self.request.query_params.get('all') == 'true'):
            qs = qs.filter(is_active=True)
        return qs


class BrandDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = BrandSerializer
    lookup_field = 'slug'

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH', 'DELETE'):
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        return Brand.objects.annotate(
            product_count=Count('products', filter=Q(products__is_active=True))
        )

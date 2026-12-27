from decimal import Decimal
from django.db import transaction
from django.db.models import DecimalField, ExpressionWrapper, F
from django.shortcuts import get_object_or_404
from rest_framework import filters, generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from django_filters.rest_framework import DjangoFilterBackend

from accounts.permissions import IsStoreOwner
from .filters import ProductFilter
from .models import InventoryTransaction, Product, ProductImage
from .serializers import (
    ProductDetailSerializer,
    ProductImageSerializer,
    ProductListSerializer,
    ProductWriteSerializer,
    StockAdjustmentSerializer,
    validate_uploaded_image,
)


class ProductListCreateView(generics.ListCreateAPIView):
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = ProductFilter
    search_fields = ['name', 'short_description', 'description', 'sku', 'brand__name', 'category__name']
    ordering_fields = ['price', 'effective_price', 'sold_count', 'created_at', 'rating_avg', 'stock_quantity']
    ordering = ['-created_at']

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = (
            Product.objects.select_related('category', 'brand')
            .prefetch_related('images')
            .annotate(
                effective_price=ExpressionWrapper(
                    F('price') * (Decimal('100.00') - F('discount_percent')) / Decimal('100.00'),
                    output_field=DecimalField(max_digits=14, decimal_places=4),
                )
            )
        )
        include_inactive = (
            self.request.user.is_authenticated
            and self.request.user.is_store_owner
            and self.request.query_params.get('include_inactive') == 'true'
        )
        if not include_inactive:
            qs = qs.filter(is_active=True)

        ordering = self.request.query_params.get('ordering', '')
        if ordering == 'price':
            return qs.order_by('effective_price')
        if ordering == '-price':
            return qs.order_by('-effective_price')
        if ordering == 'popularity':
            return qs.order_by('-sold_count', '-rating_avg')
        return qs

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ProductWriteSerializer
        return ProductListSerializer


class ProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    lookup_field = 'slug'

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH', 'DELETE'):
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = Product.objects.select_related('category', 'brand').prefetch_related('images')
        if not (self.request.user.is_authenticated and self.request.user.is_store_owner):
            qs = qs.filter(is_active=True)
        return qs

    def get_serializer_class(self):
        if self.request.method in ('PUT', 'PATCH'):
            return ProductWriteSerializer
        return ProductDetailSerializer


class ProductImageUploadView(APIView):
    permission_classes = [IsStoreOwner]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, slug):
        product = get_object_or_404(Product, slug=slug)
        files = request.FILES.getlist('images') or ([request.FILES['image']] if 'image' in request.FILES else [])
        if not files:
            return Response({'detail': 'Please upload at least one image file.'}, status=status.HTTP_400_BAD_REQUEST)

        created_images = []
        has_primary = product.images.filter(is_primary=True).exists()
        for idx, file_obj in enumerate(files):
            validate_uploaded_image(file_obj)
            is_primary = (not has_primary and idx == 0) or (
                len(files) == 1 and str(request.data.get('is_primary', '')).lower() == 'true'
            )
            img = ProductImage.objects.create(
                product=product,
                image=file_obj,
                alt_text=request.data.get('alt_text', product.name),
                is_primary=is_primary,
                display_order=product.images.count() + idx,
            )
            created_images.append(img)

        serializer = ProductImageSerializer(created_images, many=True, context={'request': request})
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ProductImageDeleteView(APIView):
    permission_classes = [IsStoreOwner]

    def delete(self, request, slug, image_id):
        product = get_object_or_404(Product, slug=slug)
        image = get_object_or_404(ProductImage, pk=image_id, product=product)
        image.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProductStockAdjustView(APIView):
    permission_classes = [IsStoreOwner]

    @transaction.atomic
    def post(self, request, slug):
        product = get_object_or_404(Product.objects.select_for_update(), slug=slug)
        serializer = StockAdjustmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        change = serializer.validated_data['quantity_change']
        new_stock = product.stock_quantity + change
        if new_stock < 0:
            return Response(
                {'detail': f'Cannot reduce stock below 0 (current stock: {product.stock_quantity}).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        previous_stock = product.stock_quantity
        product.stock_quantity = new_stock
        product.save(update_fields=['stock_quantity', 'updated_at'])

        tx = InventoryTransaction.objects.create(
            product=product,
            transaction_type=serializer.validated_data['transaction_type'],
            quantity_change=change,
            previous_stock=previous_stock,
            new_stock=new_stock,
            note=serializer.validated_data.get('note', ''),
            created_by=request.user,
        )
        return Response(
            {
                'slug': product.slug,
                'stock_quantity': product.stock_quantity,
                'transaction_id': tx.id,
            }
        )

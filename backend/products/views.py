from decimal import Decimal
from django.core.cache import cache
from django.db import transaction
from django.db.models import DecimalField, ExpressionWrapper, F, Q
from django.shortcuts import get_object_or_404
from rest_framework import filters, generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from django_filters.rest_framework import DjangoFilterBackend

from accounts.permissions import IsStoreOwner
from cart.models import Cart, CartItem
from cart.serializers import CartSerializer
from categories.models import Brand, Category
from dashboard.models import log_admin_action
from orders.models import OrderItem
from .ai_engine import (
    build_ai_comparison_verdict,
    compute_emi_options,
    execute_nl_search,
    run_ai_shopping_assistant,
)
from .filters import ProductFilter
from .models import (
    InventoryTransaction,
    Product,
    ProductAlert,
    ProductAnswer,
    ProductBundle,
    ProductImage,
    ProductQuestion,
    RecentlyViewed,
    SearchHistory,
)
from .serializers import (
    ProductAlertSerializer,
    ProductAnswerSerializer,
    ProductBundleSerializer,
    ProductDetailSerializer,
    ProductImageSerializer,
    ProductListSerializer,
    ProductQuestionSerializer,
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

    def perform_create(self, serializer):
        product = serializer.save()
        log_admin_action(
            self.request.user,
            'PRODUCT_CREATED',
            'Product',
            product.sku,
            {'name': product.name, 'price': str(product.price)},
        )


class ProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    lookup_field = 'slug'

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH', 'DELETE'):
            return [IsStoreOwner()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = Product.objects.select_related('category', 'brand').prefetch_related('images', 'variants')
        if not (self.request.user.is_authenticated and self.request.user.is_store_owner):
            qs = qs.filter(is_active=True)
        return qs

    def get_serializer_class(self):
        if self.request.method in ('PUT', 'PATCH'):
            return ProductWriteSerializer
        return ProductDetailSerializer

    def perform_update(self, serializer):
        product = serializer.save()
        log_admin_action(
            self.request.user,
            'PRODUCT_UPDATED',
            'Product',
            product.sku,
            {'name': product.name, 'price': str(product.price), 'stock': product.stock_quantity},
        )

    def perform_destroy(self, instance):
        sku = instance.sku
        name = instance.name
        instance.delete()
        log_admin_action(self.request.user, 'PRODUCT_DELETED', 'Product', sku, {'name': name})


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
        log_admin_action(
            request.user,
            'STOCK_ADJUSTED',
            'Product',
            product.sku,
            {'change': change, 'previous': previous_stock, 'new': new_stock},
        )
        return Response(
            {
                'slug': product.slug,
                'stock_quantity': product.stock_quantity,
                'transaction_id': tx.id,
            }
        )


class ProductAutocompleteView(APIView):
    """Fast autocomplete search returning matching products, categories, brands, and recent queries."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = (request.query_params.get('q') or '').strip()
        recent = []
        if request.user.is_authenticated:
            recent = list(
                SearchHistory.objects.filter(user=request.user).values_list('query', flat=True)[:5]
            )

        if not q:
            return Response({'products': [], 'categories': [], 'brands': [], 'recent_searches': recent})

        products = (
            Product.objects.filter(is_active=True)
            .filter(
                Q(name__icontains=q)
                | Q(brand__name__icontains=q)
                | Q(category__name__icontains=q)
                | Q(sku__icontains=q)
            )
            .select_related('category', 'brand')
            .prefetch_related('images')[:6]
        )
        cats = list(Category.objects.filter(is_active=True, name__icontains=q).values('name', 'slug')[:4])
        brands = list(Brand.objects.filter(is_active=True, name__icontains=q).values('name', 'slug')[:4])

        return Response(
            {
                'products': ProductListSerializer(products, many=True, context={'request': request}).data,
                'categories': cats,
                'brands': brands,
                'recent_searches': recent,
            }
        )


class ProductCompareView(APIView):
    """Return side-by-side comparison payload for 2-4 product slugs."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        raw = request.query_params.get('slugs', '')
        slugs = [s.strip() for s in raw.split(',') if s.strip()][:4]
        if not slugs:
            return Response({'products': [], 'spec_keys': []})

        products = list(
            Product.objects.filter(slug__in=slugs, is_active=True)
            .select_related('category', 'brand')
            .prefetch_related('images', 'variants')
        )
        # Preserve requested order
        by_slug = {p.slug: p for p in products}
        ordered = [by_slug[s] for s in slugs if s in by_slug]

        spec_keys = []
        for p in ordered:
            for k in (p.specifications or {}).keys():
                if k not in spec_keys:
                    spec_keys.append(k)

        return Response(
            {
                'products': ProductDetailSerializer(ordered, many=True, context={'request': request}).data,
                'spec_keys': spec_keys,
                'ai_verdict': build_ai_comparison_verdict(ordered),
            }
        )


class PersonalizedRecommendationsView(APIView):
    """Recommend electronics based on user's recently viewed & past order categories."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        cache_key = f'recs:user:{request.user.id}' if request.user.is_authenticated else 'recs:guest'
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached)

        preferred_cat_ids = set()
        exclude_ids = set()
        if request.user.is_authenticated:
            rv_rows = list(RecentlyViewed.objects.filter(user=request.user).select_related('product')[:6])
            for rv in rv_rows:
                preferred_cat_ids.add(rv.product.category_id)
                exclude_ids.add(rv.product_id)

            ord_cats = OrderItem.objects.filter(order__user=request.user).values_list(
                'product__category_id', flat=True
            )
            preferred_cat_ids.update(ord_cats)

        qs = Product.objects.filter(is_active=True, stock_quantity__gt=0).select_related('category', 'brand').prefetch_related('images')
        if preferred_cat_ids:
            recs = list(qs.filter(category_id__in=preferred_cat_ids).exclude(id__in=exclude_ids).order_by('-rating_avg', '-sold_count')[:8])
        else:
            recs = []

        if len(recs) < 8:
            existing = {p.id for p in recs}
            filler = list(qs.exclude(id__in=existing).order_by('-is_featured', '-sold_count')[: 8 - len(recs)])
            recs.extend(filler)

        payload = ProductListSerializer(recs, many=True, context={'request': request}).data
        cache.set(cache_key, payload, 120)
        return Response(payload)


class RecentlyViewedView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        entries = (
            RecentlyViewed.objects.filter(user=request.user, product__is_active=True)
            .select_related('product__category', 'product__brand')
            .prefetch_related('product__images')[:8]
        )
        products = [e.product for e in entries]
        return Response(ProductListSerializer(products, many=True, context={'request': request}).data)

    def post(self, request):
        slug = request.data.get('slug')
        product = get_object_or_404(Product, slug=slug, is_active=True)
        RecentlyViewed.objects.update_or_create(user=request.user, product=product, defaults={})
        return Response({'recorded': True})


class SearchHistoryView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queries = list(SearchHistory.objects.filter(user=request.user).values_list('query', flat=True)[:8])
        return Response({'queries': queries})

    def post(self, request):
        q = (request.data.get('query') or '').strip()
        if not q:
            return Response({'detail': 'Query is required.'}, status=status.HTTP_400_BAD_REQUEST)
        SearchHistory.objects.update_or_create(user=request.user, query=q[:150], defaults={})
        return Response({'recorded': True})

    def delete(self, request):
        SearchHistory.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProductBundleListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = ProductBundleSerializer
    pagination_class = None

    def get_queryset(self):
        return ProductBundle.objects.filter(is_active=True).prefetch_related(
            'items__product__category', 'items__product__brand', 'items__product__images'
        )


class ProductBundleAddToCartView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, slug):
        bundle = get_object_or_404(ProductBundle.objects.prefetch_related('items__product'), slug=slug, is_active=True)
        cart, _ = Cart.objects.get_or_create(user=request.user)
        for bi in bundle.items.all():
            if not bi.product.is_active or bi.product.stock_quantity < bi.quantity:
                return Response(
                    {'detail': f'{bi.product.name} does not have enough stock for this bundle.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        for bi in bundle.items.all():
            ci, _ = CartItem.objects.get_or_create(cart=cart, product=bi.product, defaults={'quantity': 0})
            new_qty = min(bi.product.stock_quantity, ci.quantity + bi.quantity)
            ci.quantity = new_qty
            ci.save()

        return Response(CartSerializer(cart, context={'request': request}).data)


class ProductQuestionListCreateView(generics.ListCreateAPIView):
    serializer_class = ProductQuestionSerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        return (
            ProductQuestion.objects.filter(product__slug=self.kwargs['slug'])
            .select_related('user')
            .prefetch_related('answers__user')
        )

    def perform_create(self, serializer):
        product = get_object_or_404(Product, slug=self.kwargs['slug'], is_active=True)
        serializer.save(product=product, user=self.request.user)


class ProductAnswerCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        question = get_object_or_404(ProductQuestion, pk=pk)
        answer_text = (request.data.get('answer') or '').strip()
        if not answer_text:
            return Response({'detail': 'Answer text is required.'}, status=status.HTTP_400_BAD_REQUEST)
        answer = ProductAnswer.objects.create(
            question=question,
            user=request.user,
            answer=answer_text,
            is_official=request.user.is_store_owner,
        )
        return Response(ProductAnswerSerializer(answer).data, status=status.HTTP_201_CREATED)


class ProductAlertCreateView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, slug):
        product = get_object_or_404(Product, slug=slug, is_active=True)
        email = (request.data.get('email') or (request.user.email if request.user.is_authenticated else '')).strip().lower()
        alert_type = request.data.get('alert_type', ProductAlert.TYPE_BACK_IN_STOCK)
        if not email:
            return Response({'detail': 'Email is required for alerts.'}, status=status.HTTP_400_BAD_REQUEST)
        if alert_type not in (ProductAlert.TYPE_BACK_IN_STOCK, ProductAlert.TYPE_PRICE_DROP):
            return Response({'detail': 'Invalid alert type.'}, status=status.HTTP_400_BAD_REQUEST)

        target_price = request.data.get('target_price') or None
        alert, created = ProductAlert.objects.update_or_create(
            product=product,
            email=email,
            alert_type=alert_type,
            defaults={
                'user': request.user if request.user.is_authenticated else None,
                'target_price': target_price,
                'is_notified': False,
            },
        )
        return Response(
            ProductAlertSerializer(alert).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class NaturalLanguageSearchView(APIView):
    """Natural-language product search parsing intent, budget, category, and brand."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = (request.query_params.get('q') or '').strip()
        if not q:
            return Response({'detail': 'Query parameter q is required.'}, status=status.HTTP_400_BAD_REQUEST)
        parsed, products = execute_nl_search(q)
        return Response(
            {
                'parsed_intent': parsed,
                'count': len(products),
                'results': ProductListSerializer(products, many=True, context={'request': request}).data,
            }
        )


class AIShoppingAssistantView(APIView):
    """Catalog-grounded AI shopping assistant."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        message = (request.data.get('message') or '').strip()
        if not message:
            return Response({'detail': 'Message is required.'}, status=status.HTTP_400_BAD_REQUEST)
        result = run_ai_shopping_assistant(message, request.user)
        return Response(
            {
                'reply': result['reply'],
                'parsed_intent': result['parsed_intent'],
                'products': ProductListSerializer(result['products'], many=True, context={'request': request}).data,
                'suggested_prompts': result['suggested_prompts'],
            }
        )


class ProductEMICalculatorView(APIView):
    """Compute reducing-balance and No-Cost EMI schedules for a product."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, slug):
        product = get_object_or_404(Product, slug=slug, is_active=True)
        amount_param = request.query_params.get('amount')
        try:
            principal = Decimal(str(amount_param)) if amount_param else product.discounted_price
        except Exception:
            principal = product.discounted_price
        return Response(
            {
                'product': product.slug,
                'principal': str(principal),
                'plans': compute_emi_options(principal),
            }
        )

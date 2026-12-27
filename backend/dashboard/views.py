from decimal import Decimal
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from datetime import timedelta
from rest_framework import generics, filters
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsStoreOwner
from accounts.serializers import AddressSerializer, UserSerializer
from orders.models import Order, OrderItem
from orders.serializers import OrderSerializer
from products.models import InventoryTransaction, Product
from products.serializers import InventoryTransactionSerializer, ProductListSerializer


class DashboardOverviewView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        paid_orders_qs = Order.objects.filter(payment_status=Order.PAYMENT_PAID)
        total_revenue = paid_orders_qs.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
        total_orders = Order.objects.count()
        pending_orders = Order.objects.filter(
            status__in=[Order.STATUS_PENDING_PAYMENT, Order.STATUS_CONFIRMED, Order.STATUS_PROCESSING]
        ).count()
        total_products = Product.objects.count()
        total_customers = User.objects.filter(is_owner=False, is_staff=False, is_superuser=False).count()

        low_stock_qs = (
            Product.objects.filter(is_active=True, stock_quantity__lte=F('low_stock_threshold'))
            .select_related('category', 'brand')
            .prefetch_related('images')
            .order_by('stock_quantity')
        )

        recent_orders_qs = (
            Order.objects.select_related('payment', 'user')
            .prefetch_related('items__product__images')[:8]
        )

        # Daily sales over the last 30 days
        since = timezone.now() - timedelta(days=30)
        daily_sales_raw = (
            paid_orders_qs.filter(created_at__gte=since)
            .annotate(day=TruncDate('created_at'))
            .values('day')
            .annotate(revenue=Sum('total_amount'), orders=Count('id'))
            .order_by('day')
        )
        sales_chart = [
            {
                'date': row['day'].strftime('%d %b'),
                'revenue': float(row['revenue'] or 0),
                'orders': row['orders'],
            }
            for row in daily_sales_raw
        ]

        # Category revenue breakdown
        category_sales_raw = (
            OrderItem.objects.filter(order__payment_status=Order.PAYMENT_PAID)
            .values(category_name=F('product__category__name'))
            .annotate(revenue=Sum('line_total'), units=Sum('quantity'))
            .order_by('-revenue')
        )
        category_breakdown = [
            {
                'category': row['category_name'] or 'Other',
                'revenue': float(row['revenue'] or 0),
                'units': row['units'] or 0,
            }
            for row in category_sales_raw
        ]

        top_products_qs = (
            Product.objects.select_related('category', 'brand')
            .prefetch_related('images')
            .order_by('-sold_count', '-rating_avg')[:5]
        )

        return Response(
            {
                'stats': {
                    'total_revenue': str(total_revenue),
                    'total_orders': total_orders,
                    'paid_orders': paid_orders_qs.count(),
                    'pending_orders': pending_orders,
                    'total_products': total_products,
                    'total_customers': total_customers,
                    'low_stock_count': low_stock_qs.count(),
                    'out_of_stock_count': Product.objects.filter(is_active=True, stock_quantity=0).count(),
                },
                'low_stock_products': ProductListSerializer(
                    low_stock_qs[:10], many=True, context={'request': request}
                ).data,
                'recent_orders': OrderSerializer(
                    recent_orders_qs, many=True, context={'request': request}
                ).data,
                'top_products': ProductListSerializer(
                    top_products_qs, many=True, context={'request': request}
                ).data,
                'sales_chart': sales_chart,
                'category_breakdown': category_breakdown,
            }
        )


class OwnerOrderListView(generics.ListAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = OrderSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['order_number', 'shipping_full_name', 'shipping_email', 'shipping_phone']

    def get_queryset(self):
        qs = Order.objects.select_related('payment', 'user').prefetch_related('items__product__images')
        status_param = self.request.query_params.get('status')
        payment_status_param = self.request.query_params.get('payment_status')
        if status_param:
            qs = qs.filter(status=status_param)
        if payment_status_param:
            qs = qs.filter(payment_status=payment_status_param)
        return qs


class OwnerCustomerListView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        search = (request.query_params.get('search') or '').strip()
        qs = User.objects.filter(is_owner=False, is_staff=False, is_superuser=False).select_related('profile')
        if search:
            qs = qs.filter(
                Q(email__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
                | Q(username__icontains=search)
            )
        qs = qs.annotate(
            order_count=Count('orders', distinct=True),
            total_spent=Sum('orders__total_amount', filter=Q(orders__payment_status=Order.PAYMENT_PAID)),
        ).order_by('-created_at')

        results = []
        for customer in qs:
            data = UserSerializer(customer).data
            data['order_count'] = customer.order_count
            data['total_spent'] = str(customer.total_spent or Decimal('0.00'))
            results.append(data)
        return Response(results)


class OwnerCustomerDetailView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request, pk):
        customer = get_object_or_404(User.objects.select_related('profile'), pk=pk)
        orders = (
            Order.objects.filter(user=customer)
            .select_related('payment')
            .prefetch_related('items__product__images')
        )
        paid_total = orders.filter(payment_status=Order.PAYMENT_PAID).aggregate(
            total=Sum('total_amount')
        )['total'] or Decimal('0.00')

        return Response(
            {
                'customer': UserSerializer(customer).data,
                'addresses': AddressSerializer(customer.addresses.all(), many=True).data,
                'order_count': orders.count(),
                'total_spent': str(paid_total),
                'orders': OrderSerializer(orders, many=True, context={'request': request}).data,
            }
        )


class OwnerInventoryListView(generics.ListAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = ProductListSerializer
    pagination_class = None

    def get_queryset(self):
        qs = Product.objects.select_related('category', 'brand').prefetch_related('images').order_by('stock_quantity', 'name')
        if self.request.query_params.get('low_stock') == 'true':
            qs = qs.filter(stock_quantity__lte=F('low_stock_threshold'))
        return qs


class OwnerInventoryTransactionListView(generics.ListAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = InventoryTransactionSerializer
    queryset = InventoryTransaction.objects.select_related('product', 'created_by')

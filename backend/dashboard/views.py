import csv
from datetime import timedelta
from decimal import Decimal
from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth, TruncYear
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import filters, generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsStoreOwner
from accounts.serializers import AddressSerializer, UserSerializer
from orders.models import Order, OrderItem, ReturnRequest
from orders.serializers import OrderSerializer, ReturnRequestSerializer
from products.models import InventoryTransaction, Product, ProductAlert
from products.serializers import InventoryTransactionSerializer, ProductListSerializer
from .models import AdminAuditLog, log_admin_action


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
        pending_returns_count = ReturnRequest.objects.filter(status=ReturnRequest.STATUS_REQUESTED).count()
        active_alerts_count = ProductAlert.objects.filter(is_notified=False).count()

        low_stock_qs = (
            Product.objects.filter(is_active=True, stock_quantity__lte=F('low_stock_threshold'))
            .select_related('category', 'brand')
            .prefetch_related('images')
            .order_by('stock_quantity')
        )

        recent_orders_qs = (
            Order.objects.select_related('payment', 'user')
            .prefetch_related('items__product__images', 'return_requests')[:8]
        )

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

        monthly_raw = (
            paid_orders_qs.annotate(month=TruncMonth('created_at'))
            .values('month')
            .annotate(revenue=Sum('total_amount'), orders=Count('id'))
            .order_by('month')
        )
        monthly_revenue = [
            {
                'label': row['month'].strftime('%b %Y'),
                'revenue': float(row['revenue'] or 0),
                'orders': row['orders'],
            }
            for row in monthly_raw
        ]

        yearly_raw = (
            paid_orders_qs.annotate(year=TruncYear('created_at'))
            .values('year')
            .annotate(revenue=Sum('total_amount'), orders=Count('id'))
            .order_by('year')
        )
        yearly_revenue = [
            {
                'label': row['year'].strftime('%Y'),
                'revenue': float(row['revenue'] or 0),
                'orders': row['orders'],
            }
            for row in yearly_raw
        ]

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
                    'pending_returns_count': pending_returns_count,
                    'active_alerts_count': active_alerts_count,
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
                'monthly_revenue': monthly_revenue,
                'yearly_revenue': yearly_revenue,
                'category_breakdown': category_breakdown,
            }
        )


class OwnerOrderListView(generics.ListAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = OrderSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['order_number', 'shipping_full_name', 'shipping_email', 'shipping_phone']

    def get_queryset(self):
        qs = Order.objects.select_related('payment', 'user').prefetch_related('items__product__images', 'return_requests')
        status_param = self.request.query_params.get('status')
        payment_status_param = self.request.query_params.get('payment_status')
        if status_param:
            qs = qs.filter(status=status_param)
        if payment_status_param:
            qs = qs.filter(payment_status=payment_status_param)
        return qs


class OwnerOrderExportCSVView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="electronova-orders.csv"'
        writer = csv.writer(response)
        writer.writerow([
            'Order Number', 'Created At', 'Customer Name', 'Email', 'Phone',
            'City', 'State', 'Subtotal', 'Discount', 'Shipping', 'Total',
            'Status', 'Payment Status', 'Tracking Number', 'Carrier',
        ])
        for o in Order.objects.order_by('-created_at'):
            writer.writerow([
                o.order_number,
                o.created_at.strftime('%Y-%m-%d %H:%M'),
                o.shipping_full_name,
                o.shipping_email,
                o.shipping_phone,
                o.shipping_city,
                o.shipping_state,
                str(o.subtotal),
                str(o.discount_amount),
                str(o.shipping_charge),
                str(o.total_amount),
                o.status,
                o.payment_status,
                o.tracking_number,
                o.carrier,
            ])
        log_admin_action(request.user, 'EXPORT_ORDERS_CSV', 'Order', 'all')
        return response


class OwnerSalesExportCSVView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="electronova-sales-report.csv"'
        writer = csv.writer(response)
        writer.writerow(['SKU', 'Product Name', 'Category', 'Brand', 'Unit Price', 'Discount %', 'Stock', 'Sold Count', 'Paid Revenue'])

        paid_revenue_by_product = dict(
            OrderItem.objects.filter(order__payment_status=Order.PAYMENT_PAID)
            .values('product_id')
            .annotate(rev=Sum('line_total'))
            .values_list('product_id', 'rev')
        )
        for p in Product.objects.select_related('category', 'brand').order_by('-sold_count'):
            writer.writerow([
                p.sku,
                p.name,
                p.category.name,
                p.brand.name,
                str(p.price),
                str(p.discount_percent),
                p.stock_quantity,
                p.sold_count,
                str(paid_revenue_by_product.get(p.id, Decimal('0.00'))),
            ])
        log_admin_action(request.user, 'EXPORT_SALES_CSV', 'Report', 'sales')
        return response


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
            .prefetch_related('items__product__images', 'return_requests')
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


class OwnerReturnRequestListView(generics.ListAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = ReturnRequestSerializer
    pagination_class = None
    queryset = ReturnRequest.objects.select_related('order', 'user')


class OwnerReturnRequestUpdateView(APIView):
    permission_classes = [IsStoreOwner]

    def patch(self, request, pk):
        rr = get_object_or_404(ReturnRequest.objects.select_related('order'), pk=pk)
        new_status = request.data.get('status')
        valid = {c[0] for c in ReturnRequest.STATUS_CHOICES}
        if new_status not in valid:
            return Response({'detail': 'Invalid return status.'}, status=status.HTTP_400_BAD_REQUEST)

        rr.status = new_status
        if 'admin_note' in request.data:
            rr.admin_note = request.data['admin_note']
        rr.save()

        if new_status == ReturnRequest.STATUS_REFUNDED and rr.order.payment_status == Order.PAYMENT_PAID:
            from engagement.models import Notification
            from engagement.tasks import send_transactional_email_task
            from orders.models import RefundTransaction

            rr.order.payment_status = Order.PAYMENT_REFUNDED
            rr.order.save(update_fields=['payment_status', 'updated_at'])
            RefundTransaction.objects.create(
                order=rr.order,
                return_request=rr,
                amount=rr.order.total_amount,
                status=RefundTransaction.STATUS_PROCESSED,
                reason=rr.reason,
                processed_by=request.user,
            )
            if rr.order.user_id:
                Notification.objects.create(
                    user_id=rr.order.user_id,
                    title=f'Refund Processed ({rr.order.order_number})',
                    message=f'Your refund of ₹{rr.order.total_amount:,.2f} has been processed.',
                    category='ORDER',
                    link=f'/orders/{rr.order.order_number}',
                )
            send_transactional_email_task.delay(
                f'ElectroNova Refund Processed ({rr.order.order_number})',
                f'Your refund of INR {rr.order.total_amount:,.2f} for order {rr.order.order_number} has been processed.',
                rr.order.shipping_email,
            )

        log_admin_action(
            request.user,
            'RETURN_REQUEST_UPDATED',
            'ReturnRequest',
            str(rr.id),
            {'order_number': rr.order.order_number, 'status': rr.status},
        )
        return Response(ReturnRequestSerializer(rr).data)


class OwnerAuditLogListView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        logs = AdminAuditLog.objects.select_related('actor')[:50]
        return Response([
            {
                'id': log.id,
                'actor_email': log.actor.email if log.actor else 'System',
                'action': log.action,
                'target_type': log.target_type,
                'target_id': log.target_id,
                'details': log.details,
                'created_at': log.created_at,
            }
            for log in logs
        ])

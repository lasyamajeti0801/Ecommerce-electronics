import csv
import io
import uuid
from datetime import timedelta
from decimal import Decimal

from django.core.cache import cache
from django.core.management import call_command
from django.db import connection, transaction
from django.db.models import Count, F, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsStoreOwner
from cart.models import Cart, CartItem
from categories.models import Brand, Category
from dashboard.models import log_admin_action
from electronova.middleware import get_runtime_metrics
from orders.models import Order, OrderItem
from products.models import InventoryTransaction, Product
from .models import PurchaseOrder, PurchaseOrderItem, StockTransfer, Supplier, Warehouse, WarehouseStock
from .serializers import (
    PurchaseOrderSerializer,
    StockTransferSerializer,
    SupplierSerializer,
    WarehouseSerializer,
    WarehouseStockSerializer,
)


class HealthCheckView(APIView):
    """Public application health endpoint verifying PostgreSQL and cache availability."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        db_ok = False
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                db_ok = True
        except Exception:
            db_ok = False

        cache_ok = False
        try:
            cache.set('electronova:health', 'ok', 10)
            cache_ok = cache.get('electronova:health') == 'ok'
        except Exception:
            cache_ok = False

        status_code = status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(
            {
                'status': 'healthy' if db_ok else 'degraded',
                'database': 'connected' if db_ok else 'error',
                'cache': 'connected' if cache_ok else 'degraded',
                'timestamp': timezone.now(),
            },
            status=status_code,
        )


class MonitoringDashboardView(APIView):
    """Owner runtime observability metrics (request throughput, latencies, 4xx/5xx, cache/celery info)."""

    permission_classes = [IsStoreOwner]

    def get(self, request):
        from django.conf import settings

        metrics = get_runtime_metrics()
        return Response(
            {
                'runtime': metrics,
                'cache_backend': settings.CACHES['default']['BACKEND'],
                'celery_eager': settings.CELERY_TASK_ALWAYS_EAGER,
                'log_file': str(settings.LOGS_DIR / 'electronova.log'),
            }
        )


class BusinessIntelligenceView(APIView):
    """Profit/margin analytics, sales & inventory forecasting, customer segmentation, and abandoned carts."""

    permission_classes = [IsStoreOwner]

    def get(self, request):
        # 1. Profit & Margin Analytics
        paid_items = OrderItem.objects.filter(order__payment_status=Order.PAYMENT_PAID).select_related('product')
        total_rev = Decimal('0.00')
        total_cost = Decimal('0.00')
        product_margins = {}
        for item in paid_items:
            rev = item.line_total
            unit_cost = item.product.cost_price if item.product.cost_price > 0 else (item.product.price * Decimal('0.72'))
            cost = (unit_cost * item.quantity).quantize(Decimal('0.01'))
            total_rev += rev
            total_cost += cost
            pid = item.product_id
            if pid not in product_margins:
                product_margins[pid] = {
                    'name': item.product_name,
                    'sku': item.product_sku,
                    'revenue': Decimal('0.00'),
                    'cost': Decimal('0.00'),
                    'units': 0,
                }
            product_margins[pid]['revenue'] += rev
            product_margins[pid]['cost'] += cost
            product_margins[pid]['units'] += item.quantity

        gross_profit = total_rev - total_cost
        margin_pct = round(float(gross_profit / total_rev * 100), 2) if total_rev > 0 else 0.0
        top_margin_products = sorted(
            [
                {
                    **pm,
                    'revenue': float(pm['revenue']),
                    'cost': float(pm['cost']),
                    'profit': float(pm['revenue'] - pm['cost']),
                    'margin_percent': round(float((pm['revenue'] - pm['cost']) / pm['revenue'] * 100), 1)
                    if pm['revenue'] > 0
                    else 0.0,
                }
                for pm in product_margins.values()
            ],
            key=lambda x: x['profit'],
            reverse=True,
        )[:6]

        # 2. Sales Forecasting (30-day moving average + 12% growth projection)
        now = timezone.now()
        last_30_rev = (
            Order.objects.filter(payment_status=Order.PAYMENT_PAID, created_at__gte=now - timedelta(days=30))
            .aggregate(total=Sum('total_amount'))['total']
            or Decimal('0.00')
        )
        avg_daily_rev = float(last_30_rev) / 30.0
        projected_next_30 = round(avg_daily_rev * 30.0 * 1.12, 2)
        forecast_series = [
            {'label': 'Week +1', 'projected_revenue': round(avg_daily_rev * 7 * 1.04, 2)},
            {'label': 'Week +2', 'projected_revenue': round(avg_daily_rev * 7 * 1.08, 2)},
            {'label': 'Week +3', 'projected_revenue': round(avg_daily_rev * 7 * 1.12, 2)},
            {'label': 'Week +4', 'projected_revenue': round(avg_daily_rev * 7 * 1.16, 2)},
        ]

        # 3. Inventory Forecasting
        inv_forecast = []
        for p in Product.objects.filter(is_active=True).order_by('stock_quantity')[:12]:
            daily_vel = max(0.1, round(p.sold_count / 30.0, 2))
            days_left = int(p.stock_quantity / daily_vel) if p.stock_quantity > 0 else 0
            recommended_reorder = max(0, int(daily_vel * 30) - p.stock_quantity)
            inv_forecast.append(
                {
                    'id': p.id,
                    'name': p.name,
                    'sku': p.sku,
                    'stock_quantity': p.stock_quantity,
                    'daily_velocity': daily_vel,
                    'days_until_stockout': days_left,
                    'recommended_reorder': recommended_reorder,
                }
            )

        # 4. Customer Segmentation
        customers = (
            User.objects.filter(is_owner=False, is_staff=False, is_superuser=False)
            .annotate(
                paid_orders=Count('orders', filter=Q(orders__payment_status=Order.PAYMENT_PAID)),
                total_spend=Sum('orders__total_amount', filter=Q(orders__payment_status=Order.PAYMENT_PAID)),
            )
        )
        segments = {'VIP': 0, 'Loyal': 0, 'Promising': 0, 'New / Inactive': 0}
        for c in customers:
            spend = float(c.total_spend or 0)
            if spend >= 100000:
                segments['VIP'] += 1
            elif spend >= 30000 or c.paid_orders >= 2:
                segments['Loyal'] += 1
            elif c.paid_orders == 1:
                segments['Promising'] += 1
            else:
                segments['New / Inactive'] += 1

        # 5. Abandoned Cart Analytics
        abandoned_carts = Cart.objects.filter(items__isnull=False).distinct().prefetch_related('items__product')
        abandoned_value = Decimal('0.00')
        abandoned_count = 0
        for cart in abandoned_carts:
            if cart.items.exists():
                abandoned_count += 1
                abandoned_value += cart.subtotal

        top_abandoned_skus = list(
            CartItem.objects.values(name=F('product__name'), sku=F('product__sku'))
            .annotate(carts=Count('cart', distinct=True), units=Sum('quantity'))
            .order_by('-units')[:5]
        )

        return Response(
            {
                'profit_margin': {
                    'total_revenue': float(total_rev),
                    'total_cost': float(total_cost),
                    'gross_profit': float(gross_profit),
                    'margin_percent': margin_pct,
                    'top_products': top_margin_products,
                },
                'sales_forecast': {
                    'last_30_days_revenue': float(last_30_rev),
                    'projected_next_30_days': projected_next_30,
                    'weekly_projection': forecast_series,
                },
                'inventory_forecast': inv_forecast,
                'customer_segments': [{'segment': k, 'count': v} for k, v in segments.items()],
                'abandoned_carts': {
                    'active_abandoned_carts': abandoned_count,
                    'potential_recovery_value': float(abandoned_value),
                    'top_abandoned_items': top_abandoned_skus,
                },
            }
        )


class SupplierListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = SupplierSerializer
    queryset = Supplier.objects.all()
    pagination_class = None


class SupplierDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = SupplierSerializer
    queryset = Supplier.objects.all()


class PurchaseOrderListCreateView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        pos = PurchaseOrder.objects.select_related('supplier').prefetch_related('items__product')
        return Response(PurchaseOrderSerializer(pos, many=True).data)

    @transaction.atomic
    def post(self, request):
        supplier = get_object_or_404(Supplier, pk=request.data.get('supplier'))
        items_data = request.data.get('items', [])
        if not items_data:
            return Response({'detail': 'Purchase order requires at least one product item.'}, status=status.HTTP_400_BAD_REQUEST)

        po = PurchaseOrder.objects.create(
            po_number=f'PO-{uuid.uuid4().hex[:8].upper()}',
            supplier=supplier,
            expected_date=request.data.get('expected_date') or None,
            notes=request.data.get('notes', ''),
            created_by=request.user,
        )
        for row in items_data:
            product = get_object_or_404(Product, pk=row['product'])
            PurchaseOrderItem.objects.create(
                po=po,
                product=product,
                quantity=int(row['quantity']),
                unit_cost=Decimal(str(row['unit_cost'])),
            )
        log_admin_action(request.user, 'PO_CREATED', 'PurchaseOrder', po.po_number)
        return Response(PurchaseOrderSerializer(po).data, status=status.HTTP_201_CREATED)


class PurchaseOrderReceiveView(APIView):
    permission_classes = [IsStoreOwner]

    @transaction.atomic
    def post(self, request, pk):
        po = get_object_or_404(PurchaseOrder.objects.select_for_update(), pk=pk)
        if po.status == PurchaseOrder.STATUS_RECEIVED:
            return Response({'detail': 'Purchase order already received.'}, status=status.HTTP_400_BAD_REQUEST)

        for item in po.items.select_related('product'):
            product = Product.objects.select_for_update().get(pk=item.product_id)
            prev = product.stock_quantity
            product.stock_quantity = prev + item.quantity
            if item.unit_cost > 0:
                product.cost_price = item.unit_cost
            product.save(update_fields=['stock_quantity', 'cost_price', 'updated_at'])
            InventoryTransaction.objects.create(
                product=product,
                transaction_type=InventoryTransaction.TYPE_RESTOCK,
                quantity_change=item.quantity,
                previous_stock=prev,
                new_stock=product.stock_quantity,
                reference_order=po.po_number,
                note=f'Received via {po.po_number} from {po.supplier.name}',
                created_by=request.user,
            )

        po.status = PurchaseOrder.STATUS_RECEIVED
        po.save(update_fields=['status', 'updated_at'])
        log_admin_action(request.user, 'PO_RECEIVED', 'PurchaseOrder', po.po_number)
        return Response(PurchaseOrderSerializer(po).data)


class WarehouseListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStoreOwner]
    serializer_class = WarehouseSerializer
    queryset = Warehouse.objects.all()
    pagination_class = None


class StockTransferListCreateView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        transfers = StockTransfer.objects.select_related('product', 'from_warehouse', 'to_warehouse')[:40]
        stocks = WarehouseStock.objects.select_related('warehouse', 'product')[:100]
        return Response(
            {
                'transfers': StockTransferSerializer(transfers, many=True).data,
                'warehouse_stocks': WarehouseStockSerializer(stocks, many=True).data,
            }
        )

    @transaction.atomic
    def post(self, request):
        product = get_object_or_404(Product, pk=request.data.get('product'))
        from_wh = get_object_or_404(Warehouse, pk=request.data.get('from_warehouse'))
        to_wh = get_object_or_404(Warehouse, pk=request.data.get('to_warehouse'))
        qty = int(request.data.get('quantity', 0))

        if from_wh.id == to_wh.id:
            return Response({'detail': 'Source and destination warehouses must differ.'}, status=status.HTTP_400_BAD_REQUEST)
        if qty <= 0:
            return Response({'detail': 'Transfer quantity must be positive.'}, status=status.HTTP_400_BAD_REQUEST)

        src_stock, _ = WarehouseStock.objects.select_for_update().get_or_create(
            warehouse=from_wh, product=product, defaults={'quantity': product.stock_quantity}
        )
        if src_stock.quantity < qty:
            return Response(
                {'detail': f'Insufficient stock in {from_wh.name} ({src_stock.quantity} available).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        dst_stock, _ = WarehouseStock.objects.select_for_update().get_or_create(
            warehouse=to_wh, product=product, defaults={'quantity': 0}
        )
        src_stock.quantity -= qty
        dst_stock.quantity += qty
        src_stock.save()
        dst_stock.save()

        transfer = StockTransfer.objects.create(
            product=product,
            from_warehouse=from_wh,
            to_warehouse=to_wh,
            quantity=qty,
            note=request.data.get('note', ''),
            created_by=request.user,
        )
        log_admin_action(
            request.user,
            'STOCK_TRANSFER',
            'StockTransfer',
            str(transfer.id),
            {'sku': product.sku, 'from': from_wh.code, 'to': to_wh.code, 'qty': qty},
        )
        return Response(StockTransferSerializer(transfer).data, status=status.HTTP_201_CREATED)


class BulkProductExportCSVView(APIView):
    permission_classes = [IsStoreOwner]

    def get(self, request):
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="electronova-products-catalog.csv"'
        writer = csv.writer(response)
        writer.writerow([
            'sku', 'name', 'category_slug', 'brand_name', 'price', 'cost_price',
            'discount_percent', 'stock_quantity', 'short_description', 'description',
        ])
        for p in Product.objects.select_related('category', 'brand').order_by('sku'):
            writer.writerow([
                p.sku, p.name, p.category.slug, p.brand.name, str(p.price), str(p.cost_price),
                str(p.discount_percent), p.stock_quantity, p.short_description, p.description,
            ])
        return response


class BulkProductImportCSVView(APIView):
    permission_classes = [IsStoreOwner]
    parser_classes = [MultiPartParser, FormParser]

    @transaction.atomic
    def post(self, request):
        csv_file = request.FILES.get('file')
        if not csv_file:
            return Response({'detail': 'CSV file is required.'}, status=status.HTTP_400_BAD_REQUEST)

        decoded = csv_file.read().decode('utf-8-sig')
        reader = csv.DictReader(io.StringIO(decoded))
        created_count = 0
        updated_count = 0

        for row in reader:
            sku = (row.get('sku') or '').strip()
            name = (row.get('name') or '').strip()
            if not sku or not name:
                continue
            cat_slug = (row.get('category_slug') or 'computer-accessories').strip()
            brand_name = (row.get('brand_name') or 'ElectroNova').strip()
            category, _ = Category.objects.get_or_create(slug=cat_slug, defaults={'name': cat_slug.replace('-', ' ').title()})
            brand, _ = Brand.objects.get_or_create(name=brand_name)

            _, created = Product.objects.update_or_create(
                sku=sku,
                defaults={
                    'name': name,
                    'category': category,
                    'brand': brand,
                    'price': Decimal(str(row.get('price') or '999.00')),
                    'cost_price': Decimal(str(row.get('cost_price') or '0.00')),
                    'discount_percent': Decimal(str(row.get('discount_percent') or '0.00')),
                    'stock_quantity': int(row.get('stock_quantity') or 0),
                    'short_description': (row.get('short_description') or '')[:320],
                    'description': row.get('description') or name,
                },
            )
            if created:
                created_count += 1
            else:
                updated_count += 1

        log_admin_action(
            request.user, 'BULK_IMPORT_PRODUCTS', 'Product', 'csv', {'created': created_count, 'updated': updated_count}
        )
        return Response({'created': created_count, 'updated': updated_count})


class DatabaseBackupTriggerView(APIView):
    """Trigger an automated compressed JSON database snapshot and return it for download."""

    permission_classes = [IsStoreOwner]

    def post(self, request):
        out = io.StringIO()
        call_command('backup_db', stdout=out)
        backup_path = out.getvalue().strip().splitlines()[-1]
        log_admin_action(request.user, 'DB_BACKUP_CREATED', 'Database', backup_path)
        return Response({'detail': 'Database backup completed.', 'backup_file': backup_path})

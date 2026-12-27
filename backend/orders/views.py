from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Address
from accounts.permissions import IsStoreOwner
from cart.models import Cart
from coupons.models import Coupon
from payments.razorpay_service import RazorpayNotConfiguredError, create_razorpay_order_for_order
from products.models import InventoryTransaction, Product
from .invoice import build_invoice_pdf
from .models import Order, OrderItem
from .serializers import CheckoutInputSerializer, OrderSerializer


class CheckoutCreateOrderView(APIView):
    """
    Validate cart, compute prices strictly server-side, create a PENDING_PAYMENT order,
    and initiate a Razorpay order using the Razorpay Python SDK.
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = CheckoutInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            with transaction.atomic():
                cart = Cart.objects.filter(user=request.user).first()
                if not cart:
                    return Response({'detail': 'Your cart is empty.'}, status=status.HTTP_400_BAD_REQUEST)

                cart_items = list(cart.items.select_related('product').order_by('id'))
                if not cart_items:
                    return Response({'detail': 'Your cart is empty.'}, status=status.HTTP_400_BAD_REQUEST)

                product_ids = [ci.product_id for ci in cart_items]
                locked_products = {
                    p.id: p
                    for p in Product.objects.select_for_update().filter(id__in=product_ids)
                }

                subtotal = Decimal('0.00')
                order_items_to_create = []
                for ci in cart_items:
                    product = locked_products.get(ci.product_id)
                    if not product or not product.is_active:
                        return Response(
                            {'detail': f'{ci.product.name} is no longer available.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if product.stock_quantity < ci.quantity:
                        return Response(
                            {
                                'detail': (
                                    f'Insufficient stock for {product.name}. '
                                    f'Requested {ci.quantity}, available {product.stock_quantity}.'
                                )
                            },
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    final_unit = product.discounted_price
                    line_total = final_unit * ci.quantity
                    subtotal += line_total
                    order_items_to_create.append(
                        OrderItem(
                            product=product,
                            product_name=product.name,
                            product_sku=product.sku,
                            unit_price=product.price,
                            discount_percent=product.discount_percent,
                            final_unit_price=final_unit,
                            quantity=ci.quantity,
                            line_total=line_total,
                        )
                    )

                coupon = None
                discount_amount = Decimal('0.00')
                coupon_code = data.get('coupon_code', '').strip().upper()
                if coupon_code:
                    coupon = Coupon.objects.select_for_update().filter(code=coupon_code).first()
                    if not coupon:
                        return Response({'detail': 'Invalid coupon code.'}, status=status.HTTP_400_BAD_REQUEST)
                    valid, msg = coupon.is_valid_now(subtotal)
                    if not valid:
                        return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
                    discount_amount = coupon.calculate_discount(subtotal)

                discounted_subtotal = max(Decimal('0.00'), subtotal - discount_amount)
                threshold = Decimal(str(settings.FREE_SHIPPING_THRESHOLD))
                shipping_charge = (
                    Decimal('0.00')
                    if discounted_subtotal >= threshold
                    else Decimal(str(settings.STANDARD_SHIPPING_CHARGE))
                )
                total_amount = (discounted_subtotal + shipping_charge).quantize(Decimal('0.01'))

                order = Order.objects.create(
                    user=request.user,
                    shipping_full_name=data['shipping_full_name'],
                    shipping_phone=data['shipping_phone'],
                    shipping_email=data['shipping_email'],
                    shipping_address_line1=data['shipping_address_line1'],
                    shipping_address_line2=data.get('shipping_address_line2', ''),
                    shipping_city=data['shipping_city'],
                    shipping_state=data['shipping_state'],
                    shipping_postal_code=data['shipping_postal_code'],
                    shipping_country=data.get('shipping_country', 'India'),
                    subtotal=subtotal,
                    discount_amount=discount_amount,
                    shipping_charge=shipping_charge,
                    total_amount=total_amount,
                    coupon=coupon,
                    coupon_code=coupon.code if coupon else '',
                    notes=data.get('notes', ''),
                )

                for item in order_items_to_create:
                    item.order = order
                OrderItem.objects.bulk_create(order_items_to_create)

                if data.get('save_address'):
                    Address.objects.create(
                        user=request.user,
                        full_name=data['shipping_full_name'],
                        phone=data['shipping_phone'],
                        address_line1=data['shipping_address_line1'],
                        address_line2=data.get('shipping_address_line2', ''),
                        city=data['shipping_city'],
                        state=data['shipping_state'],
                        postal_code=data['shipping_postal_code'],
                        country=data.get('shipping_country', 'India'),
                        is_default=not Address.objects.filter(user=request.user).exists(),
                    )

                razorpay_payload = create_razorpay_order_for_order(order)

        except RazorpayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception as exc:
            return Response(
                {'detail': f'Unable to initiate checkout payment: {str(exc)}'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        order.refresh_from_db()
        return Response(
            {
                'order': OrderSerializer(order, context={'request': request}).data,
                'razorpay': razorpay_payload,
            },
            status=status.HTTP_201_CREATED,
        )


class CustomerOrderListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = OrderSerializer

    def get_queryset(self):
        return (
            Order.objects.filter(user=self.request.user)
            .prefetch_related('items__product__images')
            .select_related('payment')
        )


class CustomerOrderDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = OrderSerializer
    lookup_field = 'order_number'

    def get_queryset(self):
        qs = Order.objects.prefetch_related('items__product__images').select_related('payment')
        if self.request.user.is_store_owner:
            return qs
        return qs.filter(user=self.request.user)


class OrderCancelView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, order_number):
        qs = Order.objects.select_for_update()
        order = get_object_or_404(qs, order_number=order_number)
        if order.user != request.user and not request.user.is_store_owner:
            return Response({'detail': 'Not authorized to cancel this order.'}, status=status.HTTP_403_FORBIDDEN)

        if not order.is_cancellable:
            return Response(
                {'detail': f'Orders in "{order.get_status_display()}" status cannot be cancelled.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.inventory_deducted:
            items = list(order.items.select_related('product'))
            locked_products = {
                p.id: p
                for p in Product.objects.select_for_update().filter(id__in=[i.product_id for i in items])
            }
            for item in items:
                product = locked_products[item.product_id]
                prev_stock = product.stock_quantity
                product.stock_quantity = prev_stock + item.quantity
                product.sold_count = max(0, product.sold_count - item.quantity)
                product.save(update_fields=['stock_quantity', 'sold_count', 'updated_at'])
                InventoryTransaction.objects.create(
                    product=product,
                    transaction_type=InventoryTransaction.TYPE_CANCEL_RESTORE,
                    quantity_change=item.quantity,
                    previous_stock=prev_stock,
                    new_stock=product.stock_quantity,
                    reference_order=order.order_number,
                    note=f'Stock restored on cancellation of {order.order_number}',
                    created_by=request.user,
                )
            order.inventory_deducted = False

        if order.payment_status == Order.PAYMENT_PAID:
            order.payment_status = Order.PAYMENT_REFUNDED
            if hasattr(order, 'payment'):
                order.payment.status = 'REFUNDED'
                order.payment.save(update_fields=['status', 'updated_at'])

        order.status = Order.STATUS_CANCELLED
        order.save()
        return Response(OrderSerializer(order, context={'request': request}).data)


class OrderInvoiceDownloadView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, order_number):
        order = get_object_or_404(
            Order.objects.prefetch_related('items'),
            order_number=order_number,
        )
        if order.user != request.user and not request.user.is_store_owner:
            return Response({'detail': 'Not authorized to download this invoice.'}, status=status.HTTP_403_FORBIDDEN)

        pdf_bytes = build_invoice_pdf(order)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="ElectroNova-Invoice-{order.order_number}.pdf"'
        return response


class OwnerOrderStatusUpdateView(APIView):
    permission_classes = [IsStoreOwner]

    @transaction.atomic
    def patch(self, request, order_number):
        order = get_object_or_404(Order.objects.select_for_update(), order_number=order_number)
        new_status = request.data.get('status')
        valid_statuses = {choice[0] for choice in Order.ORDER_STATUS_CHOICES}
        if new_status and new_status not in valid_statuses:
            return Response({'detail': 'Invalid order status.'}, status=status.HTTP_400_BAD_REQUEST)

        if new_status == Order.STATUS_CANCELLED and order.status != Order.STATUS_CANCELLED:
            if order.inventory_deducted:
                items = list(order.items.all())
                locked_products = {
                    p.id: p
                    for p in Product.objects.select_for_update().filter(id__in=[i.product_id for i in items])
                }
                for item in items:
                    product = locked_products[item.product_id]
                    prev = product.stock_quantity
                    product.stock_quantity = prev + item.quantity
                    product.sold_count = max(0, product.sold_count - item.quantity)
                    product.save(update_fields=['stock_quantity', 'sold_count', 'updated_at'])
                    InventoryTransaction.objects.create(
                        product=product,
                        transaction_type=InventoryTransaction.TYPE_CANCEL_RESTORE,
                        quantity_change=item.quantity,
                        previous_stock=prev,
                        new_stock=product.stock_quantity,
                        reference_order=order.order_number,
                        note=f'Stock restored by owner on cancellation of {order.order_number}',
                        created_by=request.user,
                    )
                order.inventory_deducted = False

        if new_status:
            order.status = new_status
        if 'tracking_number' in request.data:
            order.tracking_number = request.data['tracking_number']
        if 'carrier' in request.data:
            order.carrier = request.data['carrier']
        if 'estimated_delivery' in request.data:
            order.estimated_delivery = request.data['estimated_delivery'] or None

        order.save()
        return Response(OrderSerializer(order, context={'request': request}).data)

from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.models import Address
from accounts.permissions import IsStoreOwner
from cart.models import Cart
from coupons.models import Coupon
from dashboard.models import log_admin_action
from engagement.models import GiftCard, LoyaltyAccount, Notification
from engagement.tasks import send_transactional_email_task
from payments.razorpay_service import RazorpayNotConfiguredError, create_razorpay_order_for_order
from products.models import InventoryTransaction, Product, ProductVariant
from .invoice import build_invoice_pdf
from .models import Order, OrderItem, ReturnRequest, ShipmentEvent
from .serializers import CheckoutInputSerializer, OrderSerializer, ReturnRequestSerializer


def _authorize_order_access(request, order: Order):
    if request.user.is_authenticated and (order.user_id == request.user.id or request.user.is_store_owner):
        return
    token = (request.query_params.get('token') or request.data.get('guest_token') or '').strip()
    if token and str(order.guest_access_token) == token:
        return
    raise PermissionDenied('Not authorized to access this order.')


class CheckoutCreateOrderView(APIView):
    """
    Validate cart (or guest items), compute prices strictly server-side,
    create a PENDING_PAYMENT order, and initiate a Razorpay order.
    """

    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'checkout'

    def post(self, request):
        serializer = CheckoutInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        explicit_items = data.get('items')

        try:
            with transaction.atomic():
                requested_lines = []
                if explicit_items:
                    for entry in explicit_items:
                        requested_lines.append((entry['product_id'], entry['quantity'], entry.get('variant_id')))
                elif request.user.is_authenticated:
                    cart = Cart.objects.filter(user=request.user).first()
                    if not cart:
                        return Response({'detail': 'Your cart is empty.'}, status=status.HTTP_400_BAD_REQUEST)
                    for ci in cart.items.order_by('id'):
                        requested_lines.append((ci.product_id, ci.quantity, None))
                else:
                    return Response(
                        {'detail': 'Guest checkout requires an items list.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if not requested_lines:
                    return Response({'detail': 'Your cart is empty.'}, status=status.HTTP_400_BAD_REQUEST)

                product_ids = [pid for pid, _, _ in requested_lines]
                locked_products = {
                    p.id: p for p in Product.objects.select_for_update().filter(id__in=product_ids)
                }

                subtotal = Decimal('0.00')
                has_preorder = False
                order_items_to_create = []
                for pid, qty, variant_id in requested_lines:
                    product = locked_products.get(pid)
                    if not product or not product.is_active:
                        return Response(
                            {'detail': 'One of the selected products is no longer available.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if product.is_preorder:
                        has_preorder = True
                        if qty > product.preorder_limit:
                            return Response(
                                {'detail': f'Pre-order limit is {product.preorder_limit} unit(s) for {product.name}.'},
                                status=status.HTTP_400_BAD_REQUEST,
                            )
                    elif product.stock_quantity < qty:
                        return Response(
                            {
                                'detail': (
                                    f'Insufficient stock for {product.name}. '
                                    f'Requested {qty}, available {product.stock_quantity}.'
                                )
                            },
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    variant_name = ''
                    sku = product.sku
                    final_unit = product.discounted_price
                    if variant_id:
                        variant = ProductVariant.objects.filter(
                            pk=variant_id, product=product, is_active=True
                        ).first()
                        if not variant:
                            return Response({'detail': 'Selected product variant is invalid.'}, status=status.HTTP_400_BAD_REQUEST)
                        variant_name = variant.name
                        sku = variant.sku
                        final_unit = variant.effective_price

                    line_total = final_unit * qty
                    subtotal += line_total
                    order_items_to_create.append(
                        OrderItem(
                            product=product,
                            product_name=product.name,
                            variant_name=variant_name,
                            product_sku=sku,
                            unit_price=product.price,
                            discount_percent=product.discount_percent,
                            final_unit_price=final_unit,
                            quantity=qty,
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

                # Apply Loyalty Points (1 pt = INR 1) & Gift Card cleanly leaving >= INR 1 for Razorpay
                loyalty_points_used = 0
                loyalty_discount = Decimal('0.00')
                req_points = int(data.get('redeem_points') or 0)
                if req_points > 0 and request.user.is_authenticated:
                    loyalty_acc = LoyaltyAccount.objects.select_for_update().filter(user=request.user).first()
                    if not loyalty_acc or loyalty_acc.points_balance < req_points:
                        return Response({'detail': 'Insufficient loyalty points balance.'}, status=status.HTTP_400_BAD_REQUEST)
                    max_redeemable = max(0, int(discounted_subtotal - Decimal('1.00')))
                    loyalty_points_used = min(req_points, max_redeemable)
                    loyalty_discount = Decimal(str(loyalty_points_used)).quantize(Decimal('0.01'))

                after_loyalty = max(Decimal('0.00'), discounted_subtotal - loyalty_discount)

                gift_card_code = (data.get('gift_card_code') or '').strip().upper()
                gift_card_discount = Decimal('0.00')
                if gift_card_code:
                    gc = GiftCard.objects.select_for_update().filter(code=gift_card_code, is_active=True).first()
                    if not gc or gc.current_balance <= Decimal('0.00'):
                        return Response({'detail': 'Invalid or empty gift card code.'}, status=status.HTTP_400_BAD_REQUEST)
                    max_gc = max(Decimal('0.00'), after_loyalty - Decimal('1.00'))
                    gift_card_discount = min(gc.current_balance, max_gc).quantize(Decimal('0.01'))

                after_all_discounts = max(Decimal('0.00'), after_loyalty - gift_card_discount)

                threshold = Decimal(str(settings.FREE_SHIPPING_THRESHOLD))
                shipping_charge = (
                    Decimal('0.00')
                    if discounted_subtotal >= threshold
                    else Decimal(str(settings.STANDARD_SHIPPING_CHARGE))
                )
                total_amount = (after_all_discounts + shipping_charge).quantize(Decimal('0.01'))

                order_user = request.user if request.user.is_authenticated else None
                order = Order.objects.create(
                    user=order_user,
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
                    loyalty_points_used=loyalty_points_used,
                    loyalty_discount=loyalty_discount,
                    gift_card_code=gift_card_code if gift_card_discount > 0 else '',
                    gift_card_discount=gift_card_discount,
                    shipping_charge=shipping_charge,
                    total_amount=total_amount,
                    is_preorder=has_preorder,
                    coupon=coupon,
                    coupon_code=coupon.code if coupon else '',
                    notes=data.get('notes', ''),
                )

                for item in order_items_to_create:
                    item.order = order
                OrderItem.objects.bulk_create(order_items_to_create)

                if order_user and data.get('save_address'):
                    Address.objects.create(
                        user=order_user,
                        full_name=data['shipping_full_name'],
                        phone=data['shipping_phone'],
                        address_line1=data['shipping_address_line1'],
                        address_line2=data.get('shipping_address_line2', ''),
                        city=data['shipping_city'],
                        state=data['shipping_state'],
                        postal_code=data['shipping_postal_code'],
                        country=data.get('shipping_country', 'India'),
                        is_default=not Address.objects.filter(user=order_user).exists(),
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
                'guest_token': str(order.guest_access_token),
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
            .prefetch_related('items__product__images', 'return_requests')
            .select_related('payment')
        )


class CustomerOrderDetailView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, order_number):
        order = get_object_or_404(
            Order.objects.prefetch_related('items__product__images', 'return_requests').select_related('payment'),
            order_number=order_number,
        )
        _authorize_order_access(request, order)
        return Response(OrderSerializer(order, context={'request': request}).data)


class OrderCancelView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request, order_number):
        order = get_object_or_404(Order.objects.select_for_update(), order_number=order_number)
        _authorize_order_access(request, order)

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
                    created_by=request.user if request.user.is_authenticated else None,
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
    permission_classes = [permissions.AllowAny]

    def get(self, request, order_number):
        order = get_object_or_404(Order.objects.prefetch_related('items'), order_number=order_number)
        _authorize_order_access(request, order)

        pdf_bytes = build_invoice_pdf(order)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="ElectroNova-Invoice-{order.order_number}.pdf"'
        return response


class OrderReturnRequestView(APIView):
    """Submit a return & refund request for a delivered order."""

    permission_classes = [permissions.AllowAny]

    def post(self, request, order_number):
        order = get_object_or_404(Order, order_number=order_number)
        _authorize_order_access(request, order)

        if order.status != Order.STATUS_DELIVERED:
            return Response(
                {'detail': 'Return requests are only eligible for delivered orders.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if order.return_requests.filter(status__in=[ReturnRequest.STATUS_REQUESTED, ReturnRequest.STATUS_APPROVED]).exists():
            return Response(
                {'detail': 'An active return request already exists for this order.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'Please provide a reason for the return request.'}, status=status.HTTP_400_BAD_REQUEST)

        rr = ReturnRequest.objects.create(
            order=order,
            user=request.user if request.user.is_authenticated else None,
            reason=reason,
        )
        return Response(ReturnRequestSerializer(rr).data, status=status.HTTP_201_CREATED)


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
        if new_status:
            ShipmentEvent.objects.create(
                order=order,
                status=new_status,
                location=request.data.get('location', 'ElectroNova Logistics Hub'),
                description=f'Order updated to {order.get_status_display()}'
                + (f' via {order.carrier} ({order.tracking_number})' if order.tracking_number else ''),
            )
            if order.user_id:
                Notification.objects.create(
                    user=order.user,
                    title=f'Order {order.order_number}: {order.get_status_display()}',
                    message=(
                        f'Your order {order.order_number} is now {order.get_status_display()}.'
                        + (f' Tracking: {order.tracking_number}' if order.tracking_number else '')
                    ),
                    category='DELIVERY',
                    link=f'/orders/{order.order_number}',
                )
            transaction.on_commit(
                lambda: send_transactional_email_task.delay(
                    f'ElectroNova Update ({order.order_number}): {order.get_status_display()}',
                    f'Hi {order.shipping_full_name},\n\nYour order {order.order_number} status is now: {order.get_status_display()}.\n'
                    f'Carrier: {order.carrier or "TBD"}\nTracking #: {order.tracking_number or "Pending"}',
                    order.shipping_email,
                )
            )
        log_admin_action(
            request.user,
            'ORDER_STATUS_UPDATED',
            'Order',
            order.order_number,
            {'status': order.status, 'tracking_number': order.tracking_number, 'carrier': order.carrier},
        )
        return Response(OrderSerializer(order, context={'request': request}).data)


class CustomerInvoiceListView(APIView):
    """Invoice history listing all paid/issued orders for the authenticated customer."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        orders = Order.objects.filter(user=request.user).exclude(status=Order.STATUS_FAILED).order_by('-created_at')
        return Response([
            {
                'order_number': o.order_number,
                'created_at': o.created_at,
                'total_amount': str(o.total_amount),
                'payment_status': o.payment_status_display,
                'status': o.status_display,
                'invoice_url': f'/api/orders/{o.order_number}/invoice/',
            }
            for o in orders
        ])

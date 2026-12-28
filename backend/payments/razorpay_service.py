import logging
from datetime import timedelta
from decimal import Decimal
import razorpay
from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from cart.models import Cart
from coupons.models import Coupon
from orders.models import Order
from products.models import InventoryTransaction, Product
from .models import Payment

logger = logging.getLogger(__name__)


class RazorpayNotConfiguredError(Exception):
    """Raised when Razorpay test credentials are not present in environment variables."""


class InsufficientStockOnVerifyError(Exception):
    """Raised if stock became insufficient before payment confirmation."""


def get_razorpay_client():
    key_id = (settings.RAZORPAY_KEY_ID or '').strip()
    key_secret = (settings.RAZORPAY_KEY_SECRET or '').strip()
    if not key_id or not key_secret:
        raise RazorpayNotConfiguredError(
            'Razorpay TEST MODE keys (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured in backend/.env.'
        )
    return razorpay.Client(auth=(key_id, key_secret))


def create_razorpay_order_for_order(order: Order) -> dict:
    """Create a Razorpay order via SDK and persist the Payment record."""
    client = get_razorpay_client()
    amount_paise = int((order.total_amount * Decimal('100')).quantize(Decimal('1')))
    rzp_order = client.order.create(
        {
            'amount': amount_paise,
            'currency': 'INR',
            'receipt': order.order_number,
            'payment_capture': 1,
            'notes': {
                'order_number': order.order_number,
                'customer_email': order.shipping_email,
            },
        }
    )

    Payment.objects.update_or_create(
        order=order,
        defaults={
            'user': order.user,
            'provider': 'RAZORPAY',
            'razorpay_order_id': rzp_order['id'],
            'razorpay_payment_id': None,
            'razorpay_signature': None,
            'amount': order.total_amount,
            'currency': 'INR',
            'status': Payment.STATUS_CREATED,
            'error_code': '',
            'error_description': '',
        },
    )

    return {
        'order_id': rzp_order['id'],
        'key_id': settings.RAZORPAY_KEY_ID,
        'amount_paise': amount_paise,
        'currency': 'INR',
        'name': 'ElectroNova',
        'description': f'Order {order.order_number}',
        'prefill': {
            'name': order.shipping_full_name,
            'email': order.shipping_email,
            'contact': order.shipping_phone,
        },
    }


def _send_order_confirmation_email(order: Order):
    try:
        items_text = '\n'.join(
            f'- {i.product_name} ({i.quantity}x): INR {i.line_total:,.2f}' for i in order.items.all()
        )
        est = order.estimated_delivery.strftime('%d %b %Y') if order.estimated_delivery else '3-5 business days'
        send_mail(
            subject=f'ElectroNova Order Confirmed: {order.order_number}',
            message=(
                f'Hi {order.shipping_full_name},\n\n'
                f'Your ElectroNova order {order.order_number} is confirmed!\n'
                f'Total Paid: INR {order.total_amount:,.2f}\n'
                f'Estimated Delivery: {est}\n\n'
                f'Items:\n{items_text}\n\n'
                f'Thank you for choosing ElectroNova.'
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[order.shipping_email],
            fail_silently=True,
        )
    except Exception as exc:
        logger.warning('Order confirmation email failed for %s: %s', order.order_number, exc)


@transaction.atomic
def finalize_paid_order(
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str | None = None,
    actor=None,
) -> tuple[Order, bool]:
    """
    Idempotently confirm an order and deduct inventory safely inside a DB transaction.
    Returns (order, already_processed).
    """
    payment = Payment.objects.select_for_update().select_related('order').get(
        razorpay_order_id=razorpay_order_id
    )
    order = Order.objects.select_for_update().get(pk=payment.order_id)

    if payment.status == Payment.STATUS_CAPTURED and order.payment_status == Order.PAYMENT_PAID and order.inventory_deducted:
        return order, True

    items = list(order.items.order_by('product_id'))
    product_ids = [item.product_id for item in items]
    locked_products = {
        p.id: p for p in Product.objects.select_for_update().filter(id__in=product_ids)
    }

    if not order.inventory_deducted:
        for item in items:
            product = locked_products[item.product_id]
            if product.stock_quantity < item.quantity:
                raise InsufficientStockOnVerifyError(
                    f'Insufficient stock for {product.name} during confirmation.'
                )

        for item in items:
            product = locked_products[item.product_id]
            prev_stock = product.stock_quantity
            product.stock_quantity = prev_stock - item.quantity
            product.sold_count += item.quantity
            product.save(update_fields=['stock_quantity', 'sold_count', 'updated_at'])

            InventoryTransaction.objects.create(
                product=product,
                transaction_type=InventoryTransaction.TYPE_SALE,
                quantity_change=-item.quantity,
                previous_stock=prev_stock,
                new_stock=product.stock_quantity,
                reference_order=order.order_number,
                note=f'Verified payment {razorpay_payment_id} for {order.order_number}',
                created_by=actor or order.user,
            )

        order.inventory_deducted = True

    if order.coupon_id:
        coupon = Coupon.objects.select_for_update().filter(pk=order.coupon_id).first()
        if coupon:
            coupon.used_count += 1
            coupon.save(update_fields=['used_count', 'updated_at'])

    payment.razorpay_payment_id = razorpay_payment_id
    if razorpay_signature:
        payment.razorpay_signature = razorpay_signature
    payment.status = Payment.STATUS_CAPTURED
    payment.error_code = ''
    payment.error_description = ''
    payment.verified_at = timezone.now()
    payment.save()

    order.payment_status = Order.PAYMENT_PAID
    if order.status in (Order.STATUS_PENDING_PAYMENT, Order.STATUS_FAILED):
        order.status = Order.STATUS_CONFIRMED
    if not order.estimated_delivery:
        order.estimated_delivery = (timezone.now() + timedelta(days=4)).date()
    order.save()

    if order.user_id:
        cart = Cart.objects.filter(user_id=order.user_id).first()
        if cart:
            cart.items.all().delete()

    transaction.on_commit(lambda: _send_order_confirmation_email(order))
    return order, False


@transaction.atomic
def mark_payment_failed(
    razorpay_order_id: str,
    error_code: str = '',
    error_description: str = '',
    razorpay_payment_id: str | None = None,
) -> Order | None:
    """Safely record payment failure without affecting already-paid orders."""
    payment = Payment.objects.select_for_update().filter(razorpay_order_id=razorpay_order_id).first()
    if not payment:
        return None
    order = Order.objects.select_for_update().get(pk=payment.order_id)

    if payment.status == Payment.STATUS_CAPTURED or order.payment_status == Order.PAYMENT_PAID:
        return order

    payment.status = Payment.STATUS_FAILED
    if razorpay_payment_id:
        payment.razorpay_payment_id = razorpay_payment_id
    payment.error_code = (error_code or '')[:100]
    payment.error_description = error_description or 'Payment failed or cancelled by customer.'
    payment.save()

    order.payment_status = Order.PAYMENT_FAILED
    if order.status == Order.STATUS_PENDING_PAYMENT:
        order.status = Order.STATUS_FAILED
    order.save()
    return order

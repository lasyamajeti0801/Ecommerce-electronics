import hashlib
import json
from django.conf import settings
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from razorpay.errors import SignatureVerificationError
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from orders.models import Order
from orders.serializers import OrderSerializer
from products.models import Product
from .models import Payment, WebhookEvent
from .razorpay_service import (
    InsufficientStockOnVerifyError,
    RazorpayNotConfiguredError,
    create_razorpay_order_for_order,
    finalize_paid_order,
    get_razorpay_client,
    mark_payment_failed,
)


def _get_authorized_payment(request, razorpay_order_id: str) -> Payment:
    payment = get_object_or_404(Payment.objects.select_related('order'), razorpay_order_id=razorpay_order_id)
    if request.user.is_authenticated and (payment.user_id == request.user.id or request.user.is_store_owner):
        return payment
    guest_token = (request.data.get('guest_token') or request.query_params.get('token') or '').strip()
    if guest_token and str(payment.order.guest_access_token) == guest_token:
        return payment
    from rest_framework.exceptions import PermissionDenied
    raise PermissionDenied('Not authorized to access this payment.')


class VerifyPaymentView(APIView):
    """Verify Razorpay Checkout payment signature server-side before confirming order."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        razorpay_order_id = request.data.get('razorpay_order_id', '').strip()
        razorpay_payment_id = request.data.get('razorpay_payment_id', '').strip()
        razorpay_signature = request.data.get('razorpay_signature', '').strip()

        if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
            return Response(
                {'detail': 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment = _get_authorized_payment(request, razorpay_order_id)

        try:
            client = get_razorpay_client()
            client.utility.verify_payment_signature(
                {
                    'razorpay_order_id': razorpay_order_id,
                    'razorpay_payment_id': razorpay_payment_id,
                    'razorpay_signature': razorpay_signature,
                }
            )
        except RazorpayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except SignatureVerificationError:
            mark_payment_failed(
                razorpay_order_id=razorpay_order_id,
                error_code='SIGNATURE_VERIFICATION_FAILED',
                error_description='Payment signature verification failed.',
                razorpay_payment_id=razorpay_payment_id,
            )
            return Response(
                {'detail': 'Invalid Razorpay payment signature.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            actor = request.user if request.user.is_authenticated else None
            order, already_processed = finalize_paid_order(
                razorpay_order_id=razorpay_order_id,
                razorpay_payment_id=razorpay_payment_id,
                razorpay_signature=razorpay_signature,
                actor=actor,
            )
        except InsufficientStockOnVerifyError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            {
                'verified': True,
                'already_processed': already_processed,
                'order': OrderSerializer(order, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class PaymentFailureView(APIView):
    """Handle Razorpay Checkout failure or modal abandonment."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        razorpay_order_id = (request.data.get('razorpay_order_id') or '').strip()
        if not razorpay_order_id:
            return Response({'detail': 'razorpay_order_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        payment = _get_authorized_payment(request, razorpay_order_id)
        order = mark_payment_failed(
            razorpay_order_id=payment.razorpay_order_id,
            error_code=request.data.get('error_code', ''),
            error_description=request.data.get('error_description', 'Payment failed or was cancelled.'),
            razorpay_payment_id=request.data.get('razorpay_payment_id'),
        )
        return Response(
            {
                'recorded': True,
                'order': OrderSerializer(order, context={'request': request}).data,
            }
        )


class RetryOrderPaymentView(APIView):
    """Re-initiate Razorpay Checkout for a pending/failed order owned by the user or guest token."""

    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request, order_number):
        order = get_object_or_404(Order.objects.select_for_update(), order_number=order_number)
        guest_token = (request.data.get('guest_token') or request.query_params.get('token') or '').strip()
        is_owner_user = request.user.is_authenticated and (order.user_id == request.user.id or request.user.is_store_owner)
        if not is_owner_user and not (guest_token and str(order.guest_access_token) == guest_token):
            return Response({'detail': 'Not authorized to pay for this order.'}, status=status.HTTP_403_FORBIDDEN)

        if order.payment_status == Order.PAYMENT_PAID:
            return Response({'detail': 'This order is already paid.'}, status=status.HTTP_400_BAD_REQUEST)
        if order.status == Order.STATUS_CANCELLED:
            return Response({'detail': 'Cancelled orders cannot be paid.'}, status=status.HTTP_400_BAD_REQUEST)

        items = list(order.items.all())
        locked_products = {
            p.id: p for p in Product.objects.select_for_update().filter(id__in=[i.product_id for i in items])
        }
        for item in items:
            product = locked_products[item.product_id]
            if not product.is_active or product.stock_quantity < item.quantity:
                return Response(
                    {'detail': f'{product.name} does not have enough stock to retry this order.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        try:
            razorpay_payload = create_razorpay_order_for_order(order)
        except RazorpayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        order.status = Order.STATUS_PENDING_PAYMENT
        order.payment_status = Order.PAYMENT_PENDING
        order.save(update_fields=['status', 'payment_status', 'updated_at'])

        return Response(
            {
                'order': OrderSerializer(order, context={'request': request}).data,
                'razorpay': razorpay_payload,
            }
        )


@method_decorator(csrf_exempt, name='dispatch')
class RazorpayWebhookView(APIView):
    """
    Razorpay server-to-server webhook handler with signature verification
    and idempotent event deduplication.
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        webhook_secret = (settings.RAZORPAY_WEBHOOK_SECRET or '').strip()
        if not webhook_secret:
            return Response(
                {'detail': 'RAZORPAY_WEBHOOK_SECRET is not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        signature = request.headers.get('X-Razorpay-Signature', '')
        raw_body = request.body.decode('utf-8')
        if not signature:
            return Response({'detail': 'Missing X-Razorpay-Signature header.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            client = get_razorpay_client()
            client.utility.verify_webhook_signature(raw_body, signature, webhook_secret)
        except RazorpayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except SignatureVerificationError:
            return Response({'detail': 'Invalid webhook signature.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = json.loads(raw_body)
        except json.JSONDecodeError:
            return Response({'detail': 'Invalid JSON payload.'}, status=status.HTTP_400_BAD_REQUEST)

        event_type = payload.get('event', '')
        payment_entity = payload.get('payload', {}).get('payment', {}).get('entity', {})
        order_entity = payload.get('payload', {}).get('order', {}).get('entity', {})

        razorpay_order_id = payment_entity.get('order_id') or order_entity.get('id', '')
        razorpay_payment_id = payment_entity.get('id', '')
        event_id = request.headers.get('X-Razorpay-Event-Id') or hashlib.sha256(
            f'{event_type}:{razorpay_order_id}:{razorpay_payment_id}'.encode('utf-8')
        ).hexdigest()

        try:
            with transaction.atomic():
                webhook_event = WebhookEvent.objects.create(
                    event_id=event_id,
                    event_type=event_type,
                    razorpay_order_id=razorpay_order_id,
                    razorpay_payment_id=razorpay_payment_id,
                    payload=payload,
                    processed=False,
                )
        except IntegrityError:
            return Response({'status': 'duplicate_ignored'}, status=status.HTTP_200_OK)

        if event_type in ('payment.captured', 'order.paid') and razorpay_order_id:
            if Payment.objects.filter(razorpay_order_id=razorpay_order_id).exists():
                try:
                    finalize_paid_order(
                        razorpay_order_id=razorpay_order_id,
                        razorpay_payment_id=razorpay_payment_id or 'webhook_captured',
                    )
                except InsufficientStockOnVerifyError:
                    return Response({'status': 'stock_conflict'}, status=status.HTTP_409_CONFLICT)

        elif event_type == 'payment.failed' and razorpay_order_id:
            mark_payment_failed(
                razorpay_order_id=razorpay_order_id,
                error_code=payment_entity.get('error_code', ''),
                error_description=payment_entity.get('error_description', 'Payment failed via webhook.'),
                razorpay_payment_id=razorpay_payment_id,
            )

        webhook_event.processed = True
        webhook_event.save(update_fields=['processed'])
        return Response({'status': 'processed', 'event_id': event_id}, status=status.HTTP_200_OK)

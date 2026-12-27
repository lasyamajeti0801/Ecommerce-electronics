import hashlib
import hmac
import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from cart.models import Cart, CartItem
from categories.models import Brand, Category
from coupons.models import Coupon
from orders.models import Order
from payments.models import WebhookEvent
from products.models import InventoryTransaction, Product


@override_settings(
    RAZORPAY_KEY_ID='rzp_test_unit_key',
    RAZORPAY_KEY_SECRET='unit_test_secret_123456',
    RAZORPAY_WEBHOOK_SECRET='unit_webhook_secret_789',
)
class CheckoutAndRazorpayPaymentTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            email='buyer@electronova.test',
            username='buyer_test',
            password='Password@123',
        )
        self.category = Category.objects.create(name='Smartphones', slug='smartphones')
        self.brand = Brand.objects.create(name='Apple', slug='apple')
        self.product = Product.objects.create(
            name='ElectroPhone X1',
            sku='EP-X1-001',
            category=self.category,
            brand=self.brand,
            description='Flagship test phone',
            price=Decimal('50000.00'),
            discount_percent=Decimal('10.00'),  # discounted = 45000.00
            stock_quantity=10,
        )
        self.coupon = Coupon.objects.create(
            code='TEST500',
            description='Flat 500 off',
            discount_type=Coupon.TYPE_FIXED,
            discount_value=Decimal('500.00'),
            min_order_amount=Decimal('1000.00'),
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=10),
            usage_limit=50,
            is_active=True,
        )
        self.cart = Cart.objects.create(user=self.customer)
        CartItem.objects.create(cart=self.cart, product=self.product, quantity=2)

    def _auth_customer(self):
        self.client.force_authenticate(user=self.customer)

    def _sign_payment(self, rzp_order_id, rzp_payment_id, secret='unit_test_secret_123456'):
        msg = f'{rzp_order_id}|{rzp_payment_id}'.encode('utf-8')
        return hmac.new(secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()

    def _sign_webhook(self, raw_body: str, secret='unit_webhook_secret_789'):
        return hmac.new(secret.encode('utf-8'), raw_body.encode('utf-8'), hashlib.sha256).hexdigest()

    @patch('razorpay.resources.order.Order.create', return_value={'id': 'order_rzp_test_001', 'amount': 8950000})
    def test_full_razorpay_checkout_verify_and_idempotency(self, _mock_create):
        self._auth_customer()

        # 1. Checkout creates pending order with server-calculated totals (2 * 45000 - 500 = 89500)
        checkout_res = self.client.post(
            reverse('order-checkout'),
            {
                'shipping_full_name': 'Test Buyer',
                'shipping_phone': '9876543210',
                'shipping_email': 'buyer@electronova.test',
                'shipping_address_line1': '123 Cyber Park',
                'shipping_city': 'Bengaluru',
                'shipping_state': 'Karnataka',
                'shipping_postal_code': '560001',
                'coupon_code': 'TEST500',
                'total_amount': '1.00',  # Attempted price tampering must be ignored!
            },
            format='json',
        )
        self.assertEqual(checkout_res.status_code, status.HTTP_201_CREATED)
        order_data = checkout_res.data['order']
        self.assertEqual(Decimal(order_data['total_amount']), Decimal('89500.00'))
        self.assertEqual(order_data['status'], Order.STATUS_PENDING_PAYMENT)
        self.assertEqual(order_data['payment_status'], Order.PAYMENT_PENDING)

        # Stock must NOT be deducted before verified payment
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 10)

        # 2. Verify valid Razorpay signature using real Razorpay Utility HMAC-SHA256
        rzp_order_id = checkout_res.data['razorpay']['order_id']
        rzp_payment_id = 'pay_rzp_test_001'
        signature = self._sign_payment(rzp_order_id, rzp_payment_id)

        verify_res = self.client.post(
            reverse('payment-verify'),
            {
                'razorpay_order_id': rzp_order_id,
                'razorpay_payment_id': rzp_payment_id,
                'razorpay_signature': signature,
            },
            format='json',
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data['verified'])
        self.assertFalse(verify_res.data['already_processed'])
        self.assertEqual(verify_res.data['order']['status'], Order.STATUS_CONFIRMED)
        self.assertEqual(verify_res.data['order']['payment_status'], Order.PAYMENT_PAID)

        # Stock deducted once, cart cleared, inventory transaction recorded
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 8)
        self.assertEqual(self.product.sold_count, 2)
        self.assertEqual(self.cart.items.count(), 0)
        self.assertEqual(InventoryTransaction.objects.filter(product=self.product, transaction_type='SALE').count(), 1)

        # 3. Duplicate verify call must be idempotent (no duplicate stock deduction)
        dup_verify_res = self.client.post(
            reverse('payment-verify'),
            {
                'razorpay_order_id': rzp_order_id,
                'razorpay_payment_id': rzp_payment_id,
                'razorpay_signature': signature,
            },
            format='json',
        )
        self.assertEqual(dup_verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(dup_verify_res.data['already_processed'])
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 8)

        # 4. Invoice PDF downloads successfully
        invoice_res = self.client.get(reverse('order-invoice', kwargs={'order_number': order_data['order_number']}))
        self.assertEqual(invoice_res.status_code, status.HTTP_200_OK)
        self.assertEqual(invoice_res['Content-Type'], 'application/pdf')

    @patch('razorpay.resources.order.Order.create', return_value={'id': 'order_rzp_test_002', 'amount': 9000000})
    def test_invalid_signature_rejects_payment_and_preserves_stock(self, _mock_create):
        self._auth_customer()
        checkout_res = self.client.post(
            reverse('order-checkout'),
            {
                'shipping_full_name': 'Test Buyer',
                'shipping_phone': '9876543210',
                'shipping_email': 'buyer@electronova.test',
                'shipping_address_line1': '123 Cyber Park',
                'shipping_city': 'Bengaluru',
                'shipping_state': 'Karnataka',
                'shipping_postal_code': '560001',
            },
            format='json',
        )
        rzp_order_id = checkout_res.data['razorpay']['order_id']

        bad_res = self.client.post(
            reverse('payment-verify'),
            {
                'razorpay_order_id': rzp_order_id,
                'razorpay_payment_id': 'pay_fake_999',
                'razorpay_signature': 'tampered_invalid_signature',
            },
            format='json',
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 10)
        order = Order.objects.get(order_number=checkout_res.data['order']['order_number'])
        self.assertEqual(order.payment_status, Order.PAYMENT_FAILED)

    @patch('razorpay.resources.order.Order.create', return_value={'id': 'order_rzp_test_003', 'amount': 9000000})
    def test_webhook_verification_and_duplicate_protection(self, _mock_create):
        self._auth_customer()
        checkout_res = self.client.post(
            reverse('order-checkout'),
            {
                'shipping_full_name': 'Webhook Buyer',
                'shipping_phone': '9876543210',
                'shipping_email': 'buyer@electronova.test',
                'shipping_address_line1': '123 Cyber Park',
                'shipping_city': 'Bengaluru',
                'shipping_state': 'Karnataka',
                'shipping_postal_code': '560001',
            },
            format='json',
        )
        rzp_order_id = checkout_res.data['razorpay']['order_id']

        payload = {
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_webhook_003',
                        'order_id': rzp_order_id,
                    }
                }
            },
        }
        raw_body = json.dumps(payload)
        sig = self._sign_webhook(raw_body)

        # Invalid signature rejected by real Razorpay Utility
        self.client.force_authenticate(user=None)
        bad_wh = self.client.post(
            reverse('payment-webhook'),
            data=raw_body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE='wrong_sig',
            HTTP_X_RAZORPAY_EVENT_ID='evt_unique_003',
        )
        self.assertEqual(bad_wh.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid webhook confirms order & deducts stock once
        ok_wh = self.client.post(
            reverse('payment-webhook'),
            data=raw_body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=sig,
            HTTP_X_RAZORPAY_EVENT_ID='evt_unique_003',
        )
        self.assertEqual(ok_wh.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_wh.data['status'], 'processed')

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 8)

        # Duplicate webhook event is safely ignored
        dup_wh = self.client.post(
            reverse('payment-webhook'),
            data=raw_body,
            content_type='application/json',
            HTTP_X_RAZORPAY_SIGNATURE=sig,
            HTTP_X_RAZORPAY_EVENT_ID='evt_unique_003',
        )
        self.assertEqual(dup_wh.status_code, status.HTTP_200_OK)
        self.assertEqual(dup_wh.data['status'], 'duplicate_ignored')
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 8)
        self.assertEqual(WebhookEvent.objects.filter(event_id='evt_unique_003').count(), 1)

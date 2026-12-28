import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core import mail
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from categories.models import Brand, Category
from dashboard.models import AdminAuditLog
from orders.models import Order, OrderItem, ReturnRequest
from products.models import Product, ProductAlert, ProductBundle, ProductBundleItem, ProductVariant
import hashlib
import hmac


@override_settings(
    RAZORPAY_KEY_ID='rzp_test_unit_key',
    RAZORPAY_KEY_SECRET='unit_test_secret_123456',
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
)
class AdvancedFeaturesIntegrationTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            email='owner2@electronova.test',
            username='owner2_test',
            password='Password@123',
            is_owner=True,
            is_staff=True,
        )
        self.customer = User.objects.create_user(
            email='cust2@electronova.test',
            username='cust2_test',
            password='Password@123',
        )
        self.cat = Category.objects.create(name='Laptops', slug='laptops')
        self.brand = Brand.objects.create(name='Apple', slug='apple')
        self.p1 = Product.objects.create(
            name='MacBook Pro M4',
            sku='MBP-M4-1',
            category=self.cat,
            brand=self.brand,
            description='Workstation laptop',
            price=Decimal('200000.00'),
            stock_quantity=10,
            specifications={'CPU': 'M4 Max', 'RAM': '36GB'},
        )
        self.p2 = Product.objects.create(
            name='Studio Display Hub',
            sku='HUB-TB5-1',
            category=self.cat,
            brand=self.brand,
            description='Thunderbolt dock',
            price=Decimal('30000.00'),
            stock_quantity=5,
            specifications={'Ports': 'Thunderbolt 5', 'Power': '140W'},
        )
        self.variant = ProductVariant.objects.create(
            product=self.p1,
            name='64GB / Space Black',
            sku='MBP-M4-64',
            price_delta=Decimal('40000.00'),
            stock_quantity=5,
        )
        self.bundle = ProductBundle.objects.create(
            name='Pro Desk Bundle',
            slug='pro-desk-bundle',
            bundle_discount_percent=Decimal('10.00'),
        )
        ProductBundleItem.objects.create(bundle=self.bundle, product=self.p1, quantity=1)
        ProductBundleItem.objects.create(bundle=self.bundle, product=self.p2, quantity=1)

    def test_autocomplete_compare_qa_alerts_and_bundles(self):
        # Autocomplete
        ac = self.client.get(reverse('product-autocomplete'), {'q': 'MacBook'})
        self.assertEqual(ac.status_code, status.HTTP_200_OK)
        self.assertEqual(len(ac.data['products']), 1)

        # Compare
        cmp_res = self.client.get(reverse('product-compare'), {'slugs': f'{self.p1.slug},{self.p2.slug}'})
        self.assertEqual(cmp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(cmp_res.data['products']), 2)
        self.assertIn('CPU', cmp_res.data['spec_keys'])

        # Product Alert subscription
        alert_res = self.client.post(
            reverse('product-alerts', kwargs={'slug': self.p1.slug}),
            {'email': 'notify@electronova.test', 'alert_type': ProductAlert.TYPE_PRICE_DROP, 'target_price': '180000.00'},
            format='json',
        )
        self.assertEqual(alert_res.status_code, status.HTTP_201_CREATED)

        # Q&A
        self.client.force_authenticate(user=self.customer)
        q_res = self.client.post(
            reverse('product-questions', kwargs={'slug': self.p1.slug}),
            {'question': 'Does it include Thunderbolt 5?'},
            format='json',
        )
        self.assertEqual(q_res.status_code, status.HTTP_201_CREATED)

        self.client.force_authenticate(user=self.owner)
        a_res = self.client.post(
            reverse('product-question-answer', kwargs={'pk': q_res.data['id']}),
            {'answer': 'Yes, three Thunderbolt 5 ports.'},
            format='json',
        )
        self.assertEqual(a_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(a_res.data['is_official'])

        # Bundle add to cart
        self.client.force_authenticate(user=self.customer)
        b_res = self.client.post(reverse('product-bundle-add', kwargs={'slug': self.bundle.slug}))
        self.assertEqual(b_res.status_code, status.HTTP_200_OK)
        self.assertEqual(b_res.data['item_count'], 2)

    def test_wishlist_sharing(self):
        self.client.force_authenticate(user=self.customer)
        self.client.post(reverse('wishlist-add'), {'product_id': self.p1.id}, format='json')
        share = self.client.post(reverse('wishlist-share'), {'is_public': True}, format='json')
        self.assertEqual(share.status_code, status.HTTP_200_OK)
        token = share.data['share_token']

        self.client.force_authenticate(user=None)
        pub = self.client.get(reverse('wishlist-shared', kwargs={'token': token}))
        self.assertEqual(pub.status_code, status.HTTP_200_OK)
        self.assertEqual(len(pub.data['items']), 1)

    @patch('razorpay.resources.order.Order.create', return_value={'id': 'order_guest_001', 'amount': 24000000})
    def test_guest_checkout_confirmation_email_and_return_request(self, _mock_create):
        # Guest checkout with variant
        checkout = self.client.post(
            reverse('order-checkout'),
            {
                'shipping_full_name': 'Guest Buyer',
                'shipping_phone': '9998887776',
                'shipping_email': 'guest@electronova.test',
                'shipping_address_line1': '55 Tech Lane',
                'shipping_city': 'Pune',
                'shipping_state': 'Maharashtra',
                'shipping_postal_code': '411001',
                'items': [{'product_id': self.p1.id, 'quantity': 1, 'variant_id': self.variant.id}],
            },
            format='json',
        )
        self.assertEqual(checkout.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(checkout.data['order']['total_amount']), Decimal('240000.00'))
        guest_token = checkout.data['guest_token']
        rzp_order_id = checkout.data['razorpay']['order_id']
        order_number = checkout.data['order']['order_number']

        sig = hmac.new(
            b'unit_test_secret_123456',
            f'{rzp_order_id}|pay_guest_001'.encode('utf-8'),
            hashlib.sha256,
        ).hexdigest()

        with self.captureOnCommitCallbacks(execute=True):
            verify = self.client.post(
                reverse('payment-verify'),
                {
                    'razorpay_order_id': rzp_order_id,
                    'razorpay_payment_id': 'pay_guest_001',
                    'razorpay_signature': sig,
                    'guest_token': guest_token,
                },
                format='json',
            )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(order_number, mail.outbox[0].subject)

        # Guest cannot view without token, can view with token
        no_tok = self.client.get(reverse('order-detail', kwargs={'order_number': order_number}))
        self.assertEqual(no_tok.status_code, status.HTTP_403_FORBIDDEN)
        with_tok = self.client.get(reverse('order-detail', kwargs={'order_number': order_number}), {'token': guest_token})
        self.assertEqual(with_tok.status_code, status.HTTP_200_OK)

        # Owner marks delivered -> logged in AdminAuditLog -> guest submits return request
        self.client.force_authenticate(user=self.owner)
        upd = self.client.patch(
            reverse('order-status-update', kwargs={'order_number': order_number}),
            {'status': Order.STATUS_DELIVERED},
            format='json',
        )
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertTrue(AdminAuditLog.objects.filter(action='ORDER_STATUS_UPDATED', target_id=order_number).exists())

        self.client.force_authenticate(user=None)
        rr = self.client.post(
            reverse('order-return-request', kwargs={'order_number': order_number}),
            {'reason': 'Display backlight bleed', 'guest_token': guest_token},
            format='json',
        )
        self.assertEqual(rr.status_code, status.HTTP_201_CREATED)

        # Owner exports CSVs
        self.client.force_authenticate(user=self.owner)
        csv_orders = self.client.get(reverse('dashboard-orders-export'))
        self.assertEqual(csv_orders.status_code, status.HTTP_200_OK)
        self.assertEqual(csv_orders['Content-Type'], 'text/csv')
        csv_sales = self.client.get(reverse('dashboard-sales-export'))
        self.assertEqual(csv_sales.status_code, status.HTTP_200_OK)

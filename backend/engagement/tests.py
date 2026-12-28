import hashlib
import hmac
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from categories.models import Brand, Category
from engagement.models import DeliveryZone, GiftCard, LoyaltyAccount, Notification, ReferralCode
from products.models import Product


@override_settings(
    RAZORPAY_KEY_ID='rzp_test_unit_key',
    RAZORPAY_KEY_SECRET='unit_test_secret_123456',
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
)
class EngagementAndAIFeaturesTests(APITestCase):
    def setUp(self):
        self.referrer = User.objects.create_user(
            email='referrer@electronova.test', username='ref_user', password='Password@123'
        )
        self.ref_code = ReferralCode.objects.create(user=self.referrer, code='NOVA-REF999')
        LoyaltyAccount.objects.create(user=self.referrer, points_balance=500, lifetime_earned=500)

        self.cat = Category.objects.create(name='Headphones', slug='headphones')
        self.brand = Brand.objects.create(name='Sony', slug='sony')
        self.product = Product.objects.create(
            name='Sony WH-1000XM5 ANC',
            sku='SN-XM5-1',
            category=self.cat,
            brand=self.brand,
            short_description='Reference ANC wireless headphones',
            description='Industry leading noise cancelling headphones',
            price=Decimal('30000.00'),
            cost_price=Decimal('21000.00'),
            discount_percent=Decimal('10.00'),  # 27000
            stock_quantity=8,
        )
        self.preorder = Product.objects.create(
            name='Sony Alpha Future Preorder',
            sku='SN-PRE-1',
            category=self.cat,
            brand=self.brand,
            short_description='Next-gen preorder hardware',
            description='Preorder test SKU',
            price=Decimal('15000.00'),
            stock_quantity=0,
            is_preorder=True,
            release_date=date.today() + timedelta(days=14),
            preorder_limit=20,
        )
        DeliveryZone.objects.create(
            pin_prefix='560', city='Bengaluru', state='Karnataka', estimated_days=2, express_available=True
        )

    def test_referral_registration_gift_card_warranty_and_pin_checker(self):
        # 1. Register with referral code -> bonus points to both users
        reg = self.client.post(
            reverse('auth-register'),
            {
                'email': 'invited@electronova.test',
                'username': 'invited_user',
                'first_name': 'Invited',
                'last_name': 'Buyer',
                'referral_code': 'NOVA-REF999',
                'password': 'StrongPassword@123',
                'confirm_password': 'StrongPassword@123',
            },
            format='json',
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        token = reg.data['access']
        self.referrer.loyalty.refresh_from_db()
        self.assertEqual(self.referrer.loyalty.points_balance, 750)

        # 2. Personal dashboard & Loyalty check
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        dash = self.client.get(reverse('auth-personal-dashboard'))
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data['stats']['loyalty_points'], 150)

        # 3. Purchase & Validate Gift Card
        gc_res = self.client.post(
            reverse('engagement-gift-cards'),
            {'recipient_email': 'friend@electronova.test', 'amount': '2000', 'message': 'Happy Birthday'},
            format='json',
        )
        self.assertEqual(gc_res.status_code, status.HTTP_201_CREATED)
        gc_code = gc_res.data['code']
        val = self.client.post(reverse('engagement-gift-card-validate'), {'code': gc_code}, format='json')
        self.assertEqual(val.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(val.data['current_balance']), Decimal('2000.00'))

        # 4. Warranty Registration
        w_res = self.client.post(
            reverse('engagement-warranties'),
            {
                'product': self.product.id,
                'serial_number': 'SN-SERIAL-009988',
                'customer_name': 'Invited Buyer',
                'customer_email': 'invited@electronova.test',
                'purchase_date': str(date.today()),
            },
            format='json',
        )
        self.assertEqual(w_res.status_code, status.HTTP_201_CREATED)

        # 5. PIN Code Delivery Checker
        pin = self.client.get(reverse('engagement-delivery-check'), {'pincode': '560038'})
        self.assertEqual(pin.status_code, status.HTTP_200_OK)
        self.assertTrue(pin.data['serviceable'])
        self.assertEqual(pin.data['city'], 'Bengaluru')

    def test_nl_search_ai_assistant_and_emi_calculator(self):
        nl = self.client.get(reverse('product-nl-search'), {'q': 'best Sony headphones under 30000'})
        self.assertEqual(nl.status_code, status.HTTP_200_OK)
        self.assertEqual(nl.data['parsed_intent']['category_slug'], 'headphones')
        self.assertGreaterEqual(nl.data['count'], 1)

        ai = self.client.post(
            reverse('product-ai-assistant'),
            {'message': 'Recommend ANC headphones under 30000'},
            format='json',
        )
        self.assertEqual(ai.status_code, status.HTTP_200_OK)
        self.assertTrue(len(ai.data['products']) >= 1)
        self.assertIn('Sony', ai.data['reply'])

        emi = self.client.get(reverse('product-emi', kwargs={'slug': self.product.slug}))
        self.assertEqual(emi.status_code, status.HTTP_200_OK)
        self.assertEqual(len(emi.data['plans']), 6)

    @patch('razorpay.resources.order.Order.create', return_value={'id': 'order_pre_001', 'amount': 1385000})
    def test_preorder_with_loyalty_and_gift_card_redemption(self, _mock_create):
        user = User.objects.create_user(email='vip@electronova.test', username='vip_u', password='Password@123')
        LoyaltyAccount.objects.create(user=user, points_balance=200, lifetime_earned=200)
        gc = GiftCard.objects.create(
            code='EN-GIFT-TEST1000',
            recipient_email=user.email,
            initial_balance=Decimal('1000.00'),
            current_balance=Decimal('1000.00'),
            expires_at=timezone.now() + timedelta(days=30),
        )

        self.client.force_authenticate(user=user)
        checkout = self.client.post(
            reverse('order-checkout'),
            {
                'shipping_full_name': 'VIP User',
                'shipping_phone': '9876543210',
                'shipping_email': user.email,
                'shipping_address_line1': '100 MG Road',
                'shipping_city': 'Bengaluru',
                'shipping_state': 'Karnataka',
                'shipping_postal_code': '560001',
                'redeem_points': 150,
                'gift_card_code': gc.code,
                'items': [{'product_id': self.preorder.id, 'quantity': 1}],
            },
            format='json',
        )
        self.assertEqual(checkout.status_code, status.HTTP_201_CREATED)
        # 15000 - 150 (loyalty) - 1000 (gift card) = 13850.00
        self.assertEqual(Decimal(checkout.data['order']['total_amount']), Decimal('13850.00'))
        self.assertTrue(checkout.data['order']['is_preorder'])

        rzp_order_id = checkout.data['razorpay']['order_id']
        sig = hmac.new(
            b'unit_test_secret_123456', f'{rzp_order_id}|pay_pre_001'.encode('utf-8'), hashlib.sha256
        ).hexdigest()

        verify = self.client.post(
            reverse('payment-verify'),
            {'razorpay_order_id': rzp_order_id, 'razorpay_payment_id': 'pay_pre_001', 'razorpay_signature': sig},
            format='json',
        )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)

        gc.refresh_from_db()
        self.assertEqual(gc.current_balance, Decimal('0.00'))
        self.assertTrue(Notification.objects.filter(user=user).exists())

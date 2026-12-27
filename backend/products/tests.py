from decimal import Decimal
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from categories.models import Brand, Category
from orders.models import Order, OrderItem
from products.models import Product


class StorefrontAndOrderCancellationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email='shopper@electronova.test',
            username='shopper_test',
            password='Password@123',
        )
        self.cat_phone = Category.objects.create(name='Smartphones', slug='smartphones')
        self.cat_audio = Category.objects.create(name='Headphones', slug='headphones')
        self.brand_sony = Brand.objects.create(name='Sony', slug='sony')
        self.brand_apple = Brand.objects.create(name='Apple', slug='apple')

        self.p1 = Product.objects.create(
            name='iPhone Test',
            sku='IP-T1',
            category=self.cat_phone,
            brand=self.brand_apple,
            description='Apple phone',
            price=Decimal('100000.00'),
            stock_quantity=6,
            rating_avg=Decimal('4.80'),
        )
        self.p2 = Product.objects.create(
            name='Sony XM5 Test',
            sku='SN-XM5',
            category=self.cat_audio,
            brand=self.brand_sony,
            description='ANC headphones',
            price=Decimal('30000.00'),
            discount_percent=Decimal('10.00'),  # 27000
            stock_quantity=0,
            rating_avg=Decimal('4.50'),
        )

    def test_product_search_and_filters(self):
        res = self.client.get(reverse('product-list-create'), {'category': 'smartphones', 'in_stock': 'true'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['count'], 1)
        self.assertEqual(res.data['results'][0]['sku'], 'IP-T1')

        res_price = self.client.get(reverse('product-list-create'), {'max_price': '30000'})
        self.assertEqual(res_price.data['count'], 1)
        self.assertEqual(res_price.data['results'][0]['sku'], 'SN-XM5')

    def test_cart_wishlist_and_stock_validation(self):
        self.client.force_authenticate(user=self.user)
        # Cannot add out-of-stock item
        oos = self.client.post(reverse('cart-add'), {'product_id': self.p2.id, 'quantity': 1}, format='json')
        self.assertEqual(oos.status_code, status.HTTP_400_BAD_REQUEST)

        # Cannot exceed stock
        over = self.client.post(reverse('cart-add'), {'product_id': self.p1.id, 'quantity': 7}, format='json')
        self.assertEqual(over.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid add
        ok = self.client.post(reverse('cart-add'), {'product_id': self.p1.id, 'quantity': 2}, format='json')
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertEqual(ok.data['item_count'], 2)

        # Wishlist add and remove
        wl = self.client.post(reverse('wishlist-add'), {'product_id': self.p1.id}, format='json')
        self.assertEqual(wl.status_code, status.HTTP_200_OK)
        self.assertEqual(len(wl.data['items']), 1)

    def test_cancel_paid_order_restores_stock(self):
        self.client.force_authenticate(user=self.user)
        self.p1.stock_quantity = 4
        self.p1.sold_count = 2
        self.p1.save()

        order = Order.objects.create(
            user=self.user,
            shipping_full_name='Shopper',
            shipping_phone='9999999999',
            shipping_email='shopper@electronova.test',
            shipping_address_line1='Line 1',
            shipping_city='Mumbai',
            shipping_state='Maharashtra',
            shipping_postal_code='400001',
            subtotal=Decimal('200000.00'),
            total_amount=Decimal('200000.00'),
            status=Order.STATUS_CONFIRMED,
            payment_status=Order.PAYMENT_PAID,
            inventory_deducted=True,
        )
        OrderItem.objects.create(
            order=order,
            product=self.p1,
            product_name=self.p1.name,
            product_sku=self.p1.sku,
            unit_price=self.p1.price,
            final_unit_price=self.p1.price,
            quantity=2,
            line_total=Decimal('200000.00'),
        )

        cancel_res = self.client.post(reverse('order-cancel', kwargs={'order_number': order.order_number}))
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_res.data['status'], Order.STATUS_CANCELLED)
        self.assertEqual(cancel_res.data['payment_status'], Order.PAYMENT_REFUNDED)

        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_quantity, 6)
        self.assertEqual(self.p1.sold_count, 0)

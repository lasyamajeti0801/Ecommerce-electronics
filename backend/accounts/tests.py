from decimal import Decimal
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from categories.models import Brand, Category
from products.models import Product


class AuthAndPermissionsTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            email='cust@electronova.test',
            username='cust_user',
            password='Password@123',
        )
        self.owner = User.objects.create_user(
            email='admin@electronova.test',
            username='admin_user',
            password='Password@123',
            is_owner=True,
            is_staff=True,
        )
        self.cat = Category.objects.create(name='Laptops', slug='laptops')
        self.brand = Brand.objects.create(name='Dell', slug='dell')
        self.product = Product.objects.create(
            name='XPS Test 14',
            sku='DELL-TEST-14',
            category=self.cat,
            brand=self.brand,
            description='Test laptop',
            price=Decimal('100000.00'),
            stock_quantity=5,
        )

    def test_register_login_and_profile(self):
        reg = self.client.post(
            reverse('auth-register'),
            {
                'email': 'newuser@electronova.test',
                'username': 'newuser1',
                'first_name': 'New',
                'last_name': 'User',
                'password': 'StrongPassword@123',
                'confirm_password': 'StrongPassword@123',
            },
            format='json',
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.assertIn('access', reg.data)

        login = self.client.post(
            reverse('auth-login'),
            {'email': 'newuser@electronova.test', 'password': 'StrongPassword@123'},
            format='json',
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        token = login.data['access']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        prof = self.client.get(reverse('auth-profile'))
        self.assertEqual(prof.status_code, status.HTTP_200_OK)
        self.assertEqual(prof.data['email'], 'newuser@electronova.test')

    def test_owner_dashboard_blocks_regular_customer(self):
        self.client.force_authenticate(user=self.customer)
        res = self.client.get(reverse('dashboard-overview'))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        create_prod = self.client.post(
            reverse('product-list-create'),
            {
                'name': 'Unauthorized Phone',
                'sku': 'UNAUTH-1',
                'category': self.cat.id,
                'brand': self.brand.id,
                'description': 'Should fail',
                'price': '10000.00',
                'stock_quantity': 2,
            },
            format='json',
        )
        self.assertEqual(create_prod.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_can_access_dashboard_and_adjust_stock(self):
        self.client.force_authenticate(user=self.owner)
        res = self.client.get(reverse('dashboard-overview'))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('stats', res.data)

        adj = self.client.post(
            reverse('product-stock-adjust', kwargs={'slug': self.product.slug}),
            {'quantity_change': 5, 'transaction_type': 'RESTOCK', 'note': 'Restock test'},
            format='json',
        )
        self.assertEqual(adj.status_code, status.HTTP_200_OK)
        self.assertEqual(adj.data['stock_quantity'], 10)

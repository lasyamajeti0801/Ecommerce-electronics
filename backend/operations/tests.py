import io
from decimal import Decimal
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from categories.models import Brand, Category
from operations.models import Supplier, Warehouse, WarehouseStock
from products.models import Product


class OperationsAndBusinessIntelligenceTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            email='ops_owner@electronova.test',
            username='ops_owner',
            password='Password@123',
            is_owner=True,
            is_staff=True,
        )
        self.customer = User.objects.create_user(
            email='ops_cust@electronova.test', username='ops_cust', password='Password@123'
        )
        self.cat = Category.objects.create(name='Laptops', slug='laptops')
        self.brand = Brand.objects.create(name='Dell', slug='dell')
        self.product = Product.objects.create(
            name='Dell XPS 14',
            sku='DELL-XPS-14',
            category=self.cat,
            brand=self.brand,
            description='Ultrabook',
            price=Decimal('150000.00'),
            cost_price=Decimal('110000.00'),
            stock_quantity=10,
            sold_count=15,
        )
        self.wh1 = Warehouse.objects.create(name='BLR Hub', code='BLR-1', city='Bengaluru', is_primary=True)
        self.wh2 = Warehouse.objects.create(name='DEL Hub', code='DEL-2', city='Delhi')
        WarehouseStock.objects.create(warehouse=self.wh1, product=self.product, quantity=10)

    def test_health_and_monitoring(self):
        health = self.client.get(reverse('health-check'))
        self.assertEqual(health.status_code, status.HTTP_200_OK)
        self.assertEqual(health.data['database'], 'connected')

        self.client.force_authenticate(user=self.customer)
        self.assertEqual(self.client.get(reverse('operations-bi')).status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.owner)
        mon = self.client.get(reverse('operations-monitoring'))
        self.assertEqual(mon.status_code, status.HTTP_200_OK)
        self.assertIn('runtime', mon.data)

    def test_suppliers_purchase_orders_stock_transfers_and_bi(self):
        self.client.force_authenticate(user=self.owner)

        sup = self.client.post(
            reverse('operations-suppliers'),
            {'name': 'TechSupply Co', 'email': 'sup@tech.in', 'lead_time_days': 3},
            format='json',
        )
        self.assertEqual(sup.status_code, status.HTTP_201_CREATED)

        po = self.client.post(
            reverse('operations-pos'),
            {
                'supplier': sup.data['id'],
                'items': [{'product': self.product.id, 'quantity': 5, 'unit_cost': '105000.00'}],
            },
            format='json',
        )
        self.assertEqual(po.status_code, status.HTTP_201_CREATED)

        recv = self.client.post(reverse('operations-po-receive', kwargs={'pk': po.data['id']}))
        self.assertEqual(recv.status_code, status.HTTP_200_OK)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 15)

        tr = self.client.post(
            reverse('operations-transfers'),
            {
                'product': self.product.id,
                'from_warehouse': self.wh1.id,
                'to_warehouse': self.wh2.id,
                'quantity': 4,
                'note': 'Rebalance stock',
            },
            format='json',
        )
        self.assertEqual(tr.status_code, status.HTTP_201_CREATED)
        self.assertEqual(WarehouseStock.objects.get(warehouse=self.wh2, product=self.product).quantity, 4)

        bi = self.client.get(reverse('operations-bi'))
        self.assertEqual(bi.status_code, status.HTTP_200_OK)
        self.assertIn('profit_margin', bi.data)
        self.assertIn('sales_forecast', bi.data)
        self.assertIn('inventory_forecast', bi.data)
        self.assertIn('customer_segments', bi.data)
        self.assertIn('abandoned_carts', bi.data)

    def test_bulk_csv_import_export_and_backup(self):
        self.client.force_authenticate(user=self.owner)
        exp = self.client.get(reverse('operations-products-export'))
        self.assertEqual(exp.status_code, status.HTTP_200_OK)

        csv_content = (
            'sku,name,category_slug,brand_name,price,cost_price,discount_percent,stock_quantity,short_description,description\n'
            'BULK-SKU-1,Bulk USB-C Cable,computer-accessories,Anker,1499.00,900.00,5.00,40,Braided cable,100W USB-C cable\n'
        ).encode('utf-8')
        upload = SimpleUploadedFile('products.csv', csv_content, content_type='text/csv')
        imp = self.client.post(reverse('operations-products-import'), {'file': upload}, format='multipart')
        self.assertEqual(imp.status_code, status.HTTP_200_OK)
        self.assertEqual(imp.data['created'], 1)

        out = io.StringIO()
        call_command('backup_db', stdout=out)
        self.assertIn('.json.gz', out.getvalue())

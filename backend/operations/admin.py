from django.contrib import admin

from .models import PurchaseOrder, PurchaseOrderItem, StockTransfer, Supplier, Warehouse, WarehouseStock

admin.site.register(Supplier)
admin.site.register(PurchaseOrder)
admin.site.register(PurchaseOrderItem)
admin.site.register(Warehouse)
admin.site.register(WarehouseStock)
admin.site.register(StockTransfer)

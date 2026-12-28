from django.urls import path

from .views import (
    BulkProductExportCSVView,
    BulkProductImportCSVView,
    BusinessIntelligenceView,
    DatabaseBackupTriggerView,
    MonitoringDashboardView,
    PurchaseOrderListCreateView,
    PurchaseOrderReceiveView,
    StockTransferListCreateView,
    SupplierDetailView,
    SupplierListCreateView,
    WarehouseListCreateView,
)

urlpatterns = [
    path('bi/', BusinessIntelligenceView.as_view(), name='operations-bi'),
    path('monitoring/', MonitoringDashboardView.as_view(), name='operations-monitoring'),
    path('suppliers/', SupplierListCreateView.as_view(), name='operations-suppliers'),
    path('suppliers/<int:pk>/', SupplierDetailView.as_view(), name='operations-supplier-detail'),
    path('purchase-orders/', PurchaseOrderListCreateView.as_view(), name='operations-pos'),
    path('purchase-orders/<int:pk>/receive/', PurchaseOrderReceiveView.as_view(), name='operations-po-receive'),
    path('warehouses/', WarehouseListCreateView.as_view(), name='operations-warehouses'),
    path('stock-transfers/', StockTransferListCreateView.as_view(), name='operations-transfers'),
    path('products/export-csv/', BulkProductExportCSVView.as_view(), name='operations-products-export'),
    path('products/import-csv/', BulkProductImportCSVView.as_view(), name='operations-products-import'),
    path('backup/', DatabaseBackupTriggerView.as_view(), name='operations-backup'),
]

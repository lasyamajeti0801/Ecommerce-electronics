from django.urls import path

from .views import (
    DashboardOverviewView,
    OwnerAuditLogListView,
    OwnerCustomerDetailView,
    OwnerCustomerListView,
    OwnerInventoryListView,
    OwnerInventoryTransactionListView,
    OwnerOrderExportCSVView,
    OwnerOrderListView,
    OwnerReturnRequestListView,
    OwnerReturnRequestUpdateView,
    OwnerSalesExportCSVView,
)

urlpatterns = [
    path('overview/', DashboardOverviewView.as_view(), name='dashboard-overview'),
    path('orders/', OwnerOrderListView.as_view(), name='dashboard-orders'),
    path('orders/export-csv/', OwnerOrderExportCSVView.as_view(), name='dashboard-orders-export'),
    path('sales/export-csv/', OwnerSalesExportCSVView.as_view(), name='dashboard-sales-export'),
    path('customers/', OwnerCustomerListView.as_view(), name='dashboard-customers'),
    path('customers/<int:pk>/', OwnerCustomerDetailView.as_view(), name='dashboard-customer-detail'),
    path('inventory/', OwnerInventoryListView.as_view(), name='dashboard-inventory'),
    path('inventory/transactions/', OwnerInventoryTransactionListView.as_view(), name='dashboard-inventory-transactions'),
    path('returns/', OwnerReturnRequestListView.as_view(), name='dashboard-returns'),
    path('returns/<int:pk>/', OwnerReturnRequestUpdateView.as_view(), name='dashboard-return-update'),
    path('audit-logs/', OwnerAuditLogListView.as_view(), name='dashboard-audit-logs'),
]

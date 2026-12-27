from django.urls import path

from .views import (
    DashboardOverviewView,
    OwnerCustomerDetailView,
    OwnerCustomerListView,
    OwnerInventoryListView,
    OwnerInventoryTransactionListView,
    OwnerOrderListView,
)

urlpatterns = [
    path('overview/', DashboardOverviewView.as_view(), name='dashboard-overview'),
    path('orders/', OwnerOrderListView.as_view(), name='dashboard-orders'),
    path('customers/', OwnerCustomerListView.as_view(), name='dashboard-customers'),
    path('customers/<int:pk>/', OwnerCustomerDetailView.as_view(), name='dashboard-customer-detail'),
    path('inventory/', OwnerInventoryListView.as_view(), name='dashboard-inventory'),
    path('inventory/transactions/', OwnerInventoryTransactionListView.as_view(), name='dashboard-inventory-transactions'),
]

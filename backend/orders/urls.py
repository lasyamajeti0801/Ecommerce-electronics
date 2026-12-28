from django.urls import path

from .views import (
    CheckoutCreateOrderView,
    CustomerInvoiceListView,
    CustomerOrderDetailView,
    CustomerOrderListView,
    OrderCancelView,
    OrderInvoiceDownloadView,
    OrderReturnRequestView,
    OwnerOrderStatusUpdateView,
)

urlpatterns = [
    path('', CustomerOrderListView.as_view(), name='order-list'),
    path('invoices/', CustomerInvoiceListView.as_view(), name='order-invoices'),
    path('checkout/', CheckoutCreateOrderView.as_view(), name='order-checkout'),
    path('<str:order_number>/', CustomerOrderDetailView.as_view(), name='order-detail'),
    path('<str:order_number>/cancel/', OrderCancelView.as_view(), name='order-cancel'),
    path('<str:order_number>/invoice/', OrderInvoiceDownloadView.as_view(), name='order-invoice'),
    path('<str:order_number>/return-request/', OrderReturnRequestView.as_view(), name='order-return-request'),
    path('<str:order_number>/status/', OwnerOrderStatusUpdateView.as_view(), name='order-status-update'),
]

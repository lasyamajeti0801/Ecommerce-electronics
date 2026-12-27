from django.urls import path

from .views import (
    ActiveCouponListView,
    CouponManageDetailView,
    CouponManageListCreateView,
    CouponValidateView,
)

urlpatterns = [
    path('active/', ActiveCouponListView.as_view(), name='coupon-active'),
    path('validate/', CouponValidateView.as_view(), name='coupon-validate'),
    path('manage/', CouponManageListCreateView.as_view(), name='coupon-manage-list'),
    path('manage/<int:pk>/', CouponManageDetailView.as_view(), name='coupon-manage-detail'),
]

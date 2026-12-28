from django.urls import path

from .views import (
    GiftCardListCreateView,
    GiftCardValidateView,
    LoyaltyOverviewView,
    NotificationListView,
    NotificationMarkReadView,
    PinCodeDeliveryCheckView,
    ReferralOverviewView,
    WarrantyRegistrationListCreateView,
)

urlpatterns = [
    path('loyalty/', LoyaltyOverviewView.as_view(), name='engagement-loyalty'),
    path('referrals/', ReferralOverviewView.as_view(), name='engagement-referrals'),
    path('gift-cards/', GiftCardListCreateView.as_view(), name='engagement-gift-cards'),
    path('gift-cards/validate/', GiftCardValidateView.as_view(), name='engagement-gift-card-validate'),
    path('warranties/', WarrantyRegistrationListCreateView.as_view(), name='engagement-warranties'),
    path('delivery-check/', PinCodeDeliveryCheckView.as_view(), name='engagement-delivery-check'),
    path('notifications/', NotificationListView.as_view(), name='engagement-notifications'),
    path('notifications/mark-read/', NotificationMarkReadView.as_view(), name='engagement-notifications-read'),
]

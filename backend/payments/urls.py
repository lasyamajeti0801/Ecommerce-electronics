from django.urls import path

from .views import (
    PaymentFailureView,
    RazorpayWebhookView,
    RetryOrderPaymentView,
    VerifyPaymentView,
)

urlpatterns = [
    path('verify/', VerifyPaymentView.as_view(), name='payment-verify'),
    path('failure/', PaymentFailureView.as_view(), name='payment-failure'),
    path('retry/<str:order_number>/', RetryOrderPaymentView.as_view(), name='payment-retry'),
    path('webhook/', RazorpayWebhookView.as_view(), name='payment-webhook'),
]

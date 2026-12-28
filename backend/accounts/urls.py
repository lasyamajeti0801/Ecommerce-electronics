from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AddressDetailView,
    AddressListCreateView,
    ChangePasswordView,
    ContactCreateView,
    LoginView,
    LogoutView,
    NewsletterSubscribeView,
    PersonalShoppingDashboardView,
    ProfileView,
    RegisterView,
)

urlpatterns = [
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('token/refresh/', TokenRefreshView.as_view(), name='auth-token-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('profile/', ProfileView.as_view(), name='auth-profile'),
    path('personal-dashboard/', PersonalShoppingDashboardView.as_view(), name='auth-personal-dashboard'),
    path('change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    path('addresses/', AddressListCreateView.as_view(), name='auth-addresses'),
    path('addresses/<int:pk>/', AddressDetailView.as_view(), name='auth-address-detail'),
    path('newsletter/', NewsletterSubscribeView.as_view(), name='auth-newsletter'),
    path('contact/', ContactCreateView.as_view(), name='auth-contact'),
]

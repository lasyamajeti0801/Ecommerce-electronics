from django.urls import path

from .views import FeaturedReviewsView, ProductReviewListCreateView, ReviewDetailView

urlpatterns = [
    path('featured/', FeaturedReviewsView.as_view(), name='review-featured'),
    path('product/<slug:slug>/', ProductReviewListCreateView.as_view(), name='product-reviews'),
    path('<int:pk>/', ReviewDetailView.as_view(), name='review-detail'),
]

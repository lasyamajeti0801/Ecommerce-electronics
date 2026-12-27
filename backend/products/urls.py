from django.urls import path

from .views import (
    ProductDetailView,
    ProductImageDeleteView,
    ProductImageUploadView,
    ProductListCreateView,
    ProductStockAdjustView,
)

urlpatterns = [
    path('', ProductListCreateView.as_view(), name='product-list-create'),
    path('<slug:slug>/', ProductDetailView.as_view(), name='product-detail'),
    path('<slug:slug>/images/', ProductImageUploadView.as_view(), name='product-image-upload'),
    path('<slug:slug>/images/<int:image_id>/', ProductImageDeleteView.as_view(), name='product-image-delete'),
    path('<slug:slug>/adjust-stock/', ProductStockAdjustView.as_view(), name='product-stock-adjust'),
]

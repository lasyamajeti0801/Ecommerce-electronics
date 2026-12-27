from django.urls import path

from .views import BrandDetailView, BrandListCreateView, CategoryDetailView, CategoryListCreateView

urlpatterns = [
    path('', CategoryListCreateView.as_view(), name='category-list-create'),
    path('brands/', BrandListCreateView.as_view(), name='brand-list-create'),
    path('brands/<slug:slug>/', BrandDetailView.as_view(), name='brand-detail'),
    path('<slug:slug>/', CategoryDetailView.as_view(), name='category-detail'),
]

from django.urls import path

from .views import (
    PersonalizedRecommendationsView,
    ProductAlertCreateView,
    ProductAnswerCreateView,
    ProductAutocompleteView,
    ProductBundleAddToCartView,
    ProductBundleListView,
    ProductCompareView,
    ProductDetailView,
    ProductImageDeleteView,
    ProductImageUploadView,
    ProductListCreateView,
    ProductQuestionListCreateView,
    ProductStockAdjustView,
    RecentlyViewedView,
    SearchHistoryView,
)

urlpatterns = [
    path('', ProductListCreateView.as_view(), name='product-list-create'),
    path('autocomplete/', ProductAutocompleteView.as_view(), name='product-autocomplete'),
    path('compare/', ProductCompareView.as_view(), name='product-compare'),
    path('recommendations/', PersonalizedRecommendationsView.as_view(), name='product-recommendations'),
    path('recently-viewed/', RecentlyViewedView.as_view(), name='product-recently-viewed'),
    path('search-history/', SearchHistoryView.as_view(), name='product-search-history'),
    path('bundles/', ProductBundleListView.as_view(), name='product-bundles'),
    path('bundles/<slug:slug>/add-to-cart/', ProductBundleAddToCartView.as_view(), name='product-bundle-add'),
    path('questions/<int:pk>/answer/', ProductAnswerCreateView.as_view(), name='product-question-answer'),
    path('<slug:slug>/', ProductDetailView.as_view(), name='product-detail'),
    path('<slug:slug>/images/', ProductImageUploadView.as_view(), name='product-image-upload'),
    path('<slug:slug>/images/<int:image_id>/', ProductImageDeleteView.as_view(), name='product-image-delete'),
    path('<slug:slug>/adjust-stock/', ProductStockAdjustView.as_view(), name='product-stock-adjust'),
    path('<slug:slug>/questions/', ProductQuestionListCreateView.as_view(), name='product-questions'),
    path('<slug:slug>/alerts/', ProductAlertCreateView.as_view(), name='product-alerts'),
]

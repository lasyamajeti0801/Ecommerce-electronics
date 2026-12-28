from django.urls import path

from .views import (
    SharedWishlistView,
    WishlistAddView,
    WishlistRemoveView,
    WishlistShareToggleView,
    WishlistView,
)

urlpatterns = [
    path('', WishlistView.as_view(), name='wishlist-detail'),
    path('add/', WishlistAddView.as_view(), name='wishlist-add'),
    path('remove/<int:product_id>/', WishlistRemoveView.as_view(), name='wishlist-remove'),
    path('share/', WishlistShareToggleView.as_view(), name='wishlist-share'),
    path('shared/<uuid:token>/', SharedWishlistView.as_view(), name='wishlist-shared'),
]

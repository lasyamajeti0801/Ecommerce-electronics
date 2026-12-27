from django.urls import path

from .views import CartAddItemView, CartClearView, CartUpdateItemView, CartView

urlpatterns = [
    path('', CartView.as_view(), name='cart-detail'),
    path('add/', CartAddItemView.as_view(), name='cart-add'),
    path('items/<int:item_id>/', CartUpdateItemView.as_view(), name='cart-item-update'),
    path('clear/', CartClearView.as_view(), name='cart-clear'),
]

from django.contrib import admin

from .models import (
    DeliveryZone,
    GiftCard,
    GiftCardTransaction,
    LoyaltyAccount,
    LoyaltyTransaction,
    Notification,
    Referral,
    ReferralCode,
    WarrantyRegistration,
)

admin.site.register(LoyaltyAccount)
admin.site.register(LoyaltyTransaction)
admin.site.register(ReferralCode)
admin.site.register(Referral)
admin.site.register(GiftCard)
admin.site.register(GiftCardTransaction)
admin.site.register(WarrantyRegistration)
admin.site.register(DeliveryZone)
admin.site.register(Notification)

from django.contrib import admin

from .models import AdminAuditLog


@admin.register(AdminAuditLog)
class AdminAuditLogAdmin(admin.ModelAdmin):
    list_display = ('action', 'target_type', 'target_id', 'actor', 'created_at')
    list_filter = ('action', 'target_type')
    readonly_fields = ('actor', 'action', 'target_type', 'target_id', 'details', 'created_at')

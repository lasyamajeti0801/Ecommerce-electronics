from django.conf import settings
from django.db import models


class AdminAuditLog(models.Model):
    """Immutable audit log of sensitive owner/admin actions."""

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs'
    )
    action = models.CharField(max_length=80)
    target_type = models.CharField(max_length=80)
    target_id = models.CharField(max_length=120)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.action} on {self.target_type}:{self.target_id}'


def log_admin_action(user, action: str, target_type: str, target_id: str, details: dict | None = None):
    AdminAuditLog.objects.create(
        actor=user if user and user.is_authenticated else None,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        details=details or {},
    )

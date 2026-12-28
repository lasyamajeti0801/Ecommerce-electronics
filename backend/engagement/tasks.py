import logging
from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger('electronova.tasks')


@shared_task(bind=True, max_retries=3)
def send_transactional_email_task(self, subject: str, message: str, recipient_email: str):
    """Send transactional email asynchronously via Celery (or eagerly in local dev)."""
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        return {'sent': True, 'recipient': recipient_email}
    except Exception as exc:
        logger.warning('Transactional email failed for %s: %s', recipient_email, exc)
        return {'sent': False, 'error': str(exc)}

"""Celery application configuration for ElectroNova background tasks."""

import os
from celery import Celery

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'electronova.settings')

app = Celery('electronova')
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks()

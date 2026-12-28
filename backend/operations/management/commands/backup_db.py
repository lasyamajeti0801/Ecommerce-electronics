import gzip
from pathlib import Path
from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.utils import timezone


class Command(BaseCommand):
    help = 'Create a compressed JSON backup snapshot of the ElectroNova PostgreSQL database.'

    def handle(self, *args, **options):
        backup_dir = Path(settings.BASE_DIR) / 'backups'
        backup_dir.mkdir(exist_ok=True)
        stamp = timezone.now().strftime('%Y%m%d_%H%M%S')
        target = backup_dir / f'electronova_backup_{stamp}.json.gz'

        with gzip.open(target, 'wt', encoding='utf-8') as gz_file:
            call_command(
                'dumpdata',
                '--natural-foreign',
                '--natural-primary',
                '--exclude=contenttypes',
                '--exclude=auth.permission',
                '--exclude=sessions',
                stdout=gz_file,
            )

        self.stdout.write(str(target))

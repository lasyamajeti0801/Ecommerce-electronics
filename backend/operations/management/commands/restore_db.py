import gzip
import shutil
import tempfile
from pathlib import Path
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'Restore an ElectroNova database backup (.json or .json.gz).'

    def add_arguments(self, parser):
        parser.add_argument('backup_path', type=str, help='Path to backup .json or .json.gz file')

    def handle(self, *args, **options):
        path = Path(options['backup_path'])
        if not path.exists():
            raise CommandError(f'Backup file not found: {path}')

        if path.suffix == '.gz':
            with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as tmp:
                tmp_path = Path(tmp.name)
            try:
                with gzip.open(path, 'rb') as src, open(tmp_path, 'wb') as dst:
                    shutil.copyfileobj(src, dst)
                call_command('loaddata', str(tmp_path))
            finally:
                tmp_path.unlink(missing_ok=True)
        else:
            call_command('loaddata', str(path))

        self.stdout.write(self.style.SUCCESS(f'Successfully restored backup from {path}'))
